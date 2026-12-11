import crypto from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { z } from 'zod';
import type { ServerConfig } from '../config/env.js';
import {
  verifyAppleIdToken,
  verifyGoogleIdToken,
  verifyTransitionFirebaseToken
} from '../auth/oauthVerifiers.js';
import {
  hashPasswordArgon2id,
  verifyFirebaseScryptPassword,
  verifyPasswordArgon2id
} from '../auth/password.js';
import type { SessionGuardStore } from '../auth/sessionGuard.js';
import {
  generateOpaqueToken,
  hashTokenSha256,
  normalizePlatform,
  normalizeSessionMode,
  REFRESH_TTL_MS,
  signAccessToken,
  signAiSubToken
} from '../auth/tokens.js';
import {
  checkAndAutoUnlockBan,
  initializeNewUserRecords,
  issueSessionTokens
} from '../auth/userProvisioning.js';
import type { createAuthenticateMiddleware } from '../middleware/authenticate.js';
import { sendAuthEmail } from '../utils/mailer.js';

export interface AuthRoutesDeps {
  pool: pg.Pool;
  config: ServerConfig;
  sessionGuard: SessionGuardStore;
  authMiddleware: ReturnType<typeof createAuthenticateMiddleware>;
}

const registerSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(128),
  nickname: z.string().trim().min(1).max(40).optional(),
  platform: z.string().optional(),
  deviceId: z.string().max(128).optional(),
  sessionMode: z.string().max(32).optional()
});

const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128),
  platform: z.string().optional(),
  deviceId: z.string().max(128).optional(),
  sessionMode: z.string().max(32).optional()
});

const oauthSchema = z.object({
  idToken: z.string().min(20).max(8192),
  nickname: z.string().trim().max(40).optional(),
  platform: z.string().optional(),
  deviceId: z.string().max(128).optional(),
  sessionMode: z.string().max(32).optional()
});

const refreshSchema = z.object({
  refreshToken: z.string().min(20).max(512).optional(),
  platform: z.string().optional(),
  deviceId: z.string().max(128).optional(),
  sessionMode: z.string().max(32).optional()
});

const emailOnlySchema = z.object({
  email: z.string().trim().email().max(254)
});

const verifyTokenSchema = z.object({
  token: z.string().min(16).max(512)
});

const resetPasswordSchema = z.object({
  token: z.string().min(16).max(512),
  newPassword: z.string().min(8).max(128)
});

function setAuthCookies(
  reply: FastifyReply,
  config: ServerConfig,
  accessToken: string,
  refreshToken: string
) {
  const common = {
    path: '/',
    httpOnly: true,
    secure: config.isProduction,
    sameSite: 'lax' as const
  };
  reply.setCookie('lzh_access', accessToken, { ...common, maxAge: 15 * 60 });
  reply.setCookie('lzh_refresh', refreshToken, { ...common, maxAge: 30 * 24 * 60 * 60 });
}

function clearAuthCookies(reply: FastifyReply, config: ServerConfig) {
  const common = {
    path: '/',
    httpOnly: true,
    secure: config.isProduction,
    sameSite: 'lax' as const
  };
  reply.clearCookie('lzh_access', common);
  reply.clearCookie('lzh_refresh', common);
}

export async function registerAuthRoutes(app: FastifyInstance, deps: AuthRoutesDeps) {
  const { pool, config, sessionGuard, authMiddleware } = deps;

  const authRateLimit = {
    config: {
      rateLimit: {
        max: 20,
        timeWindow: '1 minute'
      }
    }
  };

  // 1. Register (Email + Argon2id)
  app.post('/v1/auth/register', authRateLimit, async (req: FastifyRequest, reply: FastifyReply) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ ok: false, error: '請填寫有效的電子郵件與至少 8 字元密碼' });
    }
    const email = parsed.data.email.toLowerCase();
    const platform = normalizePlatform(parsed.data.platform || req.headers['x-lzh-platform'] || req.headers['x-client-platform']);
    const sessionMode = normalizeSessionMode(parsed.data.sessionMode || req.headers['x-lzh-session-mode']);
    const deviceId = String(parsed.data.deviceId || 'default').slice(0, 128);
    const desiredNickname = parsed.data.nickname || email.split('@')[0] || '學習者';

    const passwordHash = await hashPasswordArgon2id(parsed.data.password);
    const verifyToken = generateOpaqueToken(32);
    const verifyTokenHash = hashTokenSha256(verifyToken);

    const client = await pool.connect();
    let newUser: { id: string; role: string } | null = null;
    try {
      await client.query('BEGIN');
      const existing = await client.query<{ id: string }>(
        'SELECT id FROM users WHERE LOWER(email) = $1 LIMIT 1',
        [email]
      );
      if ((existing.rowCount || 0) > 0) {
        await client.query('ROLLBACK');
        return reply.code(409).send({ ok: false, code: 'EMAIL_EXISTS', error: '此電子郵件已被註冊' });
      }

      const ins = await client.query<{ id: string; role: string }>(
        `INSERT INTO users (email, email_verified, password_hash, password_algo, role)
         VALUES ($1, FALSE, $2, 'argon2id', 'user')
         RETURNING id, role`,
        [email, passwordHash]
      );
      newUser = ins.rows[0];

      await client.query(
        `INSERT INTO user_identities (user_id, provider, provider_subject, provider_email)
         VALUES ($1, 'email', $2, $2)`,
        [newUser.id, email]
      );

      await initializeNewUserRecords(client, {
        userId: newUser.id,
        nickname: desiredNickname,
        suffixHint: newUser.id.replace(/-/g, '')
      });

      await client.query(
        `INSERT INTO auth_verification_tokens (user_id, email, purpose, token_hash, expires_at)
         VALUES ($1, $2, 'email_verify', $3, $4)`,
        [newUser.id, email, verifyTokenHash, new Date(Date.now() + 24 * 60 * 60 * 1000)]
      );

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }

    await sendAuthEmail(config, { to: email, purpose: 'email_verify', token: verifyToken }).catch(
      (e) => req.log.warn({ err: e }, 'Failed sending verification email')
    );

    const tokens = await issueSessionTokens(pool, sessionGuard, config.jwtSecret, {
      userId: newUser.id,
      role: 'user',
      platform,
      sessionMode,
      deviceId,
      userAgent: String(req.headers['user-agent'] || '')
    });
    setAuthCookies(reply, config, tokens.accessToken, tokens.refreshToken);

    return reply.code(201).send({
      ok: true,
      user: { id: newUser.id, email, emailVerified: false, role: 'user' },
      ...tokens
    });
  });

  // 2. Login (Email + Argon2id OR Firebase Scrypt -> seamless upgrade to Argon2id)
  app.post('/v1/auth/login', authRateLimit, async (req: FastifyRequest, reply: FastifyReply) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ ok: false, error: '請輸入有效的電子郵件與密碼' });
    }
    const email = parsed.data.email.toLowerCase();
    const platform = normalizePlatform(parsed.data.platform || req.headers['x-lzh-platform'] || req.headers['x-client-platform']);
    const sessionMode = normalizeSessionMode(parsed.data.sessionMode || req.headers['x-lzh-session-mode']);
    const deviceId = String(parsed.data.deviceId || 'default').slice(0, 128);

    const userRes = await pool.query<{
      id: string;
      firebase_uid: string | null;
      email: string | null;
      email_verified: boolean;
      password_hash: string | null;
      password_algo: string | null;
      password_salt: string | null;
      role: string;
      is_banned: boolean;
      ban_reason: string;
      banned_at: Date | null;
      ban_expires_at: Date | null;
      deleted_at: Date | null;
    }>(
      `SELECT id, firebase_uid, email, email_verified, password_hash, password_algo, password_salt,
              role, is_banned, ban_reason, banned_at, ban_expires_at, deleted_at
       FROM users
       WHERE LOWER(email) = $1
       LIMIT 1`,
      [email]
    );
    const user = userRes.rows[0];
    if (!user || user.deleted_at || !user.password_hash) {
      return reply.code(401).send({ ok: false, code: 'INVALID_CREDENTIALS', error: '電子郵件或密碼錯誤' });
    }

    let passwordValid = false;
    let needsUpgradeToArgon2id = false;

    if (user.password_algo === 'argon2id') {
      passwordValid = await verifyPasswordArgon2id(user.password_hash, parsed.data.password);
    } else if (user.password_algo === 'firebase_scrypt') {
      if (!config.firebaseScrypt.signerKeyB64) {
        return reply.code(503).send({
          ok: false,
          code: 'SCRYPT_PARAMS_REQUIRED',
          error: '舊版密碼遷移參數尚未完成設定，請改用 Google 登入或點選「忘記密碼」重設密碼'
        });
      }
      passwordValid = verifyFirebaseScryptPassword(
        parsed.data.password,
        user.password_salt || '',
        user.password_hash,
        config.firebaseScrypt
      );
      if (passwordValid) {
        needsUpgradeToArgon2id = true;
      }
    }

    if (!passwordValid) {
      return reply.code(401).send({ ok: false, code: 'INVALID_CREDENTIALS', error: '電子郵件或密碼錯誤' });
    }

    const ban = await checkAndAutoUnlockBan(pool, user);
    if (ban.isBanned) {
      return reply.code(403).send({
        ok: false,
        code: 'ACCOUNT_BANNED',
        error: `帳號已被封鎖：${ban.reason}`,
        ban
      });
    }

    if (needsUpgradeToArgon2id) {
      const upgradedHash = await hashPasswordArgon2id(parsed.data.password);
      await pool.query(
        `UPDATE users
         SET password_hash = $2, password_algo = 'argon2id', password_salt = NULL, updated_at = now()
         WHERE id = $1`,
        [user.id, upgradedHash]
      );
    }

    const role = user.role === 'admin' ? 'admin' : 'user';
    const tokens = await issueSessionTokens(pool, sessionGuard, config.jwtSecret, {
      userId: user.id,
      role,
      firebaseUid: user.firebase_uid,
      platform,
      sessionMode,
      deviceId,
      userAgent: String(req.headers['user-agent'] || '')
    });
    setAuthCookies(reply, config, tokens.accessToken, tokens.refreshToken);

    return reply.send({
      ok: true,
      user: {
        id: user.id,
        firebaseUid: user.firebase_uid,
        email: user.email,
        emailVerified: user.email_verified,
        role
      },
      ...tokens
    });
  });

  // 3. Google & Apple OAuth Login
  const handleOAuthLogin = (provider: 'google' | 'apple') => {
    return async (req: FastifyRequest, reply: FastifyReply) => {
      const parsed = oauthSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.code(400).send({ ok: false, error: '無效的 OAuth 登入憑證格式' });
      }
      const platform = normalizePlatform(parsed.data.platform || req.headers['x-lzh-platform'] || req.headers['x-client-platform']);
      const sessionMode = normalizeSessionMode(parsed.data.sessionMode || req.headers['x-lzh-session-mode']);
      const deviceId = String(parsed.data.deviceId || 'default').slice(0, 128);

      const verified =
        provider === 'google'
          ? await verifyGoogleIdToken(parsed.data.idToken, config.googleClientIds)
          : await verifyAppleIdToken(parsed.data.idToken, config.appleClientIds);

      if (!verified) {
        return reply.code(401).send({ ok: false, code: 'OAUTH_INVALID', error: '第三方登入憑證驗證失敗或已過期' });
      }

      interface OAuthUserRow {
        id: string;
        firebase_uid: string | null;
        email: string | null;
        email_verified: boolean;
        role: string;
        is_banned: boolean;
        ban_reason: string;
        banned_at: Date | null;
        ban_expires_at: Date | null;
        deleted_at: Date | null;
      }

      const client = await pool.connect();
      let userRow: OAuthUserRow | null = null;

      try {
        await client.query('BEGIN');

        // 1) Look up by (provider, provider_subject)
        const idRes = await client.query<{ user_id: string }>(
          `SELECT user_id FROM user_identities WHERE provider = $1 AND provider_subject = $2 LIMIT 1`,
          [provider, verified.subject]
        );
        let matchedUserId = idRes.rows[0]?.user_id || null;

        // 2) Link by verified email if not yet linked in user_identities
        if (!matchedUserId && verified.email && verified.emailVerified) {
          const byEmail = await client.query<{ id: string }>(
            `SELECT id FROM users WHERE LOWER(email) = $1 AND deleted_at IS NULL LIMIT 1`,
            [verified.email]
          );
          if (byEmail.rows[0]?.id) {
            matchedUserId = byEmail.rows[0].id;
            await client.query(
              `INSERT INTO user_identities (user_id, provider, provider_subject, provider_email, raw_profile)
               VALUES ($1, $2, $3, $4, $5::jsonb)
               ON CONFLICT (user_id, provider) DO UPDATE SET
                 provider_subject = EXCLUDED.provider_subject,
                 provider_email = EXCLUDED.provider_email,
                 raw_profile = EXCLUDED.raw_profile`,
              [
                matchedUserId,
                provider,
                verified.subject,
                verified.email,
                JSON.stringify({ name: verified.name, picture: verified.picture })
              ]
            );
          }
        }

        // 3) Create brand new user if still unmatched
        if (!matchedUserId) {
          const emailVal = verified.email || null;
          const ins = await client.query<{ id: string }>(
            `INSERT INTO users (email, email_verified, role)
             VALUES ($1, $2, 'user')
             RETURNING id`,
            [emailVal, Boolean(verified.emailVerified)]
          );
          matchedUserId = ins.rows[0].id;

          await client.query(
            `INSERT INTO user_identities (user_id, provider, provider_subject, provider_email, raw_profile)
             VALUES ($1, $2, $3, $4, $5::jsonb)`,
            [
              matchedUserId,
              provider,
              verified.subject,
              verified.email,
              JSON.stringify({ name: verified.name, picture: verified.picture })
            ]
          );

          await initializeNewUserRecords(client, {
            userId: matchedUserId,
            nickname:
              parsed.data.nickname ||
              verified.name ||
              (verified.email ? verified.email.split('@')[0] : '學習者'),
            avatarUrl: verified.picture,
            suffixHint: matchedUserId.replace(/-/g, '')
          });
        }

        const uRes = await client.query<OAuthUserRow>(
          `SELECT id, firebase_uid, email, email_verified, role, is_banned, ban_reason,
                  banned_at, ban_expires_at, deleted_at
           FROM users WHERE id = $1 LIMIT 1`,
          [matchedUserId]
        );
        userRow = uRes.rows[0] || null;
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        client.release();
      }

      if (!userRow || userRow.deleted_at) {
        return reply.code(403).send({ ok: false, error: '帳號已停用或註銷' });
      }

      const ban = await checkAndAutoUnlockBan(pool, userRow);
      if (ban.isBanned) {
        return reply.code(403).send({
          ok: false,
          code: 'ACCOUNT_BANNED',
          error: `帳號已被封鎖：${ban.reason}`,
          ban
        });
      }

      const role = userRow.role === 'admin' ? 'admin' : 'user';
      const tokens = await issueSessionTokens(pool, sessionGuard, config.jwtSecret, {
        userId: userRow.id,
        role,
        firebaseUid: userRow.firebase_uid,
        platform,
        sessionMode,
        deviceId,
        userAgent: String(req.headers['user-agent'] || '')
      });
      setAuthCookies(reply, config, tokens.accessToken, tokens.refreshToken);

      return reply.send({
        ok: true,
        user: {
          id: userRow.id,
          firebaseUid: userRow.firebase_uid,
          email: userRow.email,
          emailVerified: userRow.email_verified,
          role
        },
        ...tokens
      });
    };
  };

  app.post('/v1/auth/oauth/google', authRateLimit, handleOAuthLogin('google'));
  app.post('/v1/auth/oauth/apple', authRateLimit, handleOAuthLogin('apple'));

  // 4. Silent transition exchange: Firebase ID token -> First-party JWT + Refresh Token
  app.post(
    '/v1/auth/exchange-firebase',
    authRateLimit,
    async (req: FastifyRequest, reply: FastifyReply) => {
      const rawBody = (req.body && typeof req.body === 'object') ? (req.body as Record<string, unknown>) : {};
      const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
      const headerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      const mergedPayload = {
        ...rawBody,
        idToken: typeof rawBody.idToken === 'string' && rawBody.idToken.trim() ? rawBody.idToken.trim() : headerToken
      };
      const parsed = oauthSchema.safeParse(mergedPayload);
      if (!parsed.success) {
        return reply.code(400).send({ ok: false, error: '無效的憑證格式' });
      }
      const fb = await verifyTransitionFirebaseToken(parsed.data.idToken, config.firebaseProjectId);
      if (!fb) {
        return reply.code(401).send({ ok: false, code: 'FIREBASE_TOKEN_INVALID', error: 'Firebase 憑證無效或已過期' });
      }

      const ctx = await authMiddleware.resolveAuth(req, {
        allowTransitionFirebase: true,
        explicitToken: parsed.data.idToken
      });
      if (!ctx) {
        return reply.code(401).send({ ok: false, error: '無法對應帳號' });
      }

      const platform = normalizePlatform(parsed.data.platform || req.headers['x-lzh-platform'] || req.headers['x-client-platform']);
      const sessionMode = normalizeSessionMode(parsed.data.sessionMode || req.headers['x-lzh-session-mode']);
      const deviceId = String(parsed.data.deviceId || 'default').slice(0, 128);
      const tokens = await issueSessionTokens(pool, sessionGuard, config.jwtSecret, {
        userId: ctx.userId,
        role: ctx.role,
        firebaseUid: ctx.firebaseUid,
        platform,
        sessionMode,
        deviceId,
        userAgent: String(req.headers['user-agent'] || '')
      });
      setAuthCookies(reply, config, tokens.accessToken, tokens.refreshToken);

      return reply.send({
        ok: true,
        user: {
          id: ctx.userId,
          firebaseUid: ctx.firebaseUid,
          email: ctx.email,
          role: ctx.role
        },
        ...tokens
      });
    }
  );

  // 5. Refresh Token Rotation (with reuse detection)
  app.post('/v1/auth/refresh', authRateLimit, async (req: FastifyRequest, reply: FastifyReply) => {
    const parsed = refreshSchema.safeParse(req.body || {});
    const rawRefresh =
      (parsed.success && parsed.data.refreshToken) || String(req.cookies?.lzh_refresh || '').trim();
    if (!rawRefresh) {
      return reply.code(401).send({ ok: false, code: 'NO_REFRESH_TOKEN', error: '缺少更新憑證' });
    }

    const tokenHash = hashTokenSha256(rawRefresh);
    const client = await pool.connect();

    try {
      await client.query('BEGIN');
      const tokRes = await client.query<{
        id: string;
        user_id: string;
        device_id: string;
        platform: string;
        expires_at: Date;
        revoked_at: Date | null;
      }>(
        `SELECT id, user_id, device_id, platform, expires_at, revoked_at
         FROM refresh_tokens
         WHERE token_hash = $1
         FOR UPDATE`,
        [tokenHash]
      );
      const existing = tokRes.rows[0];
      if (!existing) {
        await client.query('ROLLBACK');
        clearAuthCookies(reply, config);
        return reply.code(401).send({ ok: false, code: 'INVALID_REFRESH', error: '登入憑證無效，請重新登入' });
      }

      // Reuse detection: revoke all active tokens for this user if an already-revoked token is replayed
      if (existing.revoked_at) {
        await client.query(
          `UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL`,
          [existing.user_id]
        );
        await client.query('COMMIT');
        await sessionGuard.releaseSession(existing.user_id);
        clearAuthCookies(reply, config);
        return reply.code(401).send({ ok: false, code: 'REFRESH_REUSE_DETECTED', error: '偵測到異常憑證重用，請重新登入' });
      }

      if (existing.expires_at.getTime() <= Date.now()) {
        await client.query('UPDATE refresh_tokens SET revoked_at = now() WHERE id = $1', [existing.id]);
        await client.query('COMMIT');
        clearAuthCookies(reply, config);
        return reply.code(401).send({ ok: false, code: 'REFRESH_EXPIRED', error: '登入已過期，請重新登入' });
      }

      const uRes = await client.query<{
        id: string;
        firebase_uid: string | null;
        role: string;
        is_banned: boolean;
        ban_reason: string;
        banned_at: Date | null;
        ban_expires_at: Date | null;
        deleted_at: Date | null;
      }>(
        `SELECT id, firebase_uid, role, is_banned, ban_reason, banned_at, ban_expires_at, deleted_at
         FROM users WHERE id = $1 LIMIT 1`,
        [existing.user_id]
      );
      const user = uRes.rows[0];
      if (!user || user.deleted_at) {
        await client.query('ROLLBACK');
        return reply.code(401).send({ ok: false, error: '帳號不存在或已註銷' });
      }

      const nextRefresh = generateOpaqueToken(48);
      const nextHash = hashTokenSha256(nextRefresh);
      const nextPlatform = normalizePlatform(
        (parsed.success && parsed.data.platform) || existing.platform
      );
      const nextDevice =
        (parsed.success && parsed.data.deviceId) || existing.device_id || 'default';

      const insNext = await client.query<{ id: string }>(
        `INSERT INTO refresh_tokens (user_id, token_hash, device_id, platform, user_agent, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id`,
        [
          user.id,
          nextHash,
          nextDevice.slice(0, 128),
          nextPlatform,
          String(req.headers['user-agent'] || '').slice(0, 512),
          new Date(Date.now() + REFRESH_TTL_MS)
        ]
      );

      await client.query(
        `UPDATE refresh_tokens SET revoked_at = now(), replaced_by_id = $2 WHERE id = $1`,
        [existing.id, insNext.rows[0].id]
      );
      await client.query('COMMIT');

      const ban = await checkAndAutoUnlockBan(pool, user);
      if (ban.isBanned) {
        return reply.code(403).send({
          ok: false,
          code: 'ACCOUNT_BANNED',
          error: `帳號已被封鎖：${ban.reason}`,
          ban
        });
      }

      const sessionId = crypto.randomUUID();
      const refreshRole: 'user' | 'admin' = user.role === 'admin' ? 'admin' : 'user';
      const refreshSessionMode = normalizeSessionMode(
        (parsed.success && parsed.data.sessionMode) || req.headers['x-lzh-session-mode']
      );
      await sessionGuard.claimSession(user.id, sessionId, nextPlatform, nextDevice, {
        role: refreshRole,
        sessionMode: refreshSessionMode
      });
      const access = await signAccessToken(
        {
          sub: user.id,
          role: refreshRole,
          sid: sessionId,
          platform: nextPlatform,
          sm: refreshSessionMode,
          uid: user.firebase_uid || undefined
        },
        config.jwtSecret
      );
      setAuthCookies(reply, config, access.token, nextRefresh);

      return reply.send({
        ok: true,
        accessToken: access.token,
        expiresInSec: access.expiresInSec,
        refreshToken: nextRefresh,
        sessionId
      });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  });

  // 6. Logout
  app.post('/v1/auth/logout', async (req: FastifyRequest, reply: FastifyReply) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const rawRefresh = String(body.refreshToken || req.cookies?.lzh_refresh || '').trim();
    if (rawRefresh) {
      const h = hashTokenSha256(rawRefresh);
      await pool.query(
        `UPDATE refresh_tokens SET revoked_at = now() WHERE token_hash = $1 AND revoked_at IS NULL`,
        [h]
      );
    }
    const ctx = await authMiddleware.resolveAuth(req).catch(() => null);
    if (ctx) {
      await sessionGuard.releaseSession(ctx.userId, ctx.sessionId);
    }
    clearAuthCookies(reply, config);
    return reply.send({ ok: true });
  });

  // 7. Email Verification & Password Reset
  app.post('/v1/auth/verify-email', authRateLimit, async (req: FastifyRequest, reply: FastifyReply) => {
    const parsed = verifyTokenSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ ok: false, error: '無效的驗證碼' });
    }
    const tokenHash = hashTokenSha256(parsed.data.token);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const res = await client.query<{
        id: string;
        user_id: string | null;
        expires_at: Date;
        used_at: Date | null;
      }>(
        `SELECT id, user_id, expires_at, used_at
         FROM auth_verification_tokens
         WHERE token_hash = $1 AND purpose = 'email_verify'
         FOR UPDATE`,
        [tokenHash]
      );
      const row = res.rows[0];
      if (!row || row.used_at || row.expires_at.getTime() <= Date.now() || !row.user_id) {
        await client.query('ROLLBACK');
        return reply.code(400).send({ ok: false, error: '驗證連結無效或已過期' });
      }
      await client.query(`UPDATE auth_verification_tokens SET used_at = now() WHERE id = $1`, [row.id]);
      await client.query(`UPDATE users SET email_verified = TRUE, updated_at = now() WHERE id = $1`, [
        row.user_id
      ]);
      await client.query('COMMIT');
      return reply.send({ ok: true });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  });

  app.post(
    '/v1/auth/resend-verification',
    { preHandler: authMiddleware.requireAuth(), ...authRateLimit },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const authUser = req.authUser!;
      if (!authUser.email) {
        return reply.code(400).send({ ok: false, error: '此帳號尚未綁定電子郵件' });
      }
      const token = generateOpaqueToken(32);
      const tokenHash = hashTokenSha256(token);
      await pool.query(
        `INSERT INTO auth_verification_tokens (user_id, email, purpose, token_hash, expires_at)
         VALUES ($1, $2, 'email_verify', $3, $4)`,
        [authUser.userId, authUser.email, tokenHash, new Date(Date.now() + 24 * 60 * 60 * 1000)]
      );
      const mailRes = await sendAuthEmail(config, {
        to: authUser.email,
        purpose: 'email_verify',
        token
      });
      return reply.send({ ok: true, delivered: mailRes.delivered });
    }
  );

  app.post('/v1/auth/forgot-password', authRateLimit, async (req: FastifyRequest, reply: FastifyReply) => {
    const parsed = emailOnlySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ ok: false, error: '請輸入有效電子郵件' });
    }
    const email = parsed.data.email.toLowerCase();
    const uRes = await pool.query<{ id: string; deleted_at: Date | null }>(
      `SELECT id, deleted_at FROM users WHERE LOWER(email) = $1 LIMIT 1`,
      [email]
    );
    const user = uRes.rows[0];
    if (user && !user.deleted_at) {
      const token = generateOpaqueToken(32);
      const tokenHash = hashTokenSha256(token);
      await pool.query(
        `INSERT INTO auth_verification_tokens (user_id, email, purpose, token_hash, expires_at)
         VALUES ($1, $2, 'password_reset', $3, $4)`,
        [user.id, email, tokenHash, new Date(Date.now() + 30 * 60 * 1000)]
      );
      await sendAuthEmail(config, { to: email, purpose: 'password_reset', token }).catch((e) =>
        req.log.warn({ err: e }, 'Failed sending password reset email')
      );
    }
    // Always return ok to avoid email enumeration
    return reply.send({ ok: true });
  });

  app.post('/v1/auth/reset-password', authRateLimit, async (req: FastifyRequest, reply: FastifyReply) => {
    const parsed = resetPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ ok: false, error: '無效的重設參數或密碼長度不足 8 碼' });
    }
    const tokenHash = hashTokenSha256(parsed.data.token);
    const newHash = await hashPasswordArgon2id(parsed.data.newPassword);

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const res = await client.query<{
        id: string;
        user_id: string | null;
        expires_at: Date;
        used_at: Date | null;
      }>(
        `SELECT id, user_id, expires_at, used_at
         FROM auth_verification_tokens
         WHERE token_hash = $1 AND purpose = 'password_reset'
         FOR UPDATE`,
        [tokenHash]
      );
      const row = res.rows[0];
      if (!row || row.used_at || row.expires_at.getTime() <= Date.now() || !row.user_id) {
        await client.query('ROLLBACK');
        return reply.code(400).send({ ok: false, error: '重設連結無效或已過期' });
      }

      await client.query(`UPDATE auth_verification_tokens SET used_at = now() WHERE id = $1`, [row.id]);
      await client.query(
        `UPDATE users
         SET password_hash = $2, password_algo = 'argon2id', password_salt = NULL, updated_at = now()
         WHERE id = $1`,
        [row.user_id, newHash]
      );
      // Revoke all old refresh tokens after password reset
      await client.query(
        `UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL`,
        [row.user_id]
      );
      await client.query('COMMIT');
      await sessionGuard.releaseSession(row.user_id);
      return reply.send({ ok: true });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  });

  // 8. Scoped 10-min AI Sub-Token for Android Overlay / iOS Broadcast Extension
  app.post(
    '/v1/auth/ai-subtoken',
    { preHandler: authMiddleware.requireAuth({ allowTransitionFirebase: true }), ...authRateLimit },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const authUser = req.authUser!;
      const sub = await signAiSubToken(
        {
          sub: authUser.userId,
          role: authUser.role,
          platform: authUser.platform
        },
        config.jwtSecret
      );
      return reply.send({ ok: true, aiSubToken: sub.token, expiresInSec: sub.expiresInSec });
    }
  );

  // 9. SessionGuard Status & Explicit Claim
  app.get(
    '/v1/auth/session-status',
    { preHandler: authMiddleware.requireAuth({ allowTransitionFirebase: true }) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const authUser = req.authUser!;
      const active = await sessionGuard.getActiveSession(authUser.userId);
      const valid = await sessionGuard.isSessionValid(
        authUser.userId,
        authUser.sessionId,
        authUser.platform,
        { role: authUser.role, sessionMode: authUser.sessionMode }
      );
      return reply.send({
        ok: true,
        valid,
        currentSessionId: authUser.sessionId,
        activeSession: active
      });
    }
  );

  app.post(
    '/v1/auth/session/claim',
    { preHandler: authMiddleware.requireAuth() },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const authUser = req.authUser!;
      const body = (req.body || {}) as Record<string, unknown>;
      const claimSessionMode = normalizeSessionMode(
        body.sessionMode || req.headers['x-lzh-session-mode'] || authUser.sessionMode
      );
      await sessionGuard.claimSession(
        authUser.userId,
        authUser.sessionId,
        authUser.platform,
        String(body.deviceId || 'default'),
        { role: authUser.role, sessionMode: claimSessionMode }
      );
      return reply.send({ ok: true, sessionId: authUser.sessionId });
    }
  );

  // 10. Current Authenticated User Summary
  app.get(
    '/v1/auth/me',
    { preHandler: authMiddleware.requireAuth({ allowTransitionFirebase: true }) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const authUser = req.authUser!;
      const res = await pool.query<{
        id: string;
        firebase_uid: string | null;
        email: string | null;
        email_verified: boolean;
        role: string;
        coins_balance: number;
        nickname: string;
        avatar_url: string;
        tier: string;
        expires_at: Date | null;
      }>(
        `SELECT u.id, u.firebase_uid, u.email, u.email_verified, u.role, u.coins_balance,
                COALESCE(up.nickname, '學習者') AS nickname,
                COALESCE(up.avatar_url, '') AS avatar_url,
                COALESCE(um.tier, 'free') AS tier,
                um.expires_at
         FROM users u
         LEFT JOIN user_profiles up ON up.user_id = u.id
         LEFT JOIN user_memberships um ON um.user_id = u.id
         WHERE u.id = $1`,
        [authUser.userId]
      );
      const row = res.rows[0];
      if (!row) {
        return reply.code(404).send({ ok: false, error: '找不到使用者資料' });
      }
      return reply.send({
        ok: true,
        user: {
          id: row.id,
          firebaseUid: row.firebase_uid,
          email: row.email,
          emailVerified: row.email_verified,
          role: row.role,
          coins: row.coins_balance,
          nickname: row.nickname,
          avatarUrl: row.avatar_url,
          membership: {
            tier: row.tier,
            expiresAt: row.expires_at ? row.expires_at.getTime() : 0
          }
        }
      });
    }
  );

  // 11. Permanent Self-Deletion (removes PII/decks/sessions while preserving immutable coin_ledger & buyer snapshots)
  app.delete(
    '/v1/auth/account',
    { preHandler: authMiddleware.requireAuth() },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const authUser = req.authUser!;
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('DELETE FROM user_identities WHERE user_id = $1', [authUser.userId]);
        await client.query('DELETE FROM refresh_tokens WHERE user_id = $1', [authUser.userId]);
        await client.query('DELETE FROM auth_verification_tokens WHERE user_id = $1', [
          authUser.userId
        ]);
        await client.query('DELETE FROM decks WHERE user_id = $1', [authUser.userId]);
        await client.query('DELETE FROM sync_tombstones WHERE user_id = $1', [authUser.userId]);
        await client.query('DELETE FROM daily_study_activity WHERE user_id = $1', [authUser.userId]);
        await client.query('DELETE FROM user_settings WHERE user_id = $1', [authUser.userId]);
        await client.query('DELETE FROM user_ai_quotas WHERE user_id = $1', [authUser.userId]);
        await client.query('DELETE FROM user_memberships WHERE user_id = $1', [authUser.userId]);
        await client.query('DELETE FROM user_blocks WHERE blocker_user_id = $1 OR blocked_user_id = $1', [
          authUser.userId
        ]);
        await client.query('DELETE FROM friendships WHERE user_low_id = $1 OR user_high_id = $1', [
          authUser.userId
        ]);
        await client.query('DELETE FROM friend_requests WHERE from_user_id = $1 OR to_user_id = $1', [
          authUser.userId
        ]);
        await client.query('DELETE FROM group_invites WHERE from_user_id = $1 OR to_user_id = $1', [
          authUser.userId
        ]);
        await client.query('DELETE FROM chat_members WHERE user_id = $1', [authUser.userId]);
        await client.query(
          `UPDATE user_profiles
           SET nickname = $2,
               nickname_lower = $3,
               display_name = '',
               username = '',
               bio = '',
               avatar_url = '',
               updated_at = now()
           WHERE user_id = $1`,
          [
            authUser.userId,
            `已註銷用戶_${authUser.userId.slice(0, 6)}`,
            `deleted_${authUser.userId.replace(/-/g, '')}`
          ]
        );
        await client.query(
          `UPDATE users
           SET firebase_uid = NULL,
               email = NULL,
               email_verified = FALSE,
               password_hash = NULL,
               password_algo = NULL,
               password_salt = NULL,
               deleted_at = now(),
               updated_at = now()
           WHERE id = $1`,
          [authUser.userId]
        );
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        client.release();
      }

      await sessionGuard.releaseSession(authUser.userId);
      clearAuthCookies(reply, config);
      return reply.send({ ok: true });
    }
  );
}
