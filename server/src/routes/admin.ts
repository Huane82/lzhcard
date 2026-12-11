import crypto from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type pg from 'pg';
import type { ServerConfig } from '../config/env.js';
import { TIER_ORDER, type MembershipTier } from '../ai/quotaEngine.js';
import { verifyTransitionFirebaseToken } from '../auth/oauthVerifiers.js';
import { signAccessToken, verifySelfJwt } from '../auth/tokens.js';
import { applyCoinDeltaTx } from '../billing/coinLedger.js';
import { sanitizeJsonValue } from '../etl/normalizers.js';
import { extractBearerFromRequest, type createAuthenticateMiddleware } from '../middleware/authenticate.js';
import { backfillFirebaseUsers, isFirebaseAdminConfigured } from '../admin/firebaseBackfill.js';
import { initializeNewUserRecords } from '../auth/userProvisioning.js';

export interface AdminRoutesDeps {
  pool: pg.Pool;
  config: ServerConfig;
  authMiddleware: ReturnType<typeof createAuthenticateMiddleware>;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function isUuidLike(s: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
}

async function resolveTargetUserId(client: pg.Pool | pg.PoolClient, rawTarget: string): Promise<string | null> {
  const clean = String(rawTarget || '').trim();
  if (!clean) return null;
  const res = await client.query<{ id: string }>(
    `SELECT id FROM users
     WHERE (firebase_uid = $1 OR ($2::boolean AND id::text = $1))
       AND deleted_at IS NULL
     LIMIT 1`,
    [clean, isUuidLike(clean)]
  );
  return res.rows[0]?.id || null;
}

async function writeAdminAuditLog(
  client: pg.PoolClient,
  params: {
    adminUserId: string;
    action: string;
    targetType: string;
    targetId: string;
    diffPayload?: Record<string, unknown>;
    ipAddress?: string;
  }
) {
  await client.query(
    `INSERT INTO admin_audit_logs (
       admin_user_id, action, target_type, target_id, diff_payload, ip_address
     ) VALUES ($1, $2, $3, $4, $5::jsonb, $6)`,
    [
      params.adminUserId,
      params.action,
      params.targetType,
      params.targetId,
      JSON.stringify(sanitizeJsonValue(params.diffPayload || {}) || {}),
      String(params.ipAddress || '').slice(0, 128)
    ]
  );
}

async function executeSeasonResetTx(
  client: pg.PoolClient,
  triggeredByUserId: string | null,
  triggerMode: 'manual' | 'auto_schedule',
  nowMs = Date.now()
) {
  const seasonRes = await client.query<{ value: Record<string, unknown> }>(
    `SELECT value FROM system_settings WHERE key = 'season' FOR UPDATE`
  );
  const prevSeason = seasonRes.rows[0]?.value || {};
  const currentSeasonNumber = Math.max(1, Number(prevSeason.seasonNumber) || 1);
  const nextSeasonNumber = currentSeasonNumber + 1;

  // Record seasonal RP ledger snapshots before resetting progression (preserves coins, cards, store decks, cosmetics)
  const progRows = await client.query<{
    user_id: string;
    rank_points: number;
    rank_tier: string;
  }>(
    `SELECT up.user_id, up.rank_points, up.rank_tier
     FROM user_progression up
     JOIN users u ON u.id = up.user_id
     WHERE u.deleted_at IS NULL`
  );

  for (const r of progRows.rows) {
    if (r.rank_points !== 0 || r.rank_tier !== '青銅 III') {
      await client.query(
        `INSERT INTO player_rp_ledger (
           user_id, season_number, source_type, source_ref_id,
           rp_delta, rp_before, rp_after, tier_before, tier_after
         ) VALUES ($1, $2, 'season_reset', $3, $4, $5, 0, $6, '青銅 III')
         ON CONFLICT (user_id, source_type, source_ref_id) DO NOTHING`,
        [
          r.user_id,
          currentSeasonNumber,
          `season_${nextSeasonNumber}`,
          -r.rank_points,
          r.rank_points,
          r.rank_tier || '青銅 III'
        ]
      );
    }
  }

  const resetRes = await client.query(
    `UPDATE user_progression up
     SET level = 1,
         xp = 0,
         rank_tier = '青銅 III',
         rank_points = 0,
         duel_wins = 0,
         duel_total = 0,
         updated_at = now()
     FROM users u
     WHERE u.id = up.user_id AND u.deleted_at IS NULL`
  );
  const resetUsersCount = resetRes.rowCount || 0;

  const nextSeasonConfig = {
    seasonNumber: nextSeasonNumber,
    lastResetAt: nowMs,
    nextScheduledResetAt: 0,
    autoResetEnabled: false,
    updatedBy: triggeredByUserId || triggerMode,
    updatedAt: nowMs
  };

  await client.query(
    `INSERT INTO system_settings (key, value, updated_by, updated_at)
     VALUES ('season', $1::jsonb, $2, now())
     ON CONFLICT (key) DO UPDATE SET
       value = EXCLUDED.value,
       updated_by = EXCLUDED.updated_by,
       updated_at = now()`,
    [JSON.stringify(nextSeasonConfig), triggeredByUserId]
  );

  await client.query(
    `INSERT INTO season_resets (
       season_number, reset_users_count, triggered_by_user_id, trigger_mode, reset_at
     ) VALUES ($1, $2, $3, $4, now())
     ON CONFLICT (season_number) DO NOTHING`,
    [nextSeasonNumber, resetUsersCount, triggeredByUserId, triggerMode]
  );

  return { resetUsersCount, season: nextSeasonConfig };
}

export async function registerAdminRoutes(app: FastifyInstance, deps: AdminRoutesDeps) {
  const { pool, config, authMiddleware } = deps;
  const authOpts = { allowTransitionFirebase: true };

  // Dual-admin verification: valid auth identity + live DB users.role === 'admin' check
  const requireAdminPreHandler = async (req: FastifyRequest, reply: FastifyReply) => {
    await authMiddleware.requireAuth(authOpts)(req, reply);
    if (reply.sent) return;
    const roleRes = await pool.query<{ role: string; deleted_at: Date | null }>(
      'SELECT role, deleted_at FROM users WHERE id = $1 LIMIT 1',
      [req.authUser!.userId]
    );
    const row = roleRes.rows[0];
    if (!row || row.deleted_at || row.role !== 'admin') {
      return reply.code(403).send({ ok: false, code: 'FORBIDDEN', error: '僅限管理員帳號存取此功能' });
    }
  };

  // ==========================================================================
  // 1. Admin Player Listing
  // ==========================================================================

  const handleListPlayers = async (req: FastifyRequest) => {
    const query = (req.query || {}) as Record<string, unknown>;
    const q = String(query.q || '').trim().toLowerCase();
    const sortBy = String(query.sort || 'newest').trim();

    // 先回補 Firebase 上已註冊、但尚未進入 PostgreSQL 的新用戶與暱稱（2 分鐘節流；refresh=1 強制）
    const forceSync = String(query.refresh || '') === '1';
    const backfill = isFirebaseAdminConfigured()
      ? await backfillFirebaseUsers(pool, { force: forceSync })
      : null;

    const res = await pool.query(
      `SELECT u.id, u.firebase_uid, u.email, u.role, u.coins_balance,
              u.is_banned, u.ban_reason, u.banned_at, u.ban_expires_at,
              u.created_at AS user_created_at,
              u.updated_at AS user_updated_at,
              up.nickname, up.nickname_lower,
              up.cosmetic_frame, up.cosmetic_banner, up.cosmetic_title,
              up.unlocked_frames, up.unlocked_banners, up.unlocked_titles,
              um.tier, um.started_at AS mem_started_at, um.expires_at AS mem_expires_at, um.source AS mem_source,
              pr.xp, pr.level, pr.streak_days, pr.streak_shields, pr.last_active_date,
              pr.rank_tier, pr.rank_points, pr.duel_wins, pr.duel_total, pr.last_synced_at
       FROM users u
       LEFT JOIN user_profiles up ON up.user_id = u.id
       LEFT JOIN user_memberships um ON um.user_id = u.id
       LEFT JOIN user_progression pr ON pr.user_id = u.id
       WHERE u.deleted_at IS NULL`
    );

    const cosOwnedRes = await pool.query<{ user_id: string; cosmetic_id: string }>(
      'SELECT user_id, cosmetic_id FROM user_owned_cosmetics'
    );
    const cosByUser = new Map<string, string[]>();
    for (const c of cosOwnedRes.rows) {
      const arr = cosByUser.get(c.user_id) || [];
      arr.push(c.cosmetic_id);
      cosByUser.set(c.user_id, arr);
    }

    let players = res.rows.map((r) => {
      const lastActiveAt = Math.max(
        r.last_synced_at ? new Date(r.last_synced_at).getTime() : 0,
        r.user_updated_at ? new Date(r.user_updated_at).getTime() : 0
      );
      return {
        uid: r.firebase_uid || r.id,
        uuid: r.id,
        email: r.email || '',
        nickname: r.nickname || '學習者',
        nicknameLower: r.nickname_lower || '',
        coins: r.coins_balance || 0,
        role: r.role || 'user',
        isAdmin: r.role === 'admin',
        membership: {
          tier: r.tier || 'free',
          startedAt: r.mem_started_at ? new Date(r.mem_started_at).getTime() : 0,
          expiresAt: r.mem_expires_at ? new Date(r.mem_expires_at).getTime() : 0,
          source: r.mem_source || ''
        },
        progression: {
          xp: Number(r.xp) || 0,
          level: r.level || 1,
          streakDays: r.streak_days || 0,
          streakShields: r.streak_shields || 0,
          lastActiveDate: r.last_active_date || '',
          rankTier: r.rank_tier || '青銅 III',
          rankPoints: r.rank_points || 0,
          duelWins: r.duel_wins || 0,
          duelTotal: r.duel_total || 0
        },
        cosmetics: {
          frame: r.cosmetic_frame || 'default',
          banner: r.cosmetic_banner || 'default',
          title: r.cosmetic_title || 'newcomer',
          unlockedFrames: r.unlocked_frames || [],
          unlockedBanners: r.unlocked_banners || [],
          unlockedTitles: r.unlocked_titles || []
        },
        purchasedCosmetics: cosByUser.get(r.id) || [],
        ban: {
          isBanned: Boolean(r.is_banned),
          reason: r.ban_reason || '',
          bannedAt: r.banned_at ? new Date(r.banned_at).getTime() : 0,
          expiresAt: r.ban_expires_at ? new Date(r.ban_expires_at).getTime() : 0
        },
        lastActiveAt,
        createdAt: r.user_created_at ? new Date(r.user_created_at).getTime() : 0
      };
    });

    if (q) {
      players = players.filter(
        (p) =>
          p.uuid.toLowerCase().includes(q) ||
          p.uid.toLowerCase().includes(q) ||
          p.email.toLowerCase().includes(q) ||
          p.nickname.toLowerCase().includes(q) ||
          p.nicknameLower.includes(q)
      );
    }

    players.sort((a, b) => {
      if (sortBy === 'newest') return b.createdAt - a.createdAt;
      if (sortBy === 'level') return b.progression.level - a.progression.level || b.progression.xp - a.progression.xp;
      if (sortBy === 'coins') return b.coins - a.coins;
      if (sortBy === 'banned') return Number(b.ban.isBanned) - Number(a.ban.isBanned);
      if (sortBy === 'lastActive') return b.lastActiveAt - a.lastActiveAt;
      return b.progression.rankPoints - a.progression.rankPoints || b.progression.level - a.progression.level;
    });

    return {
      ok: true,
      total: players.length,
      players,
      firebaseSync: backfill
        ? {
            available: backfill.available,
            ok: backfill.ok,
            created: backfill.created,
            linked: backfill.linked,
            nicknamesUpdated: backfill.nicknamesUpdated,
            ranAt: backfill.ranAt,
            error: backfill.error || ''
          }
        : { available: false, ok: false, created: 0, linked: 0, nicknamesUpdated: 0, ranAt: 0, error: '' }
    };
  };

  app.get('/v1/admin/players', { preHandler: requireAdminPreHandler }, handleListPlayers);
  app.get('/admin/players', { preHandler: requireAdminPreHandler }, handleListPlayers);

  // 手動強制同步 Firebase 用戶（管理面板「同步新用戶」按鈕）
  const handleSyncFirebaseUsers = async () => {
    if (!isFirebaseAdminConfigured()) {
      return {
        ok: false,
        available: false,
        error: '伺服器尚未設定 GOOGLE_APPLICATION_CREDENTIALS（Firebase 服務帳戶），無法直接讀取 Firebase 用戶'
      };
    }
    const result = await backfillFirebaseUsers(pool, { force: true });
    return { ...result };
  };
  app.post('/v1/admin/players/sync-firebase', { preHandler: requireAdminPreHandler }, handleSyncFirebaseUsers);
  app.post('/admin/players/sync-firebase', { preHandler: requireAdminPreHandler }, handleSyncFirebaseUsers);

  // 管理員瀏覽器端雙源補錄（免伺服器服務帳戶金鑰亦可即時將 Firestore 新用戶寫入 PostgreSQL）
  const handleUpsertPlayersBatch = async (req: FastifyRequest, reply: FastifyReply) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const rawList = Array.isArray(body.players) ? body.players : [];
    if (rawList.length === 0) {
      return reply.send({ ok: true, created: 0, linked: 0, nicknamesUpdated: 0 });
    }
    const items = rawList.slice(0, 500);
    let created = 0;
    let linked = 0;
    let nicknamesUpdated = 0;

    const existingRes = await pool.query<{ id: string; firebase_uid: string | null; email: string | null }>(
      'SELECT id, firebase_uid, email FROM users WHERE deleted_at IS NULL'
    );
    const byUid = new Map<string, string>();
    const byEmailUnlinked = new Map<string, string>();
    const takenEmails = new Set<string>();
    for (const r of existingRes.rows) {
      if (r.firebase_uid) byUid.set(r.firebase_uid, r.id);
      if (r.email) {
        const em = r.email.toLowerCase();
        takenEmails.add(em);
        if (!r.firebase_uid) byEmailUnlinked.set(em, r.id);
      }
    }

    for (const raw of items) {
      if (!raw || typeof raw !== 'object') continue;
      const item = raw as Record<string, unknown>;
      const uid = String(item.uid || '').trim().slice(0, 128);
      if (!uid || isUuidLike(uid)) continue;
      const email = String(item.email || '').trim().toLowerCase().slice(0, 254);
      const rawNick = String(item.nickname || item.displayName || '').trim().slice(0, 40);
      const createdAtMs = Number(item.createdAt) || 0;
      const createdAtDate = createdAtMs > 946684800000 ? new Date(createdAtMs) : new Date();

      const existingUserId = byUid.get(uid);
      if (existingUserId) {
        if (rawNick && rawNick !== '學習者') {
          const curProf = await pool.query<{ nickname: string | null }>(
            'SELECT nickname FROM user_profiles WHERE user_id = $1 LIMIT 1',
            [existingUserId]
          );
          const curNick = String(curProf.rows[0]?.nickname || '').trim();
          if (!curNick || curNick === '學習者') {
            const normLower = rawNick.toLowerCase().replace(/\s+/g, '');
            const conflict = await pool.query<{ user_id: string }>(
              'SELECT user_id FROM user_profiles WHERE nickname_lower = $1 AND user_id <> $2 LIMIT 1',
              [normLower, existingUserId]
            );
            if ((conflict.rowCount || 0) === 0 && normLower) {
              await pool.query(
                'UPDATE user_profiles SET nickname = $2, nickname_lower = $3, display_name = $2, updated_at = now() WHERE user_id = $1',
                [existingUserId, rawNick, normLower]
              );
              nicknamesUpdated += 1;
            }
          }
        }
        continue;
      }

      const linkTarget = email ? byEmailUnlinked.get(email) : undefined;
      if (linkTarget) {
        await pool.query(
          'UPDATE users SET firebase_uid = $2, updated_at = now() WHERE id = $1 AND firebase_uid IS NULL',
          [linkTarget, uid]
        );
        byUid.set(uid, linkTarget);
        byEmailUnlinked.delete(email);
        linked += 1;
        continue;
      }

      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const ins = await client.query<{ id: string }>(
          `INSERT INTO users (firebase_uid, email, email_verified, role, created_at)
           VALUES ($1, $2, TRUE, 'user', $3)
           ON CONFLICT (firebase_uid) DO UPDATE SET updated_at = now()
           RETURNING id`,
          [uid, email && !takenEmails.has(email) ? email : null, createdAtDate]
        );
        const userId = ins.rows[0].id;
        await initializeNewUserRecords(client, {
          userId,
          nickname: rawNick || (email ? email.split('@')[0] : '學習者'),
          avatarUrl: String(item.photoURL || '').slice(0, 500),
          suffixHint: uid
        });
        await client.query('COMMIT');
        byUid.set(uid, userId);
        if (email) takenEmails.add(email);
        created += 1;
      } catch {
        await client.query('ROLLBACK').catch(() => {});
      } finally {
        client.release();
      }
    }

    return reply.send({ ok: true, created, linked, nicknamesUpdated });
  };
  app.post('/v1/admin/players/upsert-batch', { preHandler: requireAdminPreHandler }, handleUpsertPlayersBatch);
  app.post('/admin/players/upsert-batch', { preHandler: requireAdminPreHandler }, handleUpsertPlayersBatch);

  // ==========================================================================
  // 2. Admin Update Player (Coins via coin_ledger, Membership, Quota, Progression, Cosmetics)
  // ==========================================================================

  const handleUpdatePlayer = async (req: FastifyRequest, reply: FastifyReply) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const targetRaw = String(body.targetUid || body.targetUserId || '').trim();
    if (!targetRaw) return reply.code(400).send({ ok: false, error: '缺少 targetUid' });

    const nowMs = Date.now();
    const adminUserId = req.authUser!.userId;
    const client = await pool.connect();

    try {
      await client.query('BEGIN');
      const targetUserId = await resolveTargetUserId(client, targetRaw);
      if (!targetUserId) {
        await client.query('ROLLBACK');
        return reply.code(404).send({ ok: false, error: '找不到該玩家資料' });
      }

      const diffLog: Record<string, unknown> = {};
      let touched = false;

      if (body.coins !== undefined && body.coins !== null && Number.isFinite(Number(body.coins))) {
        const targetCoins = Math.max(0, Math.floor(Number(body.coins)));
        const uRes = await client.query<{ coins_balance: number }>(
          'SELECT coins_balance FROM users WHERE id = $1 FOR UPDATE',
          [targetUserId]
        );
        const curCoins = uRes.rows[0]?.coins_balance ?? 0;
        const delta = targetCoins - curCoins;
        if (delta !== 0) {
          await applyCoinDeltaTx(client, {
            userId: targetUserId,
            delta,
            reason: 'admin_adjust',
            refType: 'admin_player_update',
            refId: targetUserId,
            actorUserId: adminUserId,
            metadata: { coinsBefore: curCoins, coinsAfter: targetCoins }
          });
        }
        diffLog.coins = { from: curCoins, to: targetCoins };
        touched = true;
      }

      if (body.membership && typeof body.membership === 'object') {
        const m = body.membership as Record<string, unknown>;
        const reqTier = String(m.tier || 'free').trim() as MembershipTier;
        const validTier: MembershipTier = TIER_ORDER.includes(reqTier) ? reqTier : 'free';
        const days = Math.max(0, Math.floor(Number(m.days) || 0));

        if (validTier === 'free' || days === 0) {
          await client.query(
            `UPDATE user_memberships
             SET tier = 'free', tier_price_ntd = 0, started_at = NULL, expires_at = NULL,
                 auto_downgraded_at = NULL, source = 'admin_grant', updated_at = now()
             WHERE user_id = $1`,
            [targetUserId]
          );
          diffLog.membership = { tier: 'free', days: 0 };
        } else {
          await client.query(
            `INSERT INTO user_memberships (
               user_id, tier, billing_cycle, started_at, expires_at,
               auto_downgraded_at, source, updated_at
             ) VALUES ($1, $2, 'monthly', $3, $4, NULL, 'admin_grant', now())
             ON CONFLICT (user_id) DO UPDATE SET
               tier = EXCLUDED.tier,
               started_at = EXCLUDED.started_at,
               expires_at = EXCLUDED.expires_at,
               auto_downgraded_at = NULL,
               source = 'admin_grant',
               updated_at = now()`,
            [targetUserId, validTier, new Date(nowMs), new Date(nowMs + days * DAY_MS)]
          );
          diffLog.membership = { tier: validTier, days };
        }
        touched = true;
      }

      if (body.resetQuota === true) {
        await client.query(
          `UPDATE user_ai_quotas
           SET daily_date = '', monthly_key = '',
               daily_def_fill = 0, daily_article_gen = 0, daily_vision_ocr = 0, daily_fast_refine = 0,
               monthly_def_fill = 0, monthly_article_gen = 0, monthly_vision_ocr = 0, monthly_fast_refine = 0,
               updated_at = now()
           WHERE user_id = $1`,
          [targetUserId]
        );
        diffLog.resetQuota = true;
        touched = true;
      }

      if (body.progression && typeof body.progression === 'object') {
        const p = body.progression as Record<string, unknown>;
        await client.query(
          `UPDATE user_progression
           SET level = COALESCE($2, level),
               xp = COALESCE($3, xp),
               rank_points = COALESCE($4, rank_points),
               rank_tier = COALESCE($5, rank_tier),
               updated_at = now()
           WHERE user_id = $1`,
          [
            targetUserId,
            p.level !== undefined ? Math.max(1, Math.floor(Number(p.level) || 1)) : null,
            p.xp !== undefined ? Math.max(0, Math.floor(Number(p.xp) || 0)) : null,
            p.rankPoints !== undefined ? Math.max(0, Math.floor(Number(p.rankPoints) || 0)) : null,
            p.rankTier !== undefined && String(p.rankTier).trim() ? String(p.rankTier).trim() : null
          ]
        );
        diffLog.progression = p;
        touched = true;
      }

      if (body.cosmetics && typeof body.cosmetics === 'object') {
        const c = body.cosmetics as Record<string, unknown>;
        await client.query(
          `UPDATE user_profiles
           SET unlocked_frames = COALESCE($2::jsonb, unlocked_frames),
               unlocked_banners = COALESCE($3::jsonb, unlocked_banners),
               unlocked_titles = COALESCE($4::jsonb, unlocked_titles),
               updated_at = now()
           WHERE user_id = $1`,
          [
            targetUserId,
            Array.isArray(c.unlockedFrames) ? JSON.stringify(c.unlockedFrames) : null,
            Array.isArray(c.unlockedBanners) ? JSON.stringify(c.unlockedBanners) : null,
            Array.isArray(c.unlockedTitles) ? JSON.stringify(c.unlockedTitles) : null
          ]
        );
        diffLog.cosmetics = c;
        touched = true;
      }

      if (Array.isArray(body.purchasedCosmetics)) {
        await client.query('DELETE FROM user_owned_cosmetics WHERE user_id = $1', [targetUserId]);
        for (const cid of body.purchasedCosmetics) {
          const cleanId = String(cid || '').trim();
          if (cleanId) {
            await client.query(
              `INSERT INTO user_owned_cosmetics (user_id, cosmetic_id, source)
               VALUES ($1, $2, 'admin_grant') ON CONFLICT DO NOTHING`,
              [targetUserId, cleanId]
            );
          }
        }
        diffLog.purchasedCosmetics = body.purchasedCosmetics;
        touched = true;
      }

      if (!touched) {
        await client.query('ROLLBACK');
        return reply.code(400).send({ ok: false, error: '沒有可更新的欄位' });
      }

      await writeAdminAuditLog(client, {
        adminUserId,
        action: 'player.update',
        targetType: 'user',
        targetId: targetUserId,
        diffPayload: diffLog,
        ipAddress: req.ip
      });

      await client.query('COMMIT');
      return reply.send({ ok: true, targetUserId, updated: diffLog });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  };

  app.post('/v1/admin/player/update', { preHandler: requireAdminPreHandler }, handleUpdatePlayer);
  app.post('/admin/player/update', { preHandler: requireAdminPreHandler }, handleUpdatePlayer);

  // ==========================================================================
  // 3. Admin Ban / Unban Player
  // ==========================================================================

  const handleBanPlayer = async (req: FastifyRequest, reply: FastifyReply) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const targetRaw = String(body.targetUid || body.targetUserId || '').trim();
    if (!targetRaw) return reply.code(400).send({ ok: false, error: '缺少 targetUid' });

    const adminUserId = req.authUser!.userId;
    const action = String(body.action || 'ban').trim().toLowerCase();
    const nowMs = Date.now();
    const client = await pool.connect();

    try {
      await client.query('BEGIN');
      const targetUserId = await resolveTargetUserId(client, targetRaw);
      if (!targetUserId) {
        await client.query('ROLLBACK');
        return reply.code(404).send({ ok: false, error: '找不到該玩家資料' });
      }
      if (targetUserId === adminUserId) {
        await client.query('ROLLBACK');
        return reply.code(400).send({ ok: false, error: '無法封鎖目前正在操作中的管理員帳號' });
      }

      if (action === 'unban') {
        await client.query(
          `UPDATE users
           SET is_banned = FALSE, ban_reason = '', ban_expires_at = NULL,
               unbanned_at = now(), unbanned_by = $2, updated_at = now()
           WHERE id = $1`,
          [targetUserId, adminUserId]
        );
        await writeAdminAuditLog(client, {
          adminUserId,
          action: 'player.unban',
          targetType: 'user',
          targetId: targetUserId,
          ipAddress: req.ip
        });
      } else {
        const reason = String(body.reason || '違反社群或服務使用規範').trim().slice(0, 300);
        const durationMinutes = Number(body.durationMinutes || 0);
        const durationDays = Number(body.durationDays || 0);
        const explicitExpiresAt = Number(body.expiresAt || 0);
        let expiresAtMs = 0;
        if (explicitExpiresAt > nowMs) expiresAtMs = Math.floor(explicitExpiresAt);
        else if (durationMinutes > 0) expiresAtMs = nowMs + Math.floor(durationMinutes * 60_000);
        else if (durationDays > 0) expiresAtMs = nowMs + Math.floor(durationDays * DAY_MS);

        await client.query(
          `UPDATE users
           SET is_banned = TRUE,
               ban_reason = $2,
               banned_at = now(),
               banned_by = $3,
               ban_expires_at = $4,
               updated_at = now()
           WHERE id = $1`,
          [
            targetUserId,
            reason || '違反社群或服務使用規範',
            adminUserId,
            expiresAtMs > 0 ? new Date(expiresAtMs) : null
          ]
        );
        await writeAdminAuditLog(client, {
          adminUserId,
          action: 'player.ban',
          targetType: 'user',
          targetId: targetUserId,
          diffPayload: { reason, expiresAtMs },
          ipAddress: req.ip
        });
      }

      await client.query('COMMIT');
      return reply.send({ ok: true, targetUserId, action });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  };

  app.post('/v1/admin/player/ban', { preHandler: requireAdminPreHandler }, handleBanPlayer);
  app.post('/admin/player/ban', { preHandler: requireAdminPreHandler }, handleBanPlayer);

  // ==========================================================================
  // 4. Appeals (Admin List/Resolve + User Status/Submit)
  // ==========================================================================

  const handleListAppeals = async () => {
    const res = await pool.query(
      `SELECT id, legacy_firestore_id, user_id, email_snapshot, nickname_snapshot,
              ban_reason_snapshot, ban_expires_at, message, status,
              resolved_by, resolved_at, admin_note, created_at
       FROM ban_appeals
       ORDER BY created_at DESC
       LIMIT 200`
    );
    return {
      ok: true,
      appeals: res.rows.map((a) => ({
        id: a.legacy_firestore_id || a.id,
        uuid: a.id,
        uid: a.user_id || '',
        email: a.email_snapshot,
        nickname: a.nickname_snapshot,
        banReason: a.ban_reason_snapshot,
        banExpiresAt: a.ban_expires_at ? new Date(a.ban_expires_at).getTime() : 0,
        message: a.message,
        status: a.status,
        createdAt: new Date(a.created_at).getTime(),
        resolvedAt: a.resolved_at ? new Date(a.resolved_at).getTime() : 0,
        resolvedBy: a.resolved_by || '',
        adminNote: a.admin_note || ''
      }))
    };
  };

  app.get('/v1/admin/appeals', { preHandler: requireAdminPreHandler }, handleListAppeals);
  app.get('/admin/appeals', { preHandler: requireAdminPreHandler }, handleListAppeals);

  const handleResolveAppeal = async (req: FastifyRequest, reply: FastifyReply) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const appealId = String(body.appealId || '').trim();
    const decision = String(body.decision || '').trim().toLowerCase();
    const adminNote = String(body.adminNote || '').trim().slice(0, 300);

    if (!appealId || (decision !== 'approve' && decision !== 'reject')) {
      return reply
        .code(400)
        .send({ ok: false, error: '請提供有效的 appealId 與 decision (approve/reject)' });
    }

    const adminUserId = req.authUser!.userId;
    const newStatus = decision === 'approve' ? 'approved' : 'rejected';
    const client = await pool.connect();

    try {
      await client.query('BEGIN');
      const aRes = await client.query<{ id: string; user_id: string | null }>(
        `SELECT id, user_id FROM ban_appeals
         WHERE (legacy_firestore_id = $1 OR ($2::boolean AND id::text = $1))
         FOR UPDATE`,
        [appealId, isUuidLike(appealId)]
      );
      const appeal = aRes.rows[0];
      if (!appeal) {
        await client.query('ROLLBACK');
        return reply.code(404).send({ ok: false, error: '找不到該申訴紀錄' });
      }

      await client.query(
        `UPDATE ban_appeals
         SET status = $2, resolved_by = $3, resolved_at = now(), admin_note = $4
         WHERE id = $1`,
        [appeal.id, newStatus, adminUserId, adminNote]
      );

      if (decision === 'approve' && appeal.user_id) {
        await client.query(
          `UPDATE users
           SET is_banned = FALSE, ban_reason = '', ban_expires_at = NULL,
               unbanned_at = now(), unbanned_by = $2, updated_at = now()
           WHERE id = $1`,
          [appeal.user_id, adminUserId]
        );
      }

      await writeAdminAuditLog(client, {
        adminUserId,
        action: `appeal.${decision}`,
        targetType: 'ban_appeal',
        targetId: appeal.id,
        diffPayload: { status: newStatus, adminNote },
        ipAddress: req.ip
      });

      await client.query('COMMIT');
      return reply.send({ ok: true, appealId, status: newStatus });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  };

  app.post('/v1/admin/appeal/resolve', { preHandler: requireAdminPreHandler }, handleResolveAppeal);
  app.post('/admin/appeal/resolve', { preHandler: requireAdminPreHandler }, handleResolveAppeal);

  // User ban status (bypasses requireAuth's 403 ban block via custom check)
  const handleGetBanStatus = async (req: FastifyRequest, reply: FastifyReply) => {
    const authRes = await authMiddleware.resolveAuth(req, authOpts).catch((err) => {
      const e = err as { code?: string; ban?: { reason?: string; bannedAtMs?: number; expiresAtMs?: number } };
      if (e.code === 'ACCOUNT_BANNED' && e.ban) {
        return {
          banned: true as const,
          ban: {
            isBanned: true,
            reason: e.ban.reason || '違反使用規範',
            bannedAt: e.ban.bannedAtMs || 0,
            expiresAt: e.ban.expiresAtMs || 0
          }
        };
      }
      return null;
    });
    if (!authRes) {
      return reply.code(401).send({ ok: false, error: '缺少有效身份憑證' });
    }
    if ('banned' in authRes) {
      return reply.send({ ok: true, ban: authRes.ban });
    }
    return reply.send({ ok: true, ban: { isBanned: false, reason: '', bannedAt: 0, expiresAt: 0 } });
  };

  app.get('/v1/ban/status', handleGetBanStatus);
  app.get('/ban/status', handleGetBanStatus);

  const handleSubmitBanAppeal = async (req: FastifyRequest, reply: FastifyReply) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const message = String(body.message || '').trim().slice(0, 600);
    if (!message) {
      return reply.code(400).send({ ok: false, error: '請填寫申訴說明內容' });
    }

    let userId = '';
    let isBannedThrew = false;
    try {
      const ctx = await authMiddleware.resolveAuth(req, authOpts);
      if (ctx) userId = ctx.userId;
    } catch (err) {
      // Allow banned users submitting appeal ONLY after cryptographic token verification below
      const e = err as { code?: string };
      if (e.code !== 'ACCOUNT_BANNED') {
        return reply.code(401).send({ ok: false, error: '身份憑證無效' });
      }
      isBannedThrew = true;
    }

    if (!userId && isBannedThrew) {
      const raw = extractBearerFromRequest(req);
      if (raw) {
        const selfClaims = await verifySelfJwt(raw, config.jwtSecret, 'access');
        if (selfClaims?.sub && isUuidLike(selfClaims.sub)) {
          const checkUser = await pool.query<{ id: string }>(
            'SELECT id FROM users WHERE id = $1 AND deleted_at IS NULL AND is_banned = TRUE LIMIT 1',
            [selfClaims.sub]
          );
          if (checkUser.rows[0]) userId = checkUser.rows[0].id;
        } else {
          const fbIdentity = await verifyTransitionFirebaseToken(raw, config.firebaseProjectId);
          if (fbIdentity?.subject) {
            const checkFbUser = await pool.query<{ id: string }>(
              'SELECT id FROM users WHERE firebase_uid = $1 AND deleted_at IS NULL AND is_banned = TRUE LIMIT 1',
              [fbIdentity.subject]
            );
            if (checkFbUser.rows[0]) userId = checkFbUser.rows[0].id;
          }
        }
      }
    }

    if (!userId) {
      return reply.code(401).send({ ok: false, error: '無法驗證申訴帳號身份' });
    }

    const uRes = await pool.query<{
      id: string;
      email: string | null;
      is_banned: boolean;
      ban_reason: string;
      ban_expires_at: Date | null;
      nickname: string;
    }>(
      `SELECT u.id, u.email, u.is_banned, u.ban_reason, u.ban_expires_at,
              COALESCE(up.nickname, '學習者') AS nickname
       FROM users u
       LEFT JOIN user_profiles up ON up.user_id = u.id
       WHERE u.id = $1 LIMIT 1`,
      [userId]
    );
    const u = uRes.rows[0];
    if (!u || !u.is_banned) {
      return reply.code(400).send({ ok: false, error: '目前帳號未被封鎖，無需提交申訴' });
    }

    const ins = await pool.query<{ id: string }>(
      `INSERT INTO ban_appeals (
         user_id, email_snapshot, nickname_snapshot, ban_reason_snapshot, ban_expires_at, message, status
       ) VALUES ($1, $2, $3, $4, $5, $6, 'pending')
       RETURNING id`,
      [u.id, u.email || '', u.nickname, u.ban_reason || '', u.ban_expires_at, message]
    );

    return reply.send({ ok: true, appealId: ins.rows[0].id, message: '申訴已送出，請等待管理員審核。' });
  };

  app.post('/v1/ban/appeal', handleSubmitBanAppeal);
  app.post('/ban/appeal', handleSubmitBanAppeal);

  // ==========================================================================
  // 5. Season Reset, Schedule & Auto-Trigger Status + Admin Audit Logs
  // ==========================================================================

  const handleSeasonReset = async (req: FastifyRequest, reply: FastifyReply) => {
    const adminUserId = req.authUser!.userId;
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const res = await executeSeasonResetTx(client, adminUserId, 'manual');
      await writeAdminAuditLog(client, {
        adminUserId,
        action: 'season.reset',
        targetType: 'system_settings',
        targetId: 'season',
        diffPayload: res.season,
        ipAddress: req.ip
      });
      await client.query('COMMIT');
      return reply.send({ ok: true, ...res });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  };

  app.post('/v1/admin/season/reset', { preHandler: requireAdminPreHandler }, handleSeasonReset);
  app.post('/admin/season/reset', { preHandler: requireAdminPreHandler }, handleSeasonReset);

  const handleSeasonSchedule = async (req: FastifyRequest, reply: FastifyReply) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const nowMs = Date.now();
    const clearSchedule = Boolean(body.clear);
    const days = Number(body.days || 0);
    const explicitAt = Number(body.nextScheduledResetAt || 0);

    let nextAt = 0;
    if (!clearSchedule) {
      if (explicitAt > nowMs) nextAt = Math.floor(explicitAt);
      else if (days > 0) nextAt = nowMs + Math.floor(days * DAY_MS);
      else {
        return reply.code(400).send({ ok: false, error: '請設定有效的天數或未來的排程時間' });
      }
    }

    const adminUserId = req.authUser!.userId;
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const prevRes = await client.query<{ value: Record<string, unknown> }>(
        `SELECT value FROM system_settings WHERE key = 'season' FOR UPDATE`
      );
      const prev = prevRes.rows[0]?.value || {};
      const nextSeason = {
        seasonNumber: Math.max(1, Number(prev.seasonNumber) || 1),
        lastResetAt: Number(prev.lastResetAt) || 0,
        nextScheduledResetAt: nextAt,
        autoResetEnabled: !clearSchedule && nextAt > nowMs,
        updatedBy: adminUserId,
        updatedAt: nowMs
      };
      await client.query(
        `INSERT INTO system_settings (key, value, updated_by, updated_at)
         VALUES ('season', $1::jsonb, $2, now())
         ON CONFLICT (key) DO UPDATE SET
           value = EXCLUDED.value,
           updated_by = EXCLUDED.updated_by,
           updated_at = now()`,
        [JSON.stringify(nextSeason), adminUserId]
      );
      await writeAdminAuditLog(client, {
        adminUserId,
        action: 'season.schedule',
        targetType: 'system_settings',
        targetId: 'season',
        diffPayload: nextSeason,
        ipAddress: req.ip
      });
      await client.query('COMMIT');
      return reply.send({ ok: true, season: nextSeason });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  };

  app.post('/v1/admin/season/schedule', { preHandler: requireAdminPreHandler }, handleSeasonSchedule);
  app.post('/admin/season/schedule', { preHandler: requireAdminPreHandler }, handleSeasonSchedule);

  const handleSeasonStatus = async (_req: FastifyRequest, reply: FastifyReply) => {
    const nowMs = Date.now();
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const res = await client.query<{ value: Record<string, unknown> }>(
        `SELECT value FROM system_settings WHERE key = 'season' FOR UPDATE`
      );
      const data = res.rows[0]?.value;
      if (!data) {
        await client.query('COMMIT');
        return reply.send({
          ok: true,
          season: { seasonNumber: 1, lastResetAt: 0, nextScheduledResetAt: 0, autoResetEnabled: false }
        });
      }
      const autoResetEnabled = Boolean(data.autoResetEnabled);
      const nextScheduledResetAt = Number(data.nextScheduledResetAt) || 0;

      if (autoResetEnabled && nextScheduledResetAt > 0 && nowMs >= nextScheduledResetAt) {
        const resetRes = await executeSeasonResetTx(client, null, 'auto_schedule', nowMs);
        await client.query('COMMIT');
        return reply.send({ ok: true, autoTriggered: true, season: resetRes.season });
      }

      await client.query('COMMIT');
      return reply.send({
        ok: true,
        season: {
          seasonNumber: Math.max(1, Number(data.seasonNumber) || 1),
          lastResetAt: Number(data.lastResetAt) || 0,
          nextScheduledResetAt,
          autoResetEnabled
        }
      });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  };

  app.get('/v1/season/status', handleSeasonStatus);
  app.get('/season/status', handleSeasonStatus);

  app.get(
    '/v1/admin/audit-logs',
    { preHandler: requireAdminPreHandler },
    async (req: FastifyRequest) => {
      const limit = Math.min(200, Math.max(1, Number((req.query as { limit?: string })?.limit || 50) || 50));
      const res = await pool.query(
        `SELECT l.id::text, l.admin_user_id, u.email AS admin_email, l.action,
                l.target_type, l.target_id, l.diff_payload, l.ip_address, l.created_at
         FROM admin_audit_logs l
         LEFT JOIN users u ON u.id = l.admin_user_id
         ORDER BY l.created_at DESC, l.id DESC
         LIMIT $1`,
        [limit]
      );
      return { ok: true, logs: res.rows };
    }
  );

  // ==========================================================================
  // 8. Admin Sandbox Companion Auth Token (一鍵沙盒免密登入，零 403、零搶登)
  // ==========================================================================
  const handleSandboxAuthToken = async (req: FastifyRequest, reply: FastifyReply) => {
    const authUser = req.authUser!;
    const sandboxSessionId = `sbx_${crypto.randomUUID()}`;
    const access = await signAccessToken(
      {
        sub: authUser.userId,
        role: authUser.role,
        sid: sandboxSessionId,
        platform: authUser.platform,
        sm: 'sandbox',
        uid: authUser.firebaseUid || undefined
      },
      config.jwtSecret
    );

    let firebaseCustomToken: string | null = null;
    let firebaseAdminAvailable = false;
    if (authUser.firebaseUid && isFirebaseAdminConfigured()) {
      try {
        const { initFirebaseAdmin } = await import('../etl/firebaseSource.js');
        const fb = await initFirebaseAdmin();
        firebaseCustomToken = await fb.auth.createCustomToken(authUser.firebaseUid, {
          sandboxAdmin: true
        });
        firebaseAdminAvailable = true;
      } catch (err) {
        req.log.warn({ err }, 'Sandbox Firebase custom token signing skipped');
      }
    }

    return reply.send({
      ok: true,
      accessToken: access.token,
      expiresInSec: access.expiresInSec,
      sessionMode: 'sandbox',
      firebaseCustomToken,
      hasFirebaseCustomToken: Boolean(firebaseCustomToken),
      firebaseAdminAvailable,
      user: {
        id: authUser.userId,
        firebaseUid: authUser.firebaseUid,
        email: authUser.email,
        role: authUser.role
      }
    });
  };

  app.post('/v1/admin/sandbox-auth-token', { preHandler: requireAdminPreHandler }, handleSandboxAuthToken);
  app.post('/admin/sandbox-auth-token', { preHandler: requireAdminPreHandler }, handleSandboxAuthToken);
}
