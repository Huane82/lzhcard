import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { z } from 'zod';
import { sanitizeJsonValue } from '../etl/normalizers.js';
import type { createAuthenticateMiddleware } from '../middleware/authenticate.js';
import type { RealtimeHub } from '../realtime/wsHub.js';

export interface SocialRoutesDeps {
  pool: pg.Pool;
  hub: RealtimeHub;
  authMiddleware: ReturnType<typeof createAuthenticateMiddleware>;
}

const MAX_CLASSROOM_MEMBERS = 50;

function isUuidLike(s: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
}

async function resolveUserUuid(client: pg.Pool | pg.PoolClient, rawId: string): Promise<string | null> {
  const clean = String(rawId || '').trim();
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

async function resolveThreadRow(client: pg.Pool | pg.PoolClient, threadKey: string) {
  const clean = String(threadKey || '').trim();
  if (!clean) return null;
  const res = await client.query<{
    id: string;
    legacy_rtdb_id: string | null;
    thread_type: string;
    name: string;
    owner_user_id: string | null;
    teacher_mode: boolean;
    max_members: number;
    classroom_mute_all: boolean;
    classroom_progress_visibility: string;
    muted_uids: Record<string, unknown>;
    last_message_preview: string;
    last_message_at: Date | null;
    created_at: Date;
  }>(
    `SELECT id, legacy_rtdb_id, thread_type, name, owner_user_id, teacher_mode,
            max_members, classroom_mute_all, classroom_progress_visibility,
            muted_uids, last_message_preview, last_message_at, created_at
     FROM chat_threads
     WHERE (legacy_rtdb_id = $1 OR ($2::boolean AND id::text = $1))
     LIMIT 1`,
    [clean, isUuidLike(clean)]
  );
  return res.rows[0] || null;
}

async function ensurePublicRoomThread(client: pg.Pool | pg.PoolClient): Promise<string> {
  const res = await client.query<{ id: string }>(
    `INSERT INTO chat_threads (legacy_rtdb_id, thread_type, name, max_members)
     VALUES ('public_room', 'public', '學習大廳聊天室', 200)
     ON CONFLICT (legacy_rtdb_id) DO UPDATE SET name = chat_threads.name
     RETURNING id`
  );
  return res.rows[0].id;
}

export async function purgeExpiredCancelledAnnouncements(pool: pg.Pool): Promise<number> {
  const res = await pool.query(
    `DELETE FROM announcements
     WHERE status = 'cancelled'
       AND COALESCE(cancelled_at, created_at) <= now() - interval '30 days'`
  );
  return res.rowCount || 0;
}

export async function publishDueScheduledAnnouncements(
  pool: pg.Pool,
  hub: RealtimeHub
): Promise<number> {
  await purgeExpiredCancelledAnnouncements(pool).catch(() => {});
  const res = await pool.query<{
    id: string;
    author_name_snapshot: string;
    title: string;
    content: string;
    priority: string;
    published_at: Date;
    created_at: Date;
  }>(
    `UPDATE announcements
     SET status = 'published', published_at = now()
     WHERE status = 'scheduled' AND scheduled_at IS NOT NULL AND scheduled_at <= now()
     RETURNING id, author_name_snapshot, title, content, priority, published_at, created_at`
  );
  for (const a of res.rows) {
    await hub.broadcastAll('announcement:created', {
      id: a.id,
      authorName: a.author_name_snapshot,
      title: a.title,
      content: a.content,
      priority: a.priority,
      status: 'published',
      publishedAt: a.published_at ? new Date(a.published_at).getTime() : Date.now(),
      createdAt: new Date(a.created_at).getTime()
    });
  }
  return res.rows.length;
}

export async function registerSocialRoutes(app: FastifyInstance, deps: SocialRoutesDeps) {
  const { pool, hub, authMiddleware } = deps;
  const authOpts = { allowTransitionFirebase: true };

  // ==========================================================================
  // 1. Directory, Blocking & Announcements
  // ==========================================================================

  app.get(
    '/v1/social/directory',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest) => {
      const q = String((req.query as { q?: string })?.q || '').trim().toLowerCase();
      const userId = req.authUser!.userId;
      const limit = Math.min(50, Math.max(1, Number((req.query as { limit?: string })?.limit || 25) || 25));

      const res = await pool.query(
        `SELECT u.id, u.firebase_uid, up.nickname, up.avatar_url,
                up.cosmetic_frame, up.cosmetic_title,
                pr.level, pr.rank_tier, pr.rank_points
         FROM users u
         JOIN user_profiles up ON up.user_id = u.id
         LEFT JOIN user_progression pr ON pr.user_id = u.id
         WHERE u.deleted_at IS NULL
           AND u.is_banned = FALSE
           AND u.id <> $1
           AND NOT EXISTS (
             SELECT 1 FROM user_blocks b
             WHERE (b.blocker_user_id = $1 AND b.blocked_user_id = u.id)
                OR (b.blocker_user_id = u.id AND b.blocked_user_id = $1)
           )
           AND ($2::text = '' OR LOWER(up.nickname) LIKE $3 OR LOWER(COALESCE(u.firebase_uid, '')) LIKE $3)
         ORDER BY COALESCE(pr.rank_points, 0) DESC, up.nickname ASC
         LIMIT $4`,
        [userId, q, `%${q}%`, limit]
      );

      const onlineSet = await hub.getOnlineUserIds(res.rows.map((r) => r.id));
      return {
        ok: true,
        users: res.rows.map((r) => ({
          userId: r.id,
          uid: r.firebase_uid || r.id,
          nickname: r.nickname,
          avatar: r.avatar_url,
          frame: r.cosmetic_frame,
          title: r.cosmetic_title,
          level: r.level || 1,
          rankTier: r.rank_tier || '青銅 III',
          rankPoints: r.rank_points || 0,
          online: onlineSet.has(r.id)
        }))
      };
    }
  );

  app.post(
    '/v1/social/block',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const body = (req.body || {}) as { targetUid?: string; targetUserId?: string; unblock?: boolean };
      const targetId = await resolveUserUuid(pool, String(body.targetUserId || body.targetUid || ''));
      const userId = req.authUser!.userId;
      if (!targetId || targetId === userId) {
        return reply.code(400).send({ ok: false, error: '無效的封鎖對象' });
      }
      if (body.unblock) {
        await pool.query(
          'DELETE FROM user_blocks WHERE blocker_user_id = $1 AND blocked_user_id = $2',
          [userId, targetId]
        );
        return reply.send({ ok: true, blocked: false, targetUserId: targetId });
      }
      await pool.query(
        `INSERT INTO user_blocks (blocker_user_id, blocked_user_id)
         VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [userId, targetId]
      );
      return reply.send({ ok: true, blocked: true, targetUserId: targetId });
    }
  );

  app.get('/v1/announcements', async () => {
    const res = await pool.query(
      `SELECT id, legacy_rtdb_id, author_name_snapshot, title, content, priority, payload,
              status, scheduled_at, published_at, expires_at, created_at
       FROM announcements
       WHERE status = 'published'
         AND (expires_at IS NULL OR expires_at > now())
       ORDER BY COALESCE(published_at, created_at) DESC
       LIMIT 30`
    );
    return {
      ok: true,
      announcements: res.rows.map((a) => ({
        id: a.legacy_rtdb_id || a.id,
        authorName: a.author_name_snapshot,
        title: a.title,
        content: a.content,
        priority: a.priority,
        payload: a.payload,
        status: a.status || 'published',
        publishedAt: a.published_at ? new Date(a.published_at).getTime() : new Date(a.created_at).getTime(),
        expiresAt: a.expires_at ? new Date(a.expires_at).getTime() : 0,
        createdAt: new Date(a.created_at).getTime()
      }))
    };
  });

  app.get(
    '/v1/admin/announcements',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const userId = req.authUser!.userId;
      const roleRes = await pool.query<{ role: string }>(
        'SELECT role FROM users WHERE id = $1 AND deleted_at IS NULL',
        [userId]
      );
      if (roleRes.rows[0]?.role !== 'admin') {
        return reply.code(403).send({ ok: false, error: '僅限管理員查詢公告排程清單' });
      }
      await purgeExpiredCancelledAnnouncements(pool).catch(() => {});
      const res = await pool.query(
        `SELECT id, author_name_snapshot, title, content, priority, status,
                scheduled_at, published_at, expires_at, cancelled_at, created_at
         FROM announcements
         ORDER BY CASE WHEN status = 'scheduled' THEN 0 WHEN status = 'published' THEN 1 ELSE 2 END,
                  COALESCE(cancelled_at, scheduled_at, published_at, created_at) DESC
         LIMIT 100`
      );
      const nowMs = Date.now();
      const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
      return reply.send({
        ok: true,
        announcements: res.rows.map((a) => {
          const cancelledAt = a.cancelled_at ? new Date(a.cancelled_at).getTime() : (a.status === 'cancelled' ? new Date(a.created_at).getTime() : 0);
          const purgeAt = a.status === 'cancelled' && cancelledAt ? cancelledAt + THIRTY_DAYS_MS : 0;
          const daysUntilPurge = purgeAt ? Math.max(0, Math.ceil((purgeAt - nowMs) / (24 * 60 * 60 * 1000))) : 0;
          return {
            id: a.id,
            authorName: a.author_name_snapshot,
            title: a.title,
            content: a.content,
            priority: a.priority,
            status: a.status,
            scheduledAt: a.scheduled_at ? new Date(a.scheduled_at).getTime() : 0,
            publishedAt: a.published_at ? new Date(a.published_at).getTime() : 0,
            expiresAt: a.expires_at ? new Date(a.expires_at).getTime() : 0,
            cancelledAt,
            purgeAt,
            daysUntilPurge,
            createdAt: new Date(a.created_at).getTime()
          };
        })
      });
    }
  );

  app.post(
    '/v1/announcements',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const userId = req.authUser!.userId;
      const roleRes = await pool.query<{ role: string; nickname: string }>(
        `SELECT u.role, COALESCE(up.nickname, '官方管理員') AS nickname
         FROM users u LEFT JOIN user_profiles up ON up.user_id = u.id
         WHERE u.id = $1 AND u.deleted_at IS NULL`,
        [userId]
      );
      if (roleRes.rows[0]?.role !== 'admin') {
        return reply.code(403).send({ ok: false, error: '僅限管理員可發布全服公告' });
      }

      const body = (req.body || {}) as {
        title?: string;
        content?: string;
        priority?: string;
        scheduledAt?: string | number | null;
        expiresAt?: string | number | null;
      };
      const title = String(body.title || '').trim().slice(0, 140);
      const content = String(body.content || '').trim().slice(0, 3000);
      const priority = body.priority === 'high' ? 'high' : 'normal';
      if (!title && !content) {
        return reply.code(400).send({ ok: false, error: '請填寫公告標題或內容' });
      }

      let scheduledDate: Date | null = null;
      if (body.scheduledAt) {
        const d = new Date(body.scheduledAt);
        if (!Number.isNaN(d.getTime()) && d.getTime() > Date.now() + 5000) {
          scheduledDate = d;
        }
      }
      let expiresDate: Date | null = null;
      if (body.expiresAt) {
        const d = new Date(body.expiresAt);
        if (!Number.isNaN(d.getTime())) {
          expiresDate = d;
        }
      }

      const status = scheduledDate ? 'scheduled' : 'published';
      const authorName = roleRes.rows[0].nickname || '官方管理員';
      const ins = await pool.query<{ id: string; created_at: Date; published_at: Date | null }>(
        `INSERT INTO announcements (
           author_user_id, author_name_snapshot, title, content, priority, payload,
           status, scheduled_at, published_at, expires_at
         )
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, CASE WHEN $7 = 'published' THEN now() ELSE NULL END, $9)
         RETURNING id, created_at, published_at`,
        [
          userId,
          authorName,
          title,
          content,
          priority,
          JSON.stringify({ title, content, priority }),
          status,
          scheduledDate,
          expiresDate
        ]
      );

      const annPayload = {
        id: ins.rows[0].id,
        authorName,
        title,
        content,
        priority,
        status,
        scheduledAt: scheduledDate ? scheduledDate.getTime() : 0,
        publishedAt: ins.rows[0].published_at ? ins.rows[0].published_at.getTime() : 0,
        expiresAt: expiresDate ? expiresDate.getTime() : 0,
        createdAt: ins.rows[0].created_at.getTime()
      };
      if (status === 'published') {
        await hub.broadcastAll('announcement:created', annPayload);
      }
      return reply.code(201).send({ ok: true, announcement: annPayload });
    }
  );

  app.delete(
    '/v1/admin/announcements/:id',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const userId = req.authUser!.userId;
      const roleRes = await pool.query<{ role: string }>(
        'SELECT role FROM users WHERE id = $1 AND deleted_at IS NULL',
        [userId]
      );
      if (roleRes.rows[0]?.role !== 'admin') {
        return reply.code(403).send({ ok: false, error: '僅限管理員操作公告' });
      }
      const id = String((req.params as { id?: string }).id || '');
      const upd = await pool.query(
        `UPDATE announcements
         SET status = 'cancelled', cancelled_at = now()
         WHERE id = $1
         RETURNING id, cancelled_at`,
        [id]
      );
      if ((upd.rowCount || 0) === 0) {
        return reply.code(404).send({ ok: false, error: '找不到該則公告' });
      }
      const cancelledAt = upd.rows[0]?.cancelled_at ? new Date(upd.rows[0].cancelled_at).getTime() : Date.now();
      return reply.send({ ok: true, id, status: 'cancelled', cancelledAt });
    }
  );

  app.post(
    '/v1/admin/announcements/:id/restore',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const userId = req.authUser!.userId;
      const roleRes = await pool.query<{ role: string }>(
        'SELECT role FROM users WHERE id = $1 AND deleted_at IS NULL',
        [userId]
      );
      if (roleRes.rows[0]?.role !== 'admin') {
        return reply.code(403).send({ ok: false, error: '僅限管理員操作公告' });
      }
      const id = String((req.params as { id?: string }).id || '');
      const upd = await pool.query(
        `UPDATE announcements
         SET status = 'published',
             cancelled_at = NULL,
             published_at = COALESCE(published_at, now()),
             expires_at = CASE WHEN expires_at IS NOT NULL AND expires_at <= now() THEN NULL ELSE expires_at END
         WHERE id = $1
         RETURNING id, author_name_snapshot, title, content, priority, status, scheduled_at, published_at, expires_at, created_at`,
        [id]
      );
      if ((upd.rowCount || 0) === 0) {
        return reply.code(404).send({ ok: false, error: '找不到該則公告' });
      }
      const a = upd.rows[0];
      return reply.send({
        ok: true,
        silentRestore: true,
        announcement: {
          id: a.id,
          authorName: a.author_name_snapshot,
          title: a.title,
          content: a.content,
          priority: a.priority,
          status: a.status,
          scheduledAt: a.scheduled_at ? new Date(a.scheduled_at).getTime() : 0,
          publishedAt: a.published_at ? new Date(a.published_at).getTime() : 0,
          expiresAt: a.expires_at ? new Date(a.expires_at).getTime() : 0,
          createdAt: new Date(a.created_at).getTime()
        }
      });
    }
  );

  app.delete(
    '/v1/admin/announcements/:id/permanent',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const userId = req.authUser!.userId;
      const roleRes = await pool.query<{ role: string }>(
        'SELECT role FROM users WHERE id = $1 AND deleted_at IS NULL',
        [userId]
      );
      if (roleRes.rows[0]?.role !== 'admin') {
        return reply.code(403).send({ ok: false, error: '僅限管理員操作公告' });
      }
      const id = String((req.params as { id?: string }).id || '');
      const del = await pool.query(
        `DELETE FROM announcements WHERE id = $1 RETURNING id`,
        [id]
      );
      if ((del.rowCount || 0) === 0) {
        return reply.code(404).send({ ok: false, error: '找不到該則公告' });
      }
      return reply.send({ ok: true, id, deleted: true });
    }
  );

  // ==========================================================================
  // 2. Friends, Friend Requests & Removal Notifications
  // ==========================================================================

  app.get(
    '/v1/social/friends',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest) => {
      const userId = req.authUser!.userId;
      const [friendsRes, incomingRes, outgoingRes, removalRes] = await Promise.all([
        pool.query(
          `SELECT CASE WHEN f.user_low_id = $1 THEN f.user_high_id ELSE f.user_low_id END AS friend_id,
                  f.chat_thread_id, f.created_at,
                  u.firebase_uid, up.nickname, up.avatar_url,
                  up.cosmetic_frame, up.cosmetic_banner, up.cosmetic_title,
                  pr.level, pr.rank_tier, pr.rank_points
           FROM friendships f
           JOIN users u ON u.id = CASE WHEN f.user_low_id = $1 THEN f.user_high_id ELSE f.user_low_id END
           LEFT JOIN user_profiles up ON up.user_id = u.id
           LEFT JOIN user_progression pr ON pr.user_id = u.id
           WHERE (f.user_low_id = $1 OR f.user_high_id = $1)
             AND u.deleted_at IS NULL`,
          [userId]
        ),
        pool.query(
          `SELECT fr.id, fr.from_user_id, fr.created_at, u.firebase_uid, up.nickname, up.avatar_url, pr.rank_tier
           FROM friend_requests fr
           JOIN users u ON u.id = fr.from_user_id
           LEFT JOIN user_profiles up ON up.user_id = u.id
           LEFT JOIN user_progression pr ON pr.user_id = u.id
           WHERE fr.to_user_id = $1 AND fr.status = 'pending' AND u.deleted_at IS NULL
           ORDER BY fr.created_at DESC`,
          [userId]
        ),
        pool.query(
          `SELECT fr.id, fr.to_user_id, fr.created_at, u.firebase_uid, up.nickname, up.avatar_url
           FROM friend_requests fr
           JOIN users u ON u.id = fr.to_user_id
           LEFT JOIN user_profiles up ON up.user_id = u.id
           WHERE fr.from_user_id = $1 AND fr.status = 'pending' AND u.deleted_at IS NULL
           ORDER BY fr.created_at DESC`,
          [userId]
        ),
        pool.query(
          `SELECT id, removed_by_user_id, removed_by_name, created_at
           FROM friend_removal_events
           WHERE target_user_id = $1 AND acknowledged_at IS NULL
           ORDER BY created_at DESC`,
          [userId]
        )
      ]);

      const onlineSet = await hub.getOnlineUserIds(friendsRes.rows.map((r) => r.friend_id));
      return {
        ok: true,
        friends: friendsRes.rows.map((r) => ({
          userId: r.friend_id,
          uid: r.firebase_uid || r.friend_id,
          nickname: r.nickname || '好友',
          avatar: r.avatar_url || '',
          frame: r.cosmetic_frame || 'default',
          banner: r.cosmetic_banner || 'default',
          title: r.cosmetic_title || 'newcomer',
          level: r.level || 1,
          rankTier: r.rank_tier || '青銅 III',
          rankPoints: r.rank_points || 0,
          chatThreadId: r.chat_thread_id,
          online: onlineSet.has(r.friend_id),
          since: new Date(r.created_at).getTime()
        })),
        incomingRequests: incomingRes.rows.map((r) => ({
          requestId: r.id,
          fromUserId: r.from_user_id,
          fromUid: r.firebase_uid || r.from_user_id,
          nickname: r.nickname || '學習者',
          avatar: r.avatar_url || '',
          rankTier: r.rank_tier || '青銅 III',
          createdAt: new Date(r.created_at).getTime()
        })),
        outgoingRequests: outgoingRes.rows.map((r) => ({
          requestId: r.id,
          toUserId: r.to_user_id,
          toUid: r.firebase_uid || r.to_user_id,
          nickname: r.nickname || '學習者',
          avatar: r.avatar_url || '',
          createdAt: new Date(r.created_at).getTime()
        })),
        removalNotifications: removalRes.rows.map((r) => ({
          id: r.id,
          removedByUserId: r.removed_by_user_id,
          removedByName: r.removed_by_name,
          createdAt: new Date(r.created_at).getTime()
        }))
      };
    }
  );

  app.post(
    '/v1/social/friends/request',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const userId = req.authUser!.userId;
      const body = (req.body || {}) as { toUid?: string; toUserId?: string };
      const targetId = await resolveUserUuid(pool, String(body.toUserId || body.toUid || ''));
      if (!targetId || targetId === userId) {
        return reply.code(400).send({ ok: false, error: '無效的好友邀請對象' });
      }

      const blk = await pool.query(
        `SELECT 1 FROM user_blocks
         WHERE (blocker_user_id = $1 AND blocked_user_id = $2)
            OR (blocker_user_id = $2 AND blocked_user_id = $1)
         LIMIT 1`,
        [userId, targetId]
      );
      if ((blk.rowCount || 0) > 0) {
        return reply.code(403).send({ ok: false, error: '無法傳送好友邀請給已封鎖的使用者' });
      }

      const [low, high] = userId < targetId ? [userId, targetId] : [targetId, userId];
      const existingFriend = await pool.query(
        'SELECT 1 FROM friendships WHERE user_low_id = $1 AND user_high_id = $2 LIMIT 1',
        [low, high]
      );
      if ((existingFriend.rowCount || 0) > 0) {
        return reply.code(409).send({ ok: false, error: '你們已經是好友了' });
      }

      const existingReq = await pool.query<{ id: string }>(
        `SELECT id FROM friend_requests
         WHERE status = 'pending'
           AND ((from_user_id = $1 AND to_user_id = $2) OR (from_user_id = $2 AND to_user_id = $1))
         LIMIT 1`,
        [userId, targetId]
      );
      if (existingReq.rows[0]) {
        return reply.send({ ok: true, alreadyPending: true, requestId: existingReq.rows[0].id });
      }

      const ins = await pool.query<{ id: string; created_at: Date }>(
        `INSERT INTO friend_requests (from_user_id, to_user_id, status)
         VALUES ($1, $2, 'pending')
         RETURNING id, created_at`,
        [userId, targetId]
      );

      const senderProf = await pool.query<{ nickname: string; avatar_url: string }>(
        'SELECT nickname, avatar_url FROM user_profiles WHERE user_id = $1',
        [userId]
      );
      await hub.publish({
        event: 'friend:request',
        targetUserIds: [targetId],
        payload: {
          requestId: ins.rows[0].id,
          fromUserId: userId,
          nickname: senderProf.rows[0]?.nickname || '學習者',
          avatar: senderProf.rows[0]?.avatar_url || '',
          createdAt: ins.rows[0].created_at.getTime()
        }
      });

      return reply.code(201).send({ ok: true, requestId: ins.rows[0].id });
    }
  );

  app.post(
    '/v1/social/friends/respond',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const userId = req.authUser!.userId;
      const body = (req.body || {}) as { requestId?: string; decision?: string };
      const requestId = String(body.requestId || '').trim();
      const decision = String(body.decision || '').trim().toLowerCase();
      if (!requestId || !['accept', 'reject', 'cancel'].includes(decision)) {
        return reply.code(400).send({ ok: false, error: '無效的邀請回覆參數' });
      }

      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const reqRes = await client.query<{
          id: string;
          from_user_id: string;
          to_user_id: string;
          status: string;
        }>(
          `SELECT id, from_user_id, to_user_id, status
           FROM friend_requests
           WHERE (legacy_rtdb_id = $1 OR ($2::boolean AND id::text = $1))
           FOR UPDATE`,
          [requestId, isUuidLike(requestId)]
        );
        const fr = reqRes.rows[0];
        if (!fr || fr.status !== 'pending') {
          await client.query('ROLLBACK');
          return reply.code(404).send({ ok: false, error: '找不到待處理的好友邀請' });
        }

        if (decision === 'cancel' && fr.from_user_id !== userId) {
          await client.query('ROLLBACK');
          return reply.code(403).send({ ok: false, error: '僅限邀請發起人可取消邀請' });
        }
        if ((decision === 'accept' || decision === 'reject') && fr.to_user_id !== userId) {
          await client.query('ROLLBACK');
          return reply.code(403).send({ ok: false, error: '無權限回覆此好友邀請' });
        }

        const nextStatus =
          decision === 'accept' ? 'accepted' : decision === 'reject' ? 'rejected' : 'cancelled';
        await client.query(`UPDATE friend_requests SET status = $2, updated_at = now() WHERE id = $1`, [
          fr.id,
          nextStatus
        ]);

        let threadId: string | null = null;
        if (decision === 'accept') {
          const [low, high] =
            fr.from_user_id < fr.to_user_id
              ? [fr.from_user_id, fr.to_user_id]
              : [fr.to_user_id, fr.from_user_id];

          const existingFriend = await client.query<{ chat_thread_id: string | null }>(
            'SELECT chat_thread_id FROM friendships WHERE user_low_id = $1 AND user_high_id = $2 FOR UPDATE',
            [low, high]
          );
          threadId = existingFriend.rows[0]?.chat_thread_id || null;

          if (!threadId) {
            const legacyDirectKey = `dm_${low}_${high}`;
            const tRes = await client.query<{ id: string }>(
              `INSERT INTO chat_threads (legacy_rtdb_id, thread_type, name, max_members)
               VALUES ($1, 'direct', '', 2)
               ON CONFLICT (legacy_rtdb_id) DO UPDATE SET updated_at = now()
               RETURNING id`,
              [legacyDirectKey]
            );
            threadId = tRes.rows[0].id;
            await client.query(
              `INSERT INTO chat_members (thread_id, user_id, role)
               VALUES ($1, $2, 'member'), ($1, $3, 'member')
               ON CONFLICT DO NOTHING`,
              [threadId, low, high]
            );
          }

          await client.query(
            `INSERT INTO friendships (user_low_id, user_high_id, chat_thread_id)
             VALUES ($1, $2, $3)
             ON CONFLICT (user_low_id, user_high_id) DO UPDATE SET
               chat_thread_id = COALESCE(friendships.chat_thread_id, EXCLUDED.chat_thread_id)`,
            [low, high, threadId]
          );
        }

        await client.query('COMMIT');
        if (decision === 'accept') {
          await hub.publish({
            event: 'friend:accepted',
            targetUserIds: [fr.from_user_id, fr.to_user_id],
            payload: { requestId: fr.id, chatThreadId: threadId }
          });
        }
        return reply.send({ ok: true, status: nextStatus, chatThreadId: threadId });
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    }
  );

  app.delete(
    '/v1/social/friends/:friendKey',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const userId = req.authUser!.userId;
      const friendKey = String((req.params as { friendKey?: string }).friendKey || '').trim();
      const friendId = await resolveUserUuid(pool, friendKey);
      if (!friendId || friendId === userId) {
        return reply.code(400).send({ ok: false, error: '無效的好友編號' });
      }

      const [low, high] = userId < friendId ? [userId, friendId] : [friendId, userId];
      const del = await pool.query(
        'DELETE FROM friendships WHERE user_low_id = $1 AND user_high_id = $2 RETURNING 1',
        [low, high]
      );
      if ((del.rowCount || 0) === 0) {
        return reply.code(404).send({ ok: false, error: '雙方並非好友關係' });
      }

      const prof = await pool.query<{ nickname: string }>(
        'SELECT nickname FROM user_profiles WHERE user_id = $1',
        [userId]
      );
      const removerName = prof.rows[0]?.nickname || '使用者';
      await pool.query(
        `INSERT INTO friend_removal_events (target_user_id, removed_by_user_id, removed_by_name)
         VALUES ($1, $2, $3)`,
        [friendId, userId, removerName]
      );

      await hub.publish({
        event: 'friend:removed',
        targetUserIds: [friendId],
        payload: { removedByUserId: userId, removedByName: removerName }
      });

      return reply.send({ ok: true });
    }
  );

  app.post(
    '/v1/social/friends/removals/ack',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest) => {
      const userId = req.authUser!.userId;
      await pool.query(
        `UPDATE friend_removal_events SET acknowledged_at = now()
         WHERE target_user_id = $1 AND acknowledged_at IS NULL`,
        [userId]
      );
      return { ok: true };
    }
  );

  // ==========================================================================
  // 3. Chats & Group Invites (with Strict <= 50 Member Classroom Ceiling)
  // ==========================================================================

  app.get(
    '/v1/chats',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest) => {
      const userId = req.authUser!.userId;
      const publicId = await ensurePublicRoomThread(pool);
      await pool.query(
        `INSERT INTO chat_members (thread_id, user_id, role) VALUES ($1, $2, 'member') ON CONFLICT DO NOTHING`,
        [publicId, userId]
      );

      const threadsRes = await pool.query(
        `SELECT t.id, t.legacy_rtdb_id, t.thread_type, t.name, t.owner_user_id,
                t.teacher_mode, t.max_members, t.classroom_mute_all,
                t.classroom_progress_visibility, t.muted_uids,
                t.last_message_preview, t.last_message_at, t.created_at,
                cm.role AS my_role, cm.is_muted AS my_muted, cm.last_read_at,
                (SELECT COUNT(*)::int FROM chat_members cm2 WHERE cm2.thread_id = t.id) AS member_count
         FROM chat_threads t
         JOIN chat_members cm ON cm.thread_id = t.id AND cm.user_id = $1 AND cm.is_deleted_local = FALSE
         ORDER BY COALESCE(t.last_message_at, t.created_at) DESC`,
        [userId]
      );

      const invitesRes = await pool.query(
        `SELECT gi.id, gi.thread_id, ct.name AS group_name, ct.teacher_mode,
                gi.from_user_id, COALESCE(up.nickname, '邀請人') AS from_name, gi.created_at
         FROM group_invites gi
         JOIN chat_threads ct ON ct.id = gi.thread_id
         LEFT JOIN user_profiles up ON up.user_id = gi.from_user_id
         WHERE gi.to_user_id = $1 AND gi.status = 'pending'
         ORDER BY gi.created_at DESC`,
        [userId]
      );

      return {
        ok: true,
        threads: threadsRes.rows.map((t) => ({
          id: t.legacy_rtdb_id || t.id,
          uuid: t.id,
          type: t.thread_type,
          name: t.name,
          ownerUserId: t.owner_user_id,
          teacherMode: Boolean(t.teacher_mode),
          maxMembers: t.max_members,
          memberCount: t.member_count,
          myRole: t.my_role,
          myMuted: Boolean(t.my_muted),
          classroomSettings: {
            muteAll: Boolean(t.classroom_mute_all),
            progressVisibility: t.classroom_progress_visibility || 'teacher_only',
            mutedUids: t.muted_uids || {}
          },
          lastMessagePreview: t.last_message_preview,
          lastMessageAt: t.last_message_at ? new Date(t.last_message_at).getTime() : 0,
          lastReadAt: t.last_read_at ? new Date(t.last_read_at).getTime() : 0
        })),
        pendingGroupInvites: invitesRes.rows.map((i) => ({
          inviteId: i.id,
          threadId: i.thread_id,
          groupName: i.group_name,
          teacherMode: Boolean(i.teacher_mode),
          fromUserId: i.from_user_id,
          fromName: i.from_name,
          createdAt: new Date(i.created_at).getTime()
        }))
      };
    }
  );

  const createGroupSchema = z.object({
    name: z.string().trim().min(1).max(80),
    teacherMode: z.boolean().optional(),
    maxMembers: z.number().int().min(2).max(MAX_CLASSROOM_MEMBERS).optional(),
    memberIds: z.array(z.string()).max(MAX_CLASSROOM_MEMBERS).optional()
  });

  app.post(
    '/v1/chats/groups',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const parsed = createGroupSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.code(400).send({ ok: false, error: '群組設定格式無效（最多 50 人）' });
      }
      const userId = req.authUser!.userId;
      const d = parsed.data;
      const maxMembers = Math.min(MAX_CLASSROOM_MEMBERS, Math.max(2, d.maxMembers || MAX_CLASSROOM_MEMBERS));

      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const tRes = await client.query<{ id: string }>(
          `INSERT INTO chat_threads (thread_type, name, owner_user_id, teacher_mode, max_members)
           VALUES ('group', $1, $2, $3, $4)
           RETURNING id`,
          [d.name, userId, Boolean(d.teacherMode), maxMembers]
        );
        const threadId = tRes.rows[0].id;
        await client.query(
          `INSERT INTO chat_members (thread_id, user_id, role) VALUES ($1, $2, 'owner')`,
          [threadId, userId]
        );

        let added = 1;
        if (Array.isArray(d.memberIds)) {
          for (const rawMem of d.memberIds) {
            if (added >= maxMembers) break;
            const memId = await resolveUserUuid(client, rawMem);
            if (!memId || memId === userId) continue;
            const ins = await client.query(
              `INSERT INTO chat_members (thread_id, user_id, role)
               VALUES ($1, $2, 'member') ON CONFLICT DO NOTHING`,
              [threadId, memId]
            );
            if ((ins.rowCount || 0) > 0) added += 1;
          }
        }
        await client.query('COMMIT');
        return reply.code(201).send({
          ok: true,
          threadId,
          name: d.name,
          teacherMode: Boolean(d.teacherMode),
          maxMembers,
          memberCount: added
        });
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    }
  );

  app.post(
    '/v1/chats/:threadKey/invite',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const userId = req.authUser!.userId;
      const threadKey = String((req.params as { threadKey?: string }).threadKey || '').trim();
      const body = (req.body || {}) as { targetUid?: string; targetUserId?: string };
      const targetId = await resolveUserUuid(pool, String(body.targetUserId || body.targetUid || ''));
      if (!targetId || targetId === userId) {
        return reply.code(400).send({ ok: false, error: '無效的群組邀請對象' });
      }

      const thread = await resolveThreadRow(pool, threadKey);
      if (!thread || thread.thread_type !== 'group') {
        return reply.code(404).send({ ok: false, error: '找不到該群組或班級聊天室' });
      }

      const memCheck = await pool.query<{ cnt: string; is_sender_member: boolean; is_target_member: boolean }>(
        `SELECT COUNT(*)::text AS cnt,
                BOOL_OR(user_id = $2) AS is_sender_member,
                BOOL_OR(user_id = $3) AS is_target_member
         FROM chat_members WHERE thread_id = $1`,
        [thread.id, userId, targetId]
      );
      const row = memCheck.rows[0];
      if (!row?.is_sender_member && req.authUser!.role !== 'admin') {
        return reply.code(403).send({ ok: false, error: '僅限群組成員可發送邀請' });
      }
      if (row?.is_target_member) {
        return reply.code(409).send({ ok: false, error: '對方已在此群組內' });
      }
      const cap = Math.min(MAX_CLASSROOM_MEMBERS, thread.max_members || MAX_CLASSROOM_MEMBERS);
      if (Number(row?.cnt || 0) >= cap) {
        return reply.code(409).send({
          ok: false,
          code: 'CLASSROOM_FULL',
          error: `群組人數已達 ${cap} 人上限，無法再邀請新成員`
        });
      }

      const blk = await pool.query(
        `SELECT 1 FROM user_blocks
         WHERE (blocker_user_id = $1 AND blocked_user_id = $2)
            OR (blocker_user_id = $2 AND blocked_user_id = $1)
         LIMIT 1`,
        [userId, targetId]
      );
      if ((blk.rowCount || 0) > 0) {
        return reply.code(403).send({ ok: false, error: '無法邀請已封鎖的使用者' });
      }

      const dupInv = await pool.query<{ id: string }>(
        `SELECT id FROM group_invites
         WHERE thread_id = $1 AND to_user_id = $2 AND status = 'pending'
         LIMIT 1`,
        [thread.id, targetId]
      );
      if (dupInv.rows[0]) {
        return reply.send({ ok: true, alreadyPending: true, inviteId: dupInv.rows[0].id });
      }

      const ins = await pool.query<{ id: string }>(
        `INSERT INTO group_invites (thread_id, from_user_id, to_user_id, status)
         VALUES ($1, $2, $3, 'pending')
         RETURNING id`,
        [thread.id, userId, targetId]
      );

      await hub.publish({
        event: 'chat:group_invite',
        targetUserIds: [targetId],
        payload: {
          inviteId: ins.rows[0].id,
          threadId: thread.legacy_rtdb_id || thread.id,
          groupName: thread.name,
          teacherMode: Boolean(thread.teacher_mode),
          fromUserId: userId
        }
      });

      return reply.code(201).send({ ok: true, inviteId: ins.rows[0].id });
    }
  );

  app.post(
    '/v1/chats/invites/:inviteId/respond',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const userId = req.authUser!.userId;
      const inviteId = String((req.params as { inviteId?: string }).inviteId || '').trim();
      const decision = String((req.body as { decision?: string })?.decision || '').trim().toLowerCase();
      if (!inviteId || (decision !== 'accept' && decision !== 'reject')) {
        return reply.code(400).send({ ok: false, error: '無效的群組邀請回覆' });
      }

      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const invRes = await client.query<{
          id: string;
          thread_id: string;
          to_user_id: string;
          status: string;
        }>(
          `SELECT id, thread_id, to_user_id, status
           FROM group_invites
           WHERE (legacy_rtdb_id = $1 OR ($2::boolean AND id::text = $1))
           FOR UPDATE`,
          [inviteId, isUuidLike(inviteId)]
        );
        const inv = invRes.rows[0];
        if (!inv || inv.status !== 'pending' || inv.to_user_id !== userId) {
          await client.query('ROLLBACK');
          return reply.code(404).send({ ok: false, error: '找不到待處理的群組邀請' });
        }

        if (decision === 'reject') {
          await client.query(`UPDATE group_invites SET status = 'rejected', updated_at = now() WHERE id = $1`, [
            inv.id
          ]);
          await client.query('COMMIT');
          return reply.send({ ok: true, status: 'rejected' });
        }

        const thRes = await client.query<{ max_members: number; legacy_rtdb_id: string | null }>(
          'SELECT max_members, legacy_rtdb_id FROM chat_threads WHERE id = $1 FOR UPDATE',
          [inv.thread_id]
        );
        const cap = Math.min(MAX_CLASSROOM_MEMBERS, thRes.rows[0]?.max_members || MAX_CLASSROOM_MEMBERS);
        const cntRes = await client.query<{ cnt: string; already_in: boolean }>(
          `SELECT COUNT(*)::text AS cnt, BOOL_OR(user_id = $2) AS already_in
           FROM chat_members WHERE thread_id = $1`,
          [inv.thread_id, userId]
        );
        const countNow = Number(cntRes.rows[0]?.cnt || 0);
        if (!cntRes.rows[0]?.already_in && countNow >= cap) {
          await client.query(`UPDATE group_invites SET status = 'expired', updated_at = now() WHERE id = $1`, [
            inv.id
          ]);
          await client.query('COMMIT');
          return reply.code(409).send({
            ok: false,
            code: 'CLASSROOM_FULL',
            error: `此班級或群組已滿 ${cap} 人上限，無法加入`
          });
        }

        await client.query(
          `INSERT INTO chat_members (thread_id, user_id, role)
           VALUES ($1, $2, 'member') ON CONFLICT DO NOTHING`,
          [inv.thread_id, userId]
        );
        await client.query(`UPDATE group_invites SET status = 'accepted', updated_at = now() WHERE id = $1`, [
          inv.id
        ]);
        await client.query('COMMIT');

        const legacyId = thRes.rows[0]?.legacy_rtdb_id;
        const roomTargets = new Set<string>([`chat:${inv.thread_id}`]);
        if (legacyId) roomTargets.add(`chat:${legacyId}`);
        for (const rKey of roomTargets) {
          await hub.publish({
            event: 'chat:member_joined',
            room: rKey,
            payload: { threadId: legacyId || inv.thread_id, threadUuid: inv.thread_id, userId }
          });
        }
        return reply.send({ ok: true, status: 'accepted', threadId: legacyId || inv.thread_id, threadUuid: inv.thread_id });
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    }
  );

  app.get(
    '/v1/chats/:threadKey/messages',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const userId = req.authUser!.userId;
      const threadKey = String((req.params as { threadKey?: string }).threadKey || '').trim();
      const query = (req.query || {}) as { limit?: string; beforeId?: string };
      const limit = Math.min(100, Math.max(1, Number(query.limit || 50) || 50));
      const beforeId = Number(query.beforeId || 0) || 0;

      if (threadKey === 'public_room') {
        await ensurePublicRoomThread(pool);
      }
      const thread = await resolveThreadRow(pool, threadKey);
      if (!thread) {
        return reply.code(404).send({ ok: false, error: '找不到聊天室' });
      }

      if (thread.thread_type !== 'public') {
        const memRes = await pool.query(
          'SELECT 1 FROM chat_members WHERE thread_id = $1 AND user_id = $2 LIMIT 1',
          [thread.id, userId]
        );
        if ((memRes.rowCount || 0) === 0 && req.authUser!.role !== 'admin') {
          return reply.code(403).send({ ok: false, error: '您不在此聊天室名單內' });
        }
      }

      const params: unknown[] = [thread.id, limit];
      let beforeClause = '';
      if (beforeId > 0) {
        params.push(beforeId);
        beforeClause = `AND m.id < $3`;
      }

      const msgs = await pool.query(
        `SELECT m.id::text AS id, m.legacy_rtdb_id, m.sender_user_id, m.sender_name_snapshot,
                m.sender_avatar_snapshot, m.sender_frame_snapshot, m.msg_type, m.content,
                m.payload, m.created_at
         FROM chat_messages m
         WHERE m.thread_id = $1
           AND m.deleted_at IS NULL
           ${beforeClause}
         ORDER BY m.id DESC
         LIMIT $2`,
        params
      );

      return reply.send({
        ok: true,
        threadId: thread.legacy_rtdb_id || thread.id,
        messages: msgs.rows.reverse().map((m) => ({
          id: m.legacy_rtdb_id || m.id,
          numericId: m.id,
          senderUserId: m.sender_user_id,
          senderName: m.sender_name_snapshot,
          avatar: m.sender_avatar_snapshot,
          frame: m.sender_frame_snapshot,
          type: m.msg_type,
          text: m.content,
          payload: m.payload,
          createdAt: new Date(m.created_at).getTime()
        }))
      });
    }
  );

  app.post(
    '/v1/chats/:threadKey/messages',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const userId = req.authUser!.userId;
      const threadKey = String((req.params as { threadKey?: string }).threadKey || '').trim();
      const body = (req.body || {}) as { text?: string; content?: string; type?: string; payload?: Record<string, unknown> };
      const content = String(body.text ?? body.content ?? '').trim().slice(0, 2000);
      const msgType = String(body.type || 'text').trim().slice(0, 32) || 'text';
      if (!content) {
        return reply.code(400).send({ ok: false, error: '訊息內容不可為空' });
      }

      if (threadKey === 'public_room') {
        await ensurePublicRoomThread(pool);
      }
      const thread = await resolveThreadRow(pool, threadKey);
      if (!thread) {
        return reply.code(404).send({ ok: false, error: '找不到聊天室' });
      }

      const memRes = await pool.query<{ role: string; is_muted: boolean }>(
        'SELECT role, is_muted FROM chat_members WHERE thread_id = $1 AND user_id = $2 LIMIT 1',
        [thread.id, userId]
      );
      const myMem = memRes.rows[0];
      if (thread.thread_type === 'public' && !myMem) {
        await pool.query(
          `INSERT INTO chat_members (thread_id, user_id, role) VALUES ($1, $2, 'member') ON CONFLICT DO NOTHING`,
          [thread.id, userId]
        );
      } else if (!myMem && thread.thread_type !== 'public') {
        return reply.code(403).send({ ok: false, error: '您不在此聊天室名單內' });
      }

      // Block check on direct messages
      if (thread.thread_type === 'direct') {
        const blk = await pool.query(
          `SELECT 1 FROM chat_members cm
           JOIN user_blocks b ON (
             (b.blocker_user_id = $2 AND b.blocked_user_id = cm.user_id)
             OR (b.blocker_user_id = cm.user_id AND b.blocked_user_id = $2)
           )
           WHERE cm.thread_id = $1 AND cm.user_id <> $2
           LIMIT 1`,
          [thread.id, userId]
        );
        if ((blk.rowCount || 0) > 0) {
          return reply.code(403).send({ ok: false, error: '對方或您已設定封鎖，無法傳送私訊' });
        }
      }

      const isPrivilegeSender =
        req.authUser!.role === 'admin' ||
        thread.owner_user_id === userId ||
        myMem?.role === 'owner' ||
        myMem?.role === 'teacher';

      if (thread.teacher_mode && !isPrivilegeSender) {
        const fbUid = req.authUser!.firebaseUid || '';
        const mutedMap = thread.muted_uids || {};
        const isMutedByMap = Boolean(mutedMap[userId] || (fbUid && mutedMap[fbUid]));
        if (thread.classroom_mute_all || myMem?.is_muted || isMutedByMap) {
          return reply.code(403).send({ ok: false, error: '班級目前全體或個人禁言中，無法發言' });
        }
      }

      const profRes = await pool.query<{ nickname: string; avatar_url: string; cosmetic_frame: string }>(
        'SELECT nickname, avatar_url, cosmetic_frame FROM user_profiles WHERE user_id = $1 LIMIT 1',
        [userId]
      );
      const senderName = profRes.rows[0]?.nickname || '學習者';
      const senderAvatar = profRes.rows[0]?.avatar_url || '';
      const senderFrame = profRes.rows[0]?.cosmetic_frame || 'default';

      const ins = await pool.query<{ id: string; created_at: Date }>(
        `INSERT INTO chat_messages (
           thread_id, sender_user_id, sender_name_snapshot, sender_avatar_snapshot,
           sender_frame_snapshot, msg_type, content, payload
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
         RETURNING id::text AS id, created_at`,
        [
          thread.id,
          userId,
          senderName,
          senderAvatar,
          senderFrame,
          msgType,
          content,
          JSON.stringify(sanitizeJsonValue(body.payload || {}) || {})
        ]
      );

      await pool.query(
        `UPDATE chat_threads SET last_message_preview = $2, last_message_at = now(), updated_at = now()
         WHERE id = $1`,
        [thread.id, content.slice(0, 120)]
      );

      const messagePayload = {
        id: ins.rows[0].id,
        numericId: ins.rows[0].id,
        threadId: thread.legacy_rtdb_id || thread.id,
        threadUuid: thread.id,
        senderUserId: userId,
        senderName,
        avatar: senderAvatar,
        frame: senderFrame,
        type: msgType,
        text: content,
        payload: body.payload || {},
        createdAt: ins.rows[0].created_at.getTime()
      };

      const membersRes = await pool.query<{ user_id: string }>(
        'SELECT user_id FROM chat_members WHERE thread_id = $1',
        [thread.id]
      );
      const roomKeys = new Set<string>([`chat:${thread.id}`]);
      if (thread.legacy_rtdb_id) roomKeys.add(`chat:${thread.legacy_rtdb_id}`);

      const targetUserIds = thread.thread_type === 'public' ? undefined : membersRes.rows.map((m) => m.user_id);
      for (const rKey of roomKeys) {
        await hub.publish({
          event: 'chat:message',
          room: rKey,
          targetUserIds,
          payload: messagePayload
        });
      }

      return reply.code(201).send({ ok: true, message: messagePayload });
    }
  );

  app.post(
    '/v1/chats/:threadKey/read',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const userId = req.authUser!.userId;
      const threadKey = String((req.params as { threadKey?: string }).threadKey || '').trim();
      const thread = await resolveThreadRow(pool, threadKey);
      if (!thread) return reply.code(404).send({ ok: false, error: '找不到聊天室' });
      await pool.query(
        'UPDATE chat_members SET last_read_at = now() WHERE thread_id = $1 AND user_id = $2',
        [thread.id, userId]
      );
      return reply.send({ ok: true });
    }
  );

  // ==========================================================================
  // 4. 50-Member Classroom Tasks, Live Quizzes, Student Snapshots & Controls
  // ==========================================================================

  async function requireTeacherOrOwner(threadId: string, ownerUserId: string | null, userId: string, isAdmin: boolean) {
    if (isAdmin || ownerUserId === userId) return true;
    const res = await pool.query<{ role: string }>(
      'SELECT role FROM chat_members WHERE thread_id = $1 AND user_id = $2 LIMIT 1',
      [threadId, userId]
    );
    return res.rows[0]?.role === 'owner' || res.rows[0]?.role === 'teacher';
  }

  app.put(
    '/v1/classroom/:threadKey/settings',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const userId = req.authUser!.userId;
      const threadKey = String((req.params as { threadKey?: string }).threadKey || '').trim();
      const thread = await resolveThreadRow(pool, threadKey);
      if (!thread) return reply.code(404).send({ ok: false, error: '找不到班級群組' });

      const ok = await requireTeacherOrOwner(thread.id, thread.owner_user_id, userId, req.authUser!.role === 'admin');
      if (!ok) return reply.code(403).send({ ok: false, error: '僅限班級老師可調整班級管理設定' });

      const body = (req.body || {}) as {
        muteAll?: boolean;
        progressVisibility?: string;
        mutedUids?: Record<string, boolean>;
        teacherMode?: boolean;
      };
      const nextMuteAll = body.muteAll !== undefined ? Boolean(body.muteAll) : thread.classroom_mute_all;
      const nextVis =
        body.progressVisibility === 'all' || body.progressVisibility === 'teacher_only'
          ? body.progressVisibility
          : thread.classroom_progress_visibility;
      const nextMuted = body.mutedUids && typeof body.mutedUids === 'object' ? body.mutedUids : thread.muted_uids;
      const nextTeacherMode = body.teacherMode !== undefined ? Boolean(body.teacherMode) : thread.teacher_mode;

      await pool.query(
        `UPDATE chat_threads
         SET classroom_mute_all = $2,
             classroom_progress_visibility = $3,
             muted_uids = $4::jsonb,
             teacher_mode = $5,
             max_members = LEAST(max_members, 50),
             updated_at = now()
         WHERE id = $1`,
        [thread.id, nextMuteAll, nextVis, JSON.stringify(sanitizeJsonValue(nextMuted) || {}), nextTeacherMode]
      );

      await hub.publish({
        event: 'classroom:settings',
        room: `chat:${thread.legacy_rtdb_id || thread.id}`,
        payload: {
          threadId: thread.legacy_rtdb_id || thread.id,
          muteAll: nextMuteAll,
          progressVisibility: nextVis,
          mutedUids: nextMuted,
          teacherMode: nextTeacherMode
        }
      });

      return reply.send({ ok: true });
    }
  );

  app.get(
    '/v1/classroom/:threadKey/tasks',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const userId = req.authUser!.userId;
      const threadKey = String((req.params as { threadKey?: string }).threadKey || '').trim();
      const thread = await resolveThreadRow(pool, threadKey);
      if (!thread) return reply.code(404).send({ ok: false, error: '找不到班級群組' });

      const isMem = await pool.query('SELECT 1 FROM chat_members WHERE thread_id = $1 AND user_id = $2', [
        thread.id,
        userId
      ]);
      if ((isMem.rowCount || 0) === 0 && req.authUser!.role !== 'admin') {
        return reply.code(403).send({ ok: false, error: '您不在此班級名單內' });
      }

      const res = await pool.query(
        `SELECT id, legacy_task_id, payload, created_at
         FROM classroom_daily_tasks
         WHERE thread_id = $1 ORDER BY created_at DESC LIMIT 30`,
        [thread.id]
      );
      return reply.send({
        ok: true,
        tasks: res.rows.map((r) => ({
          id: r.legacy_task_id || r.id,
          payload: r.payload,
          createdAt: new Date(r.created_at).getTime()
        }))
      });
    }
  );

  app.post(
    '/v1/classroom/:threadKey/tasks',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const userId = req.authUser!.userId;
      const threadKey = String((req.params as { threadKey?: string }).threadKey || '').trim();
      const thread = await resolveThreadRow(pool, threadKey);
      if (!thread) return reply.code(404).send({ ok: false, error: '找不到班級群組' });

      const ok = await requireTeacherOrOwner(thread.id, thread.owner_user_id, userId, req.authUser!.role === 'admin');
      if (!ok) return reply.code(403).send({ ok: false, error: '僅限班級老師可指派每日任務' });

      const body = (req.body || {}) as Record<string, unknown>;
      const taskKey = `task_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      await pool.query(
        `INSERT INTO classroom_daily_tasks (thread_id, legacy_task_id, created_by_user_id, payload)
         VALUES ($1, $2, $3, $4::jsonb)`,
        [thread.id, taskKey, userId, JSON.stringify(sanitizeJsonValue(body) || {})]
      );

      await hub.publish({
        event: 'classroom:task',
        room: `chat:${thread.legacy_rtdb_id || thread.id}`,
        payload: { threadId: thread.legacy_rtdb_id || thread.id, taskId: taskKey, payload: body }
      });
      return reply.code(201).send({ ok: true, taskId: taskKey });
    }
  );

  app.post(
    '/v1/classroom/:threadKey/challenges',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const userId = req.authUser!.userId;
      const threadKey = String((req.params as { threadKey?: string }).threadKey || '').trim();
      const thread = await resolveThreadRow(pool, threadKey);
      if (!thread) return reply.code(404).send({ ok: false, error: '找不到班級群組' });

      const ok = await requireTeacherOrOwner(thread.id, thread.owner_user_id, userId, req.authUser!.role === 'admin');
      if (!ok) return reply.code(403).send({ ok: false, error: '僅限班級老師可發起隨堂即時挑戰' });

      const body = (req.body || {}) as Record<string, unknown>;
      const chKey = `ch_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const ins = await pool.query<{ id: string }>(
        `INSERT INTO classroom_challenges (
           thread_id, legacy_challenge_id, created_by_user_id, status, current_question_index, payload
         ) VALUES ($1, $2, $3, 'active', 0, $4::jsonb)
         RETURNING id`,
        [thread.id, chKey, userId, JSON.stringify(sanitizeJsonValue(body) || {})]
      );

      await hub.publish({
        event: 'classroom:challenge',
        room: `chat:${thread.legacy_rtdb_id || thread.id}`,
        payload: {
          threadId: thread.legacy_rtdb_id || thread.id,
          challengeId: chKey,
          uuid: ins.rows[0].id,
          status: 'active',
          currentQuestionIndex: 0,
          payload: body
        }
      });

      return reply.code(201).send({ ok: true, challengeId: chKey, uuid: ins.rows[0].id });
    }
  );

  app.post(
    '/v1/classroom/:threadKey/challenges/:challengeKey/respond',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const userId = req.authUser!.userId;
      const params = req.params as { threadKey?: string; challengeKey?: string };
      const thread = await resolveThreadRow(pool, String(params.threadKey || ''));
      if (!thread) return reply.code(404).send({ ok: false, error: '找不到班級群組' });

      const isMem = await pool.query('SELECT 1 FROM chat_members WHERE thread_id = $1 AND user_id = $2', [
        thread.id,
        userId
      ]);
      if ((isMem.rowCount || 0) === 0) {
        return reply.code(403).send({ ok: false, error: '您不在此班級名單內' });
      }

      const chKey = String(params.challengeKey || '').trim();
      const chRes = await pool.query<{ id: string }>(
        `SELECT id FROM classroom_challenges
         WHERE thread_id = $1 AND (legacy_challenge_id = $2 OR ($3::boolean AND id::text = $2))
         LIMIT 1`,
        [thread.id, chKey, isUuidLike(chKey)]
      );
      if (!chRes.rows[0]) return reply.code(404).send({ ok: false, error: '找不到班級挑戰' });

      const body = (req.body || {}) as { score?: number; answers?: Record<string, unknown> };
      const score = Math.max(0, Math.floor(Number(body.score) || 0));
      await pool.query(
        `INSERT INTO classroom_challenge_responses (challenge_id, user_id, score, answers_payload, updated_at)
         VALUES ($1, $2, $3, $4::jsonb, now())
         ON CONFLICT (challenge_id, user_id) DO UPDATE SET
           score = GREATEST(classroom_challenge_responses.score, EXCLUDED.score),
           answers_payload = EXCLUDED.answers_payload,
           updated_at = now()`,
        [chRes.rows[0].id, userId, score, JSON.stringify(sanitizeJsonValue(body.answers || {}) || {})]
      );

      await hub.publish({
        event: 'classroom:challenge_response',
        room: `chat:${thread.legacy_rtdb_id || thread.id}`,
        payload: { challengeId: chKey, userId, score }
      });

      return reply.send({ ok: true, score });
    }
  );

  app.put(
    '/v1/classroom/:threadKey/snapshot',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const userId = req.authUser!.userId;
      const thread = await resolveThreadRow(pool, String((req.params as { threadKey?: string }).threadKey || ''));
      if (!thread) return reply.code(404).send({ ok: false, error: '找不到班級群組' });

      const isMem = await pool.query('SELECT 1 FROM chat_members WHERE thread_id = $1 AND user_id = $2', [
        thread.id,
        userId
      ]);
      if ((isMem.rowCount || 0) === 0) {
        return reply.code(403).send({ ok: false, error: '您不在此班級名單內' });
      }

      const payload = (req.body || {}) as Record<string, unknown>;
      await pool.query(
        `INSERT INTO classroom_student_snapshots (thread_id, user_id, payload, updated_at)
         VALUES ($1, $2, $3::jsonb, now())
         ON CONFLICT (thread_id, user_id) DO UPDATE SET payload = EXCLUDED.payload, updated_at = now()`,
        [thread.id, userId, JSON.stringify(sanitizeJsonValue(payload) || {})]
      );
      return reply.send({ ok: true });
    }
  );

  app.get(
    '/v1/classroom/:threadKey/snapshots',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const userId = req.authUser!.userId;
      const thread = await resolveThreadRow(pool, String((req.params as { threadKey?: string }).threadKey || ''));
      if (!thread) return reply.code(404).send({ ok: false, error: '找不到班級群組' });

      const isPrivileged = await requireTeacherOrOwner(
        thread.id,
        thread.owner_user_id,
        userId,
        req.authUser!.role === 'admin'
      );

      if (!isPrivileged) {
        const isMem = await pool.query('SELECT 1 FROM chat_members WHERE thread_id = $1 AND user_id = $2 LIMIT 1', [
          thread.id,
          userId
        ]);
        if ((isMem.rowCount || 0) === 0) {
          return reply.code(403).send({ ok: false, error: '您不在此班級名單內' });
        }
      }

      if (!isPrivileged && thread.classroom_progress_visibility === 'teacher_only') {
        const selfRes = await pool.query(
          'SELECT user_id, payload, updated_at FROM classroom_student_snapshots WHERE thread_id = $1 AND user_id = $2',
          [thread.id, userId]
        );
        return reply.send({ ok: true, visibility: 'teacher_only', snapshots: selfRes.rows });
      }

      const res = await pool.query(
        `SELECT s.user_id, up.nickname, s.payload, s.updated_at
         FROM classroom_student_snapshots s
         LEFT JOIN user_profiles up ON up.user_id = s.user_id
         WHERE s.thread_id = $1`,
        [thread.id]
      );
      return reply.send({ ok: true, visibility: thread.classroom_progress_visibility, snapshots: res.rows });
    }
  );
}
