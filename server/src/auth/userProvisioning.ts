import type pg from 'pg';
import crypto from 'node:crypto';
import {
  ClientPlatform,
  SessionMode,
  REFRESH_TTL_MS,
  generateOpaqueToken,
  hashTokenSha256,
  signAccessToken
} from './tokens.js';
import type { SessionGuardStore } from './sessionGuard.js';

export interface BanStatusResult {
  isBanned: boolean;
  reason: string;
  bannedAtMs: number;
  expiresAtMs: number;
}

export async function checkAndAutoUnlockBan(
  pool: pg.Pool,
  userRow: {
    id: string;
    is_banned: boolean;
    ban_reason: string;
    banned_at: Date | null;
    ban_expires_at: Date | null;
  },
  nowMs = Date.now()
): Promise<BanStatusResult> {
  if (!userRow.is_banned) {
    return { isBanned: false, reason: '', bannedAtMs: 0, expiresAtMs: 0 };
  }
  const expiresMs = userRow.ban_expires_at ? userRow.ban_expires_at.getTime() : 0;
  if (expiresMs > 0 && nowMs >= expiresMs) {
    await pool.query(
      `UPDATE users
       SET is_banned = FALSE,
           ban_reason = '',
           ban_expires_at = NULL,
           unbanned_at = now(),
           updated_at = now()
       WHERE id = $1`,
      [userRow.id]
    );
    return { isBanned: false, reason: '', bannedAtMs: 0, expiresAtMs: 0 };
  }
  return {
    isBanned: true,
    reason: userRow.ban_reason || '違反使用規範',
    bannedAtMs: userRow.banned_at ? userRow.banned_at.getTime() : 0,
    expiresAtMs: expiresMs
  };
}

export async function ensureUniqueNicknameLower(
  client: pg.PoolClient,
  desiredNickname: string,
  suffixHint: string
): Promise<{ nickname: string; nicknameLower: string }> {
  const cleanNick = desiredNickname.trim().slice(0, 40) || '學習者';
  const baseLower = cleanNick.toLowerCase().replace(/\s+/g, '') || `u_${suffixHint.slice(0, 8)}`;

  let candidate = baseLower;
  let attempt = 0;
  while (true) {
    const existing = await client.query<{ user_id: string }>(
      'SELECT user_id FROM user_profiles WHERE nickname_lower = $1 LIMIT 1',
      [candidate]
    );
    if (existing.rowCount === 0) {
      return { nickname: cleanNick, nicknameLower: candidate };
    }
    attempt += 1;
    const tag = attempt === 1 ? suffixHint.slice(0, 6) : `${suffixHint.slice(0, 6)}_${attempt}`;
    candidate = `${baseLower.slice(0, 32)}_${tag}`;
  }
}

export async function initializeNewUserRecords(
  client: pg.PoolClient,
  params: {
    userId: string;
    nickname: string;
    avatarUrl?: string;
    suffixHint: string;
  }
): Promise<void> {
  const { nickname, nicknameLower } = await ensureUniqueNicknameLower(
    client,
    params.nickname,
    params.suffixHint
  );

  await client.query(
    `INSERT INTO user_profiles (user_id, nickname, nickname_lower, display_name, avatar_url)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (user_id) DO NOTHING`,
    [params.userId, nickname, nicknameLower, nickname, params.avatarUrl || '']
  );

  await client.query(
    `INSERT INTO user_settings (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`,
    [params.userId]
  );

  await client.query(
    `INSERT INTO user_progression (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`,
    [params.userId]
  );

  await client.query(
    `INSERT INTO user_memberships (user_id, tier) VALUES ($1, 'free') ON CONFLICT (user_id) DO NOTHING`,
    [params.userId]
  );

  await client.query(
    `INSERT INTO user_ai_quotas (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`,
    [params.userId]
  );
}

export async function issueSessionTokens(
  pool: pg.Pool,
  sessionGuard: SessionGuardStore,
  jwtSecret: string,
  params: {
    userId: string;
    role: 'user' | 'admin';
    firebaseUid?: string | null;
    platform: ClientPlatform;
    sessionMode?: SessionMode;
    deviceId: string;
    userAgent: string;
  }
) {
  const sessionId = crypto.randomUUID();
  const sessionMode: SessionMode = params.sessionMode === 'sandbox' ? 'sandbox' : 'primary';
  const refreshToken = generateOpaqueToken(48);
  const refreshTokenHash = hashTokenSha256(refreshToken);
  const expiresAt = new Date(Date.now() + REFRESH_TTL_MS);

  await pool.query(
    `INSERT INTO refresh_tokens (user_id, token_hash, device_id, platform, user_agent, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      params.userId,
      refreshTokenHash,
      params.deviceId.slice(0, 128) || 'default',
      params.platform,
      params.userAgent.slice(0, 512),
      expiresAt
    ]
  );

  await sessionGuard.claimSession(
    params.userId,
    sessionId,
    params.platform,
    params.deviceId || 'default',
    { role: params.role, sessionMode }
  );

  const access = await signAccessToken(
    {
      sub: params.userId,
      role: params.role,
      sid: sessionId,
      platform: params.platform,
      sm: sessionMode,
      uid: params.firebaseUid || undefined
    },
    jwtSecret
  );

  return {
    accessToken: access.token,
    expiresInSec: access.expiresInSec,
    refreshToken,
    sessionId
  };
}
