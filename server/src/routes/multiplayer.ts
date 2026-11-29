import crypto from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { z } from 'zod';
import { applyCoinDeltaTx } from '../billing/coinLedger.js';
import type { RedisClient } from '../db/redis.js';
import { sanitizeJsonValue } from '../etl/normalizers.js';
import type { createAuthenticateMiddleware } from '../middleware/authenticate.js';
import type { RealtimeHub } from '../realtime/wsHub.js';

export interface MultiplayerRoutesDeps {
  pool: pg.Pool;
  redis: RedisClient | null;
  hub: RealtimeHub;
  authMiddleware: ReturnType<typeof createAuthenticateMiddleware>;
}

export const RANK_TIERS = [
  { min: 1200, name: '傳說宗師' },
  { min: 900, name: '鑽石' },
  { min: 650, name: '白金' },
  { min: 450, name: '黃金' },
  { min: 300, name: '白銀' },
  { min: 200, name: '青銅 I' },
  { min: 100, name: '青銅 II' },
  { min: 0, name: '青銅 III' }
] as const;

export function getRankTierFromPoints(rp: number): string {
  const pts = Math.max(0, Number(rp) || 0);
  for (const tier of RANK_TIERS) {
    if (pts >= tier.min) return tier.name;
  }
  return '青銅 III';
}

const DUEL_IDLE_TIMEOUT_MS = 30_000;
const MATCHMAKING_REDIS_KEY = 'lzhcard:rt:matchmaking';
const MATCHMAKING_TTL_MS = 35_000;
const RAID_BASE_DAMAGE = 120;
const RAID_MIN_BOSS_HP = 1200;
const RAID_CLEAR_COIN_REWARD = 30;
const RAID_CLEAR_XP_REWARD = 60;
const RAID_DAILY_COIN_REWARD_LIMIT = 3;

interface MatchQueueEntry {
  userId: string;
  nickname: string;
  avatar: string;
  rankTier: string;
  rankPoints: number;
  questions: Array<Record<string, unknown>>;
  createdAt: number;
}

// Fallback queue only used when Redis is null (e.g. unit tests)
const inMemoryMatchQueue = new Map<string, MatchQueueEntry>();

function generateRoomCode(prefix = ''): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = prefix;
  for (let i = 0; i < 6; i += 1) {
    out += chars[crypto.randomInt(0, chars.length)];
  }
  return out;
}

const duelQuestionSchema = z.object({
  word: z.string().trim().min(1).max(160),
  phonetic: z.string().max(120).optional(),
  options: z.array(z.string()).min(2).max(6),
  correctIndex: z.number().int().min(0).max(5),
  correctMeaning: z.string().max(300).optional()
});

function sanitizeQuestionDeck(raw: unknown): Array<Record<string, unknown>> {
  if (!Array.isArray(raw)) return [];
  const out: Array<Record<string, unknown>> = [];
  for (const q of raw.slice(0, 30)) {
    const parsed = duelQuestionSchema.safeParse(q);
    if (parsed.success) {
      out.push(parsed.data);
    }
  }
  return out;
}

export function sanitizeQuestionsForClient(raw: unknown): Array<Record<string, unknown>> {
  if (!Array.isArray(raw)) return [];
  return raw.map((q) => {
    if (!q || typeof q !== 'object') return {};
    const rec = q as Record<string, unknown>;
    return {
      word: rec.word,
      ...(rec.phonetic !== undefined ? { phonetic: rec.phonetic } : {}),
      options: Array.isArray(rec.options) ? rec.options : []
    };
  });
}

export function computeDuelSettlementDeltas(opts: {
  isDraw: boolean;
  winnerId: string | null;
  hostId: string | null;
  guestId: string | null;
}) {
  const res: Array<{ userId: string; sourceType: 'duel_win' | 'duel_loss' | 'duel_draw'; rpDelta: number; xpDelta: number; isWin: boolean }> = [];
  const participants = [opts.hostId, opts.guestId].filter((x): x is string => Boolean(x));
  for (const uid of participants) {
    if (opts.isDraw) {
      res.push({ userId: uid, sourceType: 'duel_draw', rpDelta: 5, xpDelta: 20, isWin: false });
    } else if (opts.winnerId && uid === opts.winnerId) {
      res.push({ userId: uid, sourceType: 'duel_win', rpDelta: 25, xpDelta: 45, isWin: true });
    } else {
      res.push({ userId: uid, sourceType: 'duel_loss', rpDelta: -10, xpDelta: 20, isWin: false });
    }
  }
  return res;
}

async function settleDuelRoomTx(
  client: pg.PoolClient,
  room: {
    id: string;
    room_code: string;
    host_user_id: string | null;
    guest_user_id: string | null;
    winner_user_id: string | null;
    is_draw: boolean;
    settled_at: Date | null;
  }
) {
  if (room.settled_at) return [];

  const seasonRes = await client.query<{ value: { seasonNumber?: number } }>(
    `SELECT value FROM system_settings WHERE key = 'season' LIMIT 1`
  );
  const seasonNumber = Math.max(1, Number(seasonRes.rows[0]?.value?.seasonNumber) || 1);

  const deltas = computeDuelSettlementDeltas({
    isDraw: room.is_draw,
    winnerId: room.winner_user_id,
    hostId: room.host_user_id,
    guestId: room.guest_user_id
  }).sort((a, b) => a.userId.localeCompare(b.userId));

  const settlements: Array<Record<string, unknown>> = [];
  for (const d of deltas) {
    const pRes = await client.query<{
      rank_points: number;
      rank_tier: string;
      duel_wins: number;
      duel_total: number;
      xp: number;
    }>(
      `SELECT rank_points, rank_tier, duel_wins, duel_total, xp
       FROM user_progression WHERE user_id = $1 FOR UPDATE`,
      [d.userId]
    );
    const cur = pRes.rows[0];
    if (!cur) continue;

    const rpBefore = Math.max(0, Number(cur.rank_points) || 0);
    const tierBefore = cur.rank_tier || getRankTierFromPoints(rpBefore);
    const rpAfter = Math.max(0, rpBefore + d.rpDelta);
    const tierAfter = getRankTierFromPoints(rpAfter);
    const actualDelta = rpAfter - rpBefore;

    const ledRes = await client.query(
      `INSERT INTO player_rp_ledger (
         user_id, season_number, source_type, source_ref_id,
         rp_delta, rp_before, rp_after, tier_before, tier_after
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (user_id, source_type, source_ref_id) DO NOTHING`,
      [d.userId, seasonNumber, d.sourceType, room.room_code, actualDelta, rpBefore, rpAfter, tierBefore, tierAfter]
    );

    if ((ledRes.rowCount || 0) > 0) {
      await client.query(
        `UPDATE user_progression
         SET rank_points = $2,
             rank_tier = $3,
             duel_wins = duel_wins + $4,
             duel_total = duel_total + 1,
             xp = xp + $5,
             updated_at = now()
         WHERE user_id = $1`,
        [d.userId, rpAfter, tierAfter, d.isWin ? 1 : 0, d.xpDelta]
      );
    }

    settlements.push({
      userId: d.userId,
      sourceType: d.sourceType,
      rpDelta: actualDelta,
      rpBefore,
      rpAfter,
      tierBefore,
      tierAfter,
      xpDelta: d.xpDelta
    });
  }

  await client.query(`UPDATE duel_rooms SET settled_at = now(), updated_at = now() WHERE id = $1`, [
    room.id
  ]);

  return settlements;
}

export async function registerMultiplayerRoutes(app: FastifyInstance, deps: MultiplayerRoutesDeps) {
  const { pool, redis, hub, authMiddleware } = deps;
  const authOpts = { allowTransitionFirebase: true };

  // ==========================================================================
  // 1. Ghost Snapshots (10-Question Shadow Race)
  // ==========================================================================

  app.get(
    '/v1/multiplayer/ghosts',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async () => {
      const res = await pool.query(
        `SELECT g.user_id, g.display_name, g.avatar_url, g.rank_tier,
                g.membership_tier, g.membership_expires_at,
                g.total_score, g.duration_ms, g.timeline_json, g.questions_json, g.updated_at
         FROM ghost_snapshots g
         JOIN users u ON u.id = g.user_id
         WHERE u.deleted_at IS NULL AND u.is_banned = FALSE
         ORDER BY g.updated_at DESC
         LIMIT 12`
      );
      return {
        ok: true,
        ghosts: res.rows.map((g) => ({
          uid: g.user_id,
          userId: g.user_id,
          name: g.display_name,
          avatar: g.avatar_url,
          rankTier: g.rank_tier,
          membershipTier: g.membership_tier,
          membershipExpiresAt: Number(g.membership_expires_at) || 0,
          totalScore: g.total_score,
          durationMs: g.duration_ms,
          timeline: g.timeline_json,
          questions: g.questions_json,
          updatedAt: new Date(g.updated_at).getTime()
        }))
      };
    }
  );

  app.put(
    '/v1/multiplayer/ghosts/me',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest) => {
      const userId = req.authUser!.userId;
      const body = (req.body || {}) as Record<string, unknown>;
      const prof = await pool.query<{
        nickname: string;
        avatar_url: string;
        rank_tier: string;
        mem_tier: string;
        mem_exp: Date | null;
      }>(
        `SELECT COALESCE(up.nickname, '選手') AS nickname,
                COALESCE(up.avatar_url, '') AS avatar_url,
                COALESCE(pr.rank_tier, '青銅 III') AS rank_tier,
                COALESCE(um.tier, 'free') AS mem_tier,
                um.expires_at AS mem_exp
         FROM users u
         LEFT JOIN user_profiles up ON up.user_id = u.id
         LEFT JOIN user_progression pr ON pr.user_id = u.id
         LEFT JOIN user_memberships um ON um.user_id = u.id
         WHERE u.id = $1 LIMIT 1`,
        [userId]
      );
      const p = prof.rows[0];
      const totalScore = Math.max(0, Math.min(2000, Math.floor(Number(body.totalScore) || 0)));
      const durationMs = Math.max(1000, Math.min(600_000, Math.floor(Number(body.durationMs) || 30_000)));
      const timeline = sanitizeJsonValue(Array.isArray(body.timeline) ? body.timeline.slice(0, 60) : []) || [];
      const questions = sanitizeQuestionDeck(body.questions);

      await pool.query(
        `INSERT INTO ghost_snapshots (
           user_id, display_name, avatar_url, rank_tier, membership_tier, membership_expires_at,
           total_score, duration_ms, timeline_json, questions_json, updated_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10::jsonb, now())
         ON CONFLICT (user_id) DO UPDATE SET
           display_name = EXCLUDED.display_name,
           avatar_url = EXCLUDED.avatar_url,
           rank_tier = EXCLUDED.rank_tier,
           membership_tier = EXCLUDED.membership_tier,
           membership_expires_at = EXCLUDED.membership_expires_at,
           total_score = EXCLUDED.total_score,
           duration_ms = EXCLUDED.duration_ms,
           timeline_json = EXCLUDED.timeline_json,
           questions_json = EXCLUDED.questions_json,
           updated_at = now()`,
        [
          userId,
          p?.nickname || '選手',
          p?.avatar_url || '',
          p?.rank_tier || '青銅 III',
          p?.mem_tier || 'free',
          p?.mem_exp ? p.mem_exp.getTime() : 0,
          totalScore,
          durationMs,
          JSON.stringify(timeline),
          JSON.stringify(questions)
        ]
      );
      return { ok: true };
    }
  );

  // ==========================================================================
  // 2. Matchmaking Queue (Redis + Atomic Room Creation)
  // ==========================================================================

  app.post(
    '/v1/multiplayer/matchmaking/join',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const userId = req.authUser!.userId;
      const body = (req.body || {}) as { questions?: unknown };
      const questions = sanitizeQuestionDeck(body.questions);
      if (questions.length === 0) {
        return reply.code(400).send({ ok: false, error: '請先準備至少 1 題對戰題庫後再開始配對' });
      }

      const profRes = await pool.query<{
        nickname: string;
        avatar_url: string;
        rank_tier: string;
        rank_points: number;
      }>(
        `SELECT COALESCE(up.nickname, '選手') AS nickname,
                COALESCE(up.avatar_url, '') AS avatar_url,
                COALESCE(pr.rank_tier, '青銅 III') AS rank_tier,
                COALESCE(pr.rank_points, 0) AS rank_points
         FROM users u
         LEFT JOIN user_profiles up ON up.user_id = u.id
         LEFT JOIN user_progression pr ON pr.user_id = u.id
         WHERE u.id = $1 LIMIT 1`,
        [userId]
      );
      const meProf = profRes.rows[0];
      const nowMs = Date.now();
      const myEntry: MatchQueueEntry = {
        userId,
        nickname: meProf?.nickname || '選手',
        avatar: meProf?.avatar_url || '',
        rankTier: meProf?.rank_tier || '青銅 III',
        rankPoints: meProf?.rank_points || 0,
        questions,
        createdAt: nowMs
      };

      const tryReadAllQueue = async (): Promise<MatchQueueEntry[]> => {
        if (redis) {
          const all = await redis.hgetall(MATCHMAKING_REDIS_KEY);
          const list: MatchQueueEntry[] = [];
          for (const [k, raw] of Object.entries(all)) {
            try {
              const parsed = JSON.parse(raw) as MatchQueueEntry;
              if (nowMs - parsed.createdAt > MATCHMAKING_TTL_MS) {
                await redis.hdel(MATCHMAKING_REDIS_KEY, k).catch(() => {});
                continue;
              }
              list.push(parsed);
            } catch {
              await redis.hdel(MATCHMAKING_REDIS_KEY, k).catch(() => {});
            }
          }
          return list;
        }
        const list: MatchQueueEntry[] = [];
        for (const [k, v] of inMemoryMatchQueue.entries()) {
          if (nowMs - v.createdAt > MATCHMAKING_TTL_MS) {
            inMemoryMatchQueue.delete(k);
          } else {
            list.push(v);
          }
        }
        return list;
      };

      const candidates = (await tryReadAllQueue())
        .filter((e) => e.userId !== userId)
        .sort((a, b) => Math.abs(a.rankPoints - myEntry.rankPoints) - Math.abs(b.rankPoints - myEntry.rankPoints));

      for (const opp of candidates) {
        let claimed = false;
        if (redis) {
          const removed = await redis.hdel(MATCHMAKING_REDIS_KEY, opp.userId);
          await redis.hdel(MATCHMAKING_REDIS_KEY, userId).catch(() => {});
          claimed = removed > 0;
        } else {
          claimed = inMemoryMatchQueue.delete(opp.userId);
          inMemoryMatchQueue.delete(userId);
        }
        if (!claimed) continue;

        const roomCode = generateRoomCode('M');
        const deck = opp.questions.length > 0 ? opp.questions : questions;
        await pool.query(
          `INSERT INTO duel_rooms (
             room_code, status, host_user_id, guest_user_id, tug_position,
             questions_json, started_at, updated_at
           ) VALUES ($1, 'playing', $2, $3, 50, $4::jsonb, now(), now())`,
          [roomCode, opp.userId, userId, JSON.stringify(deck)]
        );

        const matchPayload = {
          roomCode,
          status: 'playing',
          hostUserId: opp.userId,
          guestUserId: userId,
          hostName: opp.nickname,
          guestName: myEntry.nickname,
          questions: sanitizeQuestionsForClient(deck)
        };
        await hub.publish({
          event: 'duel:matched',
          targetUserIds: [opp.userId, userId],
          payload: matchPayload
        });

        return reply.send({ ok: true, matched: true, roomCode, room: matchPayload });
      }

      if (redis) {
        await redis.hset(MATCHMAKING_REDIS_KEY, userId, JSON.stringify(myEntry));
      } else {
        inMemoryMatchQueue.set(userId, myEntry);
      }
      return reply.send({ ok: true, matched: false, queuedAt: nowMs });
    }
  );

  app.delete(
    '/v1/multiplayer/matchmaking/leave',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest) => {
      const userId = req.authUser!.userId;
      if (redis) {
        await redis.hdel(MATCHMAKING_REDIS_KEY, userId);
      } else {
        inMemoryMatchQueue.delete(userId);
      }
      return { ok: true };
    }
  );

  // ==========================================================================
  // 3. Authoritative 1v1 Tug-of-War Duel Rooms & RP Settlement
  // ==========================================================================

  app.post(
    '/v1/multiplayer/duels',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const userId = req.authUser!.userId;
      const questions = sanitizeQuestionDeck((req.body as { questions?: unknown })?.questions);
      if (questions.length === 0) {
        return reply.code(400).send({ ok: false, error: '請提供有效對戰題庫' });
      }
      const roomCode = generateRoomCode();
      await pool.query(
        `INSERT INTO duel_rooms (
           room_code, status, host_user_id, tug_position, questions_json, updated_at
         ) VALUES ($1, 'waiting', $2, 50, $3::jsonb, now())`,
        [roomCode, userId, JSON.stringify(questions)]
      );
      return reply.code(201).send({ ok: true, roomCode, status: 'waiting', totalQuestions: questions.length });
    }
  );

  app.post(
    '/v1/multiplayer/duels/:roomCode/join',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const userId = req.authUser!.userId;
      const roomCode = String((req.params as { roomCode?: string }).roomCode || '').trim().toUpperCase();
      if (!roomCode) return reply.code(400).send({ ok: false, error: '缺少房號' });

      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const rRes = await client.query<{
          id: string;
          status: string;
          host_user_id: string | null;
          guest_user_id: string | null;
          questions_json: unknown;
        }>(
          'SELECT id, status, host_user_id, guest_user_id, questions_json FROM duel_rooms WHERE room_code = $1 FOR UPDATE',
          [roomCode]
        );
        const room = rRes.rows[0];
        if (!room) {
          await client.query('ROLLBACK');
          return reply.code(404).send({ ok: false, error: `找不到對戰房間「${roomCode}」` });
        }
        if (room.host_user_id === userId || room.guest_user_id === userId) {
          await client.query('COMMIT');
          return reply.send({ ok: true, roomCode, status: room.status, questions: sanitizeQuestionsForClient(room.questions_json) });
        }
        if (room.status !== 'waiting' || room.guest_user_id) {
          await client.query('ROLLBACK');
          return reply.code(409).send({ ok: false, error: '該對戰房間已滿員或已開賽' });
        }

        await client.query(
          `UPDATE duel_rooms
           SET guest_user_id = $2, status = 'playing', started_at = now(), updated_at = now()
           WHERE id = $1`,
          [room.id, userId]
        );
        await client.query('COMMIT');

        const statePayload = {
          roomCode,
          status: 'playing',
          hostUserId: room.host_user_id,
          guestUserId: userId,
          tugPosition: 50,
          hostScore: 0,
          guestScore: 0,
          hostIndex: 0,
          guestIndex: 0
        };
        await hub.publish({
          event: 'duel:state',
          room: `duel:${roomCode}`,
          targetUserIds: [room.host_user_id, userId].filter((x): x is string => Boolean(x)),
          payload: statePayload
        });

        return reply.send({ ok: true, ...statePayload, questions: sanitizeQuestionsForClient(room.questions_json) });
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    }
  );

  app.get(
    '/v1/multiplayer/duels/:roomCode',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const userId = req.authUser!.userId;
      const roomCode = String((req.params as { roomCode?: string }).roomCode || '').trim().toUpperCase();
      const res = await pool.query('SELECT * FROM duel_rooms WHERE room_code = $1 LIMIT 1', [roomCode]);
      const r = res.rows[0];
      if (!r) return reply.code(404).send({ ok: false, error: '找不到對戰房間' });
      const isParticipant = r.host_user_id === userId || r.guest_user_id === userId;
      if (!isParticipant && r.status !== 'waiting' && req.authUser!.role !== 'admin') {
        return reply.code(403).send({ ok: false, error: '您無權限查看此對戰房詳情' });
      }
      return reply.send({
        ok: true,
        room: {
          roomCode: r.room_code,
          status: r.status,
          hostUserId: r.host_user_id,
          guestUserId: r.guest_user_id,
          winnerUserId: r.winner_user_id,
          isDraw: r.is_draw,
          forfeitedByUserId: r.forfeited_by_user_id,
          hostScore: r.host_score,
          guestScore: r.guest_score,
          hostIndex: r.host_index,
          guestIndex: r.guest_index,
          tugPosition: r.tug_position,
          questions: isParticipant || req.authUser!.role === 'admin' ? sanitizeQuestionsForClient(r.questions_json) : [],
          settledAt: r.settled_at ? new Date(r.settled_at).getTime() : 0
        }
      });
    }
  );

  // Server-authoritative answer grading + automatic RP settlement when both finish
  app.post(
    '/v1/multiplayer/duels/:roomCode/answer',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const userId = req.authUser!.userId;
      const roomCode = String((req.params as { roomCode?: string }).roomCode || '').trim().toUpperCase();
      const body = (req.body || {}) as { questionIndex?: number; selectedIndex?: number; elapsedMs?: number };
      const qIdx = Math.floor(Number(body.questionIndex));
      const selectedIdx = Math.floor(Number(body.selectedIndex));

      if (!Number.isFinite(qIdx) || qIdx < 0 || !Number.isFinite(selectedIdx)) {
        return reply.code(400).send({ ok: false, error: '無效的作答格式' });
      }

      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const rRes = await client.query<{
          id: string;
          room_code: string;
          status: string;
          host_user_id: string | null;
          guest_user_id: string | null;
          winner_user_id: string | null;
          is_draw: boolean;
          host_score: number;
          guest_score: number;
          host_index: number;
          guest_index: number;
          tug_position: number;
          questions_json: Array<{ correctIndex?: number; correctMeaning?: string; options?: string[] }>;
          settled_at: Date | null;
        }>('SELECT * FROM duel_rooms WHERE room_code = $1 FOR UPDATE', [roomCode]);
        const room = rRes.rows[0];
        if (!room || room.status !== 'playing') {
          await client.query('ROLLBACK');
          return reply.code(409).send({ ok: false, error: '此對戰房非進行中狀態' });
        }

        const isHost = room.host_user_id === userId;
        const isGuest = room.guest_user_id === userId;
        if (!isHost && !isGuest) {
          await client.query('ROLLBACK');
          return reply.code(403).send({ ok: false, error: '您不在此對戰房內' });
        }

        const questions = Array.isArray(room.questions_json) ? room.questions_json : [];
        const totalQ = questions.length;
        const curIdx = isHost ? room.host_index : room.guest_index;
        if (qIdx !== curIdx || qIdx >= totalQ) {
          await client.query('ROLLBACK');
          return reply.code(409).send({ ok: false, error: '題號同步異常或該題已作答' });
        }

        const q = questions[qIdx];
        const correctIdx = Number(q?.correctIndex ?? 0);
        const isCorrect = selectedIdx === correctIdx;
        const speedBonus = isCorrect && Number(body.elapsedMs) > 0 && Number(body.elapsedMs) < 4000 ? 2 : 0;
        const scoreGain = isCorrect ? 10 + speedBonus : 0;

        let nextHostScore = room.host_score;
        let nextGuestScore = room.guest_score;
        let nextTug = room.tug_position;
        let nextHostIdx = room.host_index;
        let nextGuestIdx = room.guest_index;

        if (isHost) {
          nextHostScore += scoreGain;
          nextHostIdx += 1;
          if (isCorrect) nextTug = Math.min(100, nextTug + 10);
        } else {
          nextGuestScore += scoreGain;
          nextGuestIdx += 1;
          if (isCorrect) nextTug = Math.max(0, nextTug - 10);
        }

        let nextStatus = room.status;
        let winnerId: string | null = room.winner_user_id;
        let isDraw = room.is_draw;

        if (nextHostIdx >= totalQ && nextGuestIdx >= totalQ) {
          nextStatus = 'finished';
          if (nextHostScore > nextGuestScore) winnerId = room.host_user_id;
          else if (nextGuestScore > nextHostScore) winnerId = room.guest_user_id;
          else if (nextTug > 50) winnerId = room.host_user_id;
          else if (nextTug < 50) winnerId = room.guest_user_id;
          else isDraw = true;
        }

        await client.query(
          `UPDATE duel_rooms
           SET status = $2,
               winner_user_id = $3,
               is_draw = $4,
               host_score = $5,
               guest_score = $6,
               host_index = $7,
               guest_index = $8,
               tug_position = $9,
               finished_at = CASE WHEN $2 = 'finished' THEN now() ELSE finished_at END,
               updated_at = now()
           WHERE id = $1`,
          [
            room.id,
            nextStatus,
            winnerId,
            isDraw,
            nextHostScore,
            nextGuestScore,
            nextHostIdx,
            nextGuestIdx,
            nextTug
          ]
        );

        let settlements: Array<Record<string, unknown>> = [];
        if (nextStatus === 'finished' && !room.settled_at) {
          settlements = await settleDuelRoomTx(client, {
            id: room.id,
            room_code: room.room_code,
            host_user_id: room.host_user_id,
            guest_user_id: room.guest_user_id,
            winner_user_id: winnerId,
            is_draw: isDraw,
            settled_at: null
          });
        }

        await client.query('COMMIT');

        const statePayload = {
          roomCode,
          status: nextStatus,
          hostUserId: room.host_user_id,
          guestUserId: room.guest_user_id,
          winnerUserId: winnerId,
          isDraw,
          hostScore: nextHostScore,
          guestScore: nextGuestScore,
          hostIndex: nextHostIdx,
          guestIndex: nextGuestIdx,
          tugPosition: nextTug,
          settlements
        };
        await hub.publish({
          event: nextStatus === 'finished' ? 'duel:finished' : 'duel:state',
          room: `duel:${roomCode}`,
          targetUserIds: [room.host_user_id, room.guest_user_id].filter((x): x is string => Boolean(x)),
          payload: statePayload
        });

        return reply.send({
          ok: true,
          isCorrect,
          correctIndex: correctIdx,
          scoreGain,
          ...statePayload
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
    '/v1/multiplayer/duels/:roomCode/forfeit',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const userId = req.authUser!.userId;
      const roomCode = String((req.params as { roomCode?: string }).roomCode || '').trim().toUpperCase();
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const rRes = await client.query<{
          id: string;
          room_code: string;
          status: string;
          host_user_id: string | null;
          guest_user_id: string | null;
          settled_at: Date | null;
        }>('SELECT id, room_code, status, host_user_id, guest_user_id, settled_at FROM duel_rooms WHERE room_code = $1 FOR UPDATE', [
          roomCode
        ]);
        const room = rRes.rows[0];
        if (!room || room.status !== 'playing' || !room.host_user_id || !room.guest_user_id) {
          await client.query('ROLLBACK');
          return reply.code(409).send({ ok: false, error: '對戰無法進行投降結算' });
        }
        if (room.host_user_id !== userId && room.guest_user_id !== userId) {
          await client.query('ROLLBACK');
          return reply.code(403).send({ ok: false, error: '無權限操作此對戰房' });
        }
        const winnerId = room.host_user_id === userId ? room.guest_user_id : room.host_user_id;
        await client.query(
          `UPDATE duel_rooms
           SET status = 'finished', winner_user_id = $2, is_draw = FALSE,
               forfeited_by_user_id = $3, finished_at = now(), updated_at = now()
           WHERE id = $1`,
          [room.id, winnerId, userId]
        );
        const settlements = await settleDuelRoomTx(client, {
          id: room.id,
          room_code: room.room_code,
          host_user_id: room.host_user_id,
          guest_user_id: room.guest_user_id,
          winner_user_id: winnerId,
          is_draw: false,
          settled_at: room.settled_at
        });
        await client.query('COMMIT');

        const payload = { roomCode, status: 'finished', winnerUserId: winnerId, forfeitedByUserId: userId, settlements };
        await hub.publish({
          event: 'duel:finished',
          room: `duel:${roomCode}`,
          targetUserIds: [room.host_user_id, room.guest_user_id],
          payload
        });
        return reply.send({ ok: true, ...payload });
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    }
  );

  app.post(
    '/v1/multiplayer/duels/:roomCode/timeout-claim',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const userId = req.authUser!.userId;
      const roomCode = String((req.params as { roomCode?: string }).roomCode || '').trim().toUpperCase();
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const rRes = await client.query<{
          id: string;
          room_code: string;
          status: string;
          host_user_id: string | null;
          guest_user_id: string | null;
          host_index: number;
          guest_index: number;
          questions_json: unknown[];
          updated_at: Date;
          settled_at: Date | null;
        }>('SELECT * FROM duel_rooms WHERE room_code = $1 FOR UPDATE', [roomCode]);
        const room = rRes.rows[0];
        if (!room || room.status !== 'playing' || !room.host_user_id || !room.guest_user_id) {
          await client.query('ROLLBACK');
          return reply.code(409).send({ ok: false, error: '此對戰尚未開賽或已結束' });
        }

        const isHost = room.host_user_id === userId;
        const isGuest = room.guest_user_id === userId;
        if (!isHost && !isGuest) {
          await client.query('ROLLBACK');
          return reply.code(403).send({ ok: false, error: '無權限操作此對戰房' });
        }

        const totalQ = Array.isArray(room.questions_json) ? room.questions_json.length : 10;
        const myIdx = isHost ? room.host_index : room.guest_index;
        const oppIdx = isHost ? room.guest_index : room.host_index;
        const oppId = isHost ? room.guest_user_id : room.host_user_id;
        const elapsedIdleMs = Date.now() - new Date(room.updated_at).getTime();

        if (myIdx < totalQ || oppIdx >= totalQ || elapsedIdleMs < DUEL_IDLE_TIMEOUT_MS) {
          await client.query('ROLLBACK');
          return reply.code(409).send({ ok: false, error: '對手尚未超過 30 秒無回應門檻，無法判定逾時勝利' });
        }

        await client.query(
          `UPDATE duel_rooms
           SET status = 'finished', winner_user_id = $2, is_draw = FALSE,
               forfeited_by_user_id = $3, finished_at = now(), updated_at = now()
           WHERE id = $1`,
          [room.id, userId, oppId]
        );
        const settlements = await settleDuelRoomTx(client, {
          id: room.id,
          room_code: room.room_code,
          host_user_id: room.host_user_id,
          guest_user_id: room.guest_user_id,
          winner_user_id: userId,
          is_draw: false,
          settled_at: room.settled_at
        });
        await client.query('COMMIT');

        const payload = { roomCode, status: 'finished', winnerUserId: userId, forfeitedByUserId: oppId, settlements };
        await hub.publish({
          event: 'duel:finished',
          room: `duel:${roomCode}`,
          targetUserIds: [room.host_user_id, room.guest_user_id],
          payload
        });
        return reply.send({ ok: true, ...payload });
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    }
  );

  // ==========================================================================
  // 4. Authoritative 4-Player Boss Raid Rooms & Clear Reward Settlement
  // ==========================================================================

  app.post(
    '/v1/multiplayer/raids',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const userId = req.authUser!.userId;
      const body = (req.body || {}) as { bossName?: string; bossMaxHp?: number; questions?: unknown };
      const questions = sanitizeQuestionDeck(body.questions);
      if (questions.length === 0) {
        return reply.code(400).send({ ok: false, error: '請提供共鬥討伐題庫' });
      }
      const bossName = String(body.bossName || '深淵詞彙魔王').trim().slice(0, 80) || '深淵詞彙魔王';
      const maxHp = Math.min(3600, Math.max(RAID_MIN_BOSS_HP, Math.floor(Number(body.bossMaxHp) || 1200)));
      const raidCode = generateRoomCode('R');

      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const prof = await client.query<{ nickname: string }>(
          'SELECT nickname FROM user_profiles WHERE user_id = $1',
          [userId]
        );
        const hostName = prof.rows[0]?.nickname || '勇者';
        const logs = [{ text: `🛡️ ${hostName} 發起了四人共鬥討伐戰！`, time: Date.now() }];

        const rRes = await client.query<{ id: string }>(
          `INSERT INTO raid_rooms (
             raid_code, status, host_user_id, boss_name, boss_hp, boss_max_hp,
             questions_json, logs_json, updated_at
           ) VALUES ($1, 'playing', $2, $3, $4, $4, $5::jsonb, $6::jsonb, now())
           RETURNING id`,
          [raidCode, userId, bossName, maxHp, JSON.stringify(questions), JSON.stringify(logs)]
        );
        await client.query(
          `INSERT INTO raid_participants (raid_id, user_id, damage, hits) VALUES ($1, $2, 0, 0)`,
          [rRes.rows[0].id, userId]
        );
        await client.query('COMMIT');

        return reply.code(201).send({
          ok: true,
          raidCode,
          bossName,
          bossHp: maxHp,
          bossMaxHp: maxHp,
          status: 'playing',
          questions: sanitizeQuestionsForClient(questions)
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
    '/v1/multiplayer/raids/:raidCode/join',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const userId = req.authUser!.userId;
      const raidCode = String((req.params as { raidCode?: string }).raidCode || '').trim().toUpperCase();
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const rRes = await client.query<{
          id: string;
          status: string;
          boss_name: string;
          boss_hp: number;
          boss_max_hp: number;
          questions_json: unknown;
        }>(
          'SELECT id, status, boss_name, boss_hp, boss_max_hp, questions_json FROM raid_rooms WHERE raid_code = $1 FOR UPDATE',
          [raidCode]
        );
        const raid = rRes.rows[0];
        if (!raid) {
          await client.query('ROLLBACK');
          return reply.code(404).send({ ok: false, error: `找不到共鬥房「${raidCode}」` });
        }

        const pCheck = await client.query<{ cnt: string; already_in: boolean }>(
          `SELECT COUNT(*)::text AS cnt, BOOL_OR(user_id = $2) AS already_in
           FROM raid_participants WHERE raid_id = $1`,
          [raid.id, userId]
        );
        if (!pCheck.rows[0]?.already_in && (raid.status === 'cleared' || raid.boss_hp <= 0)) {
          await client.query('ROLLBACK');
          return reply.code(409).send({ ok: false, error: '此共鬥討伐戰已結束，無法加入' });
        }
        if (!pCheck.rows[0]?.already_in && Number(pCheck.rows[0]?.cnt || 0) >= 4) {
          await client.query('ROLLBACK');
          return reply.code(409).send({ ok: false, error: '該共鬥房間已滿 4 人！' });
        }

        await client.query(
          `INSERT INTO raid_participants (raid_id, user_id, damage, hits)
           VALUES ($1, $2, 0, 0) ON CONFLICT DO NOTHING`,
          [raid.id, userId]
        );

        const membersRes = await client.query(
          `SELECT rp.user_id, rp.damage, rp.hits, up.nickname
           FROM raid_participants rp
           LEFT JOIN user_profiles up ON up.user_id = rp.user_id
           WHERE rp.raid_id = $1`,
          [raid.id]
        );
        await client.query('COMMIT');

        const statePayload = {
          raidCode,
          status: raid.status,
          bossName: raid.boss_name,
          bossHp: raid.boss_hp,
          bossMaxHp: raid.boss_max_hp,
          members: membersRes.rows
        };
        await hub.publish({
          event: 'raid:state',
          room: `raid:${raidCode}`,
          targetUserIds: membersRes.rows.map((m) => m.user_id),
          payload: statePayload
        });

        return reply.send({ ok: true, ...statePayload, questions: sanitizeQuestionsForClient(raid.questions_json) });
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    }
  );

  app.get(
    '/v1/multiplayer/raids/:raidCode',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const userId = req.authUser!.userId;
      const raidCode = String((req.params as { raidCode?: string }).raidCode || '').trim().toUpperCase();
      const rRes = await pool.query(
        'SELECT id, raid_code, status, boss_name, boss_hp, boss_max_hp, logs_json, questions_json, cleared_at FROM raid_rooms WHERE raid_code = $1 LIMIT 1',
        [raidCode]
      );
      const raid = rRes.rows[0];
      if (!raid) return reply.code(404).send({ ok: false, error: '找不到共鬥房' });

      const membersRes = await pool.query<{ user_id: string; damage: number; hits: number; reward_claimed: boolean; nickname: string }>(
        `SELECT rp.user_id, rp.damage, rp.hits, rp.reward_claimed, up.nickname
         FROM raid_participants rp
         LEFT JOIN user_profiles up ON up.user_id = rp.user_id
         WHERE rp.raid_id = $1
         ORDER BY rp.damage DESC, rp.user_id ASC`,
        [raid.id]
      );
      const isParticipant = membersRes.rows.some((m) => m.user_id === userId);
      if (!isParticipant && raid.status !== 'waiting' && req.authUser!.role !== 'admin') {
        return reply.code(403).send({ ok: false, error: '您不在此共鬥房內' });
      }

      return reply.send({
        ok: true,
        raid: {
          raidCode: raid.raid_code,
          status: raid.status,
          bossName: raid.boss_name,
          bossHp: raid.boss_hp,
          bossMaxHp: raid.boss_max_hp,
          logs: raid.logs_json,
          members: membersRes.rows,
          questions: isParticipant || req.authUser!.role === 'admin' ? sanitizeQuestionsForClient(raid.questions_json) : [],
          clearedAt: raid.cleared_at ? new Date(raid.cleared_at).getTime() : 0
        }
      });
    }
  );

  app.post(
    '/v1/multiplayer/raids/:raidCode/attack',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const userId = req.authUser!.userId;
      const raidCode = String((req.params as { raidCode?: string }).raidCode || '').trim().toUpperCase();
      const body = (req.body || {}) as { questionIndex?: number; selectedIndex?: number };
      const qIdx = Math.max(0, Math.floor(Number(body.questionIndex) || 0));
      const selectedIdx = Math.floor(Number(body.selectedIndex));

      if (!Number.isFinite(selectedIdx)) {
        return reply.code(400).send({ ok: false, error: '無效的攻擊作答格式' });
      }

      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const rRes = await client.query<{
          id: string;
          status: string;
          boss_name: string;
          boss_hp: number;
          boss_max_hp: number;
          questions_json: Array<{ word?: string; correctIndex?: number }>;
          logs_json: Array<{ text: string; time: number }>;
        }>('SELECT * FROM raid_rooms WHERE raid_code = $1 FOR UPDATE', [raidCode]);
        const raid = rRes.rows[0];
        if (!raid) {
          await client.query('ROLLBACK');
          return reply.code(404).send({ ok: false, error: '找不到共鬥房' });
        }

        const isParticipant = await client.query(
          'SELECT 1 FROM raid_participants WHERE raid_id = $1 AND user_id = $2',
          [raid.id, userId]
        );
        if ((isParticipant.rowCount || 0) === 0) {
          await client.query('ROLLBACK');
          return reply.code(403).send({ ok: false, error: '您尚未加入此共鬥房' });
        }

        if (raid.status === 'cleared' || raid.boss_hp <= 0) {
          await client.query('COMMIT');
          return reply.send({ ok: true, alreadyCleared: true, status: 'cleared', bossHp: 0 });
        }

        const questions = Array.isArray(raid.questions_json) ? raid.questions_json : [];
        const q = questions[qIdx % Math.max(1, questions.length)];
        const correctIdx = Number(q?.correctIndex ?? 0);
        const isCorrect = selectedIdx === correctIdx;
        const dmg = isCorrect ? RAID_BASE_DAMAGE : 0;
        const nextHp = Math.max(0, raid.boss_hp - dmg);
        const nextStatus = nextHp <= 0 ? 'cleared' : raid.status;

        const logs = Array.isArray(raid.logs_json) ? [...raid.logs_json] : [];
        if (isCorrect) {
          const prof = await client.query<{ nickname: string }>(
            'SELECT nickname FROM user_profiles WHERE user_id = $1',
            [userId]
          );
          const name = prof.rows[0]?.nickname || '勇者';
          logs.push({
            text: `⚔️ ${name} 命中「${q?.word || '單字'}」，造成 ${dmg} 點暴擊傷害！`,
            time: Date.now()
          });
        }
        const trimmedLogs = logs.slice(-15);

        await client.query(
          `UPDATE raid_rooms
           SET boss_hp = $2,
               status = $3,
               logs_json = $4::jsonb,
               cleared_at = CASE WHEN $3 = 'cleared' THEN COALESCE(cleared_at, now()) ELSE cleared_at END,
               updated_at = now()
           WHERE id = $1`,
          [raid.id, nextHp, nextStatus, JSON.stringify(trimmedLogs)]
        );

        if (isCorrect) {
          await client.query(
            `UPDATE raid_participants
             SET damage = damage + $3, hits = hits + 1
             WHERE raid_id = $1 AND user_id = $2`,
            [raid.id, userId, dmg]
          );
        }

        const membersRes = await client.query<{
          user_id: string;
          damage: number;
          hits: number;
          reward_claimed: boolean;
          nickname: string;
        }>(
          `SELECT rp.user_id, rp.damage, rp.hits, rp.reward_claimed, up.nickname
           FROM raid_participants rp
           LEFT JOIN user_profiles up ON up.user_id = rp.user_id
           WHERE rp.raid_id = $1
           ORDER BY rp.user_id ASC`,
          [raid.id]
        );

        if (nextStatus === 'cleared') {
          for (const m of membersRes.rows) {
            if (m.reward_claimed) continue;
            await client.query(
              `UPDATE raid_participants
               SET reward_claimed = TRUE, reward_claimed_at = now()
               WHERE raid_id = $1 AND user_id = $2`,
              [raid.id, m.user_id]
            );
            const dailyCntRes = await client.query<{ cnt: string }>(
              `SELECT COUNT(*)::text AS cnt
               FROM coin_ledger
               WHERE user_id = $1
                 AND ref_type = 'raid_clear'
                 AND created_at >= (date_trunc('day', now() AT TIME ZONE 'Asia/Taipei') AT TIME ZONE 'Asia/Taipei')`,
              [m.user_id]
            );
            const todayRewards = Number(dailyCntRes.rows[0]?.cnt || 0);
            if (todayRewards < RAID_DAILY_COIN_REWARD_LIMIT) {
              await applyCoinDeltaTx(client, {
                userId: m.user_id,
                delta: RAID_CLEAR_COIN_REWARD,
                reason: 'quest_or_game_reward',
                refType: 'raid_clear',
                refId: raidCode,
                idempotencyKey: `raid:clear:${raid.id}:${m.user_id}`,
                metadata: { bossName: raid.boss_name, damage: m.damage }
              });
            }
            await client.query(
              'UPDATE user_progression SET xp = xp + $2, updated_at = now() WHERE user_id = $1',
              [m.user_id, RAID_CLEAR_XP_REWARD]
            );
          }
        }

        await client.query('COMMIT');

        const statePayload = {
          raidCode,
          status: nextStatus,
          bossName: raid.boss_name,
          bossHp: nextHp,
          bossMaxHp: raid.boss_max_hp,
          logs: trimmedLogs,
          members: membersRes.rows,
          clearCoinReward: nextStatus === 'cleared' ? RAID_CLEAR_COIN_REWARD : 0,
          clearXpReward: nextStatus === 'cleared' ? RAID_CLEAR_XP_REWARD : 0
        };
        await hub.publish({
          event: nextStatus === 'cleared' ? 'raid:cleared' : 'raid:state',
          room: `raid:${raidCode}`,
          targetUserIds: membersRes.rows.map((m) => m.user_id),
          payload: statePayload
        });

        return reply.send({ ok: true, isCorrect, correctIndex: correctIdx, damageDealt: dmg, ...statePayload });
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    }
  );
}
