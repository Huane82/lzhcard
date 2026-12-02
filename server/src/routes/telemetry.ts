import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { z } from 'zod';
import type { createAuthenticateMiddleware } from '../middleware/authenticate.js';

export interface TelemetryRoutesDeps {
  pool: pg.Pool;
  authMiddleware: ReturnType<typeof createAuthenticateMiddleware>;
}

const batchSchema = z.object({
  events: z
    .array(
      z.object({
        eventType: z.string().trim().min(1).max(48),
        platform: z.string().trim().max(32).optional().default('web_desktop'),
        env: z.string().trim().max(16).optional().default('prod'),
        payload: z.record(z.string(), z.unknown()).optional().default({})
      })
    )
    .min(1)
    .max(30)
});

export async function registerTelemetryRoutes(app: FastifyInstance, deps: TelemetryRoutesDeps) {
  const { pool, authMiddleware } = deps;

  // 1. 匿名或登入玩家寫入使用體驗與錯誤事件
  app.post(
    '/v1/telemetry/events',
    { preHandler: authMiddleware.optionalAuth({ allowTransitionFirebase: true }) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const parsed = batchSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.code(400).send({ ok: false, error: '無效的數據格式' });
      }
      const userId = req.authUser?.userId || null;
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        for (const ev of parsed.data.events) {
          await client.query(
            `INSERT INTO telemetry_events (user_id, event_type, platform, env, payload)
             VALUES ($1, $2, $3, $4, $5::jsonb)`,
            [userId, ev.eventType, ev.platform, ev.env, JSON.stringify(ev.payload || {})]
          );
        }
        await client.query('COMMIT');
        return reply.send({ ok: true, accepted: parsed.data.events.length });
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        return reply.code(500).send({ ok: false, error: '儲存數據失敗' });
      } finally {
        client.release();
      }
    }
  );

  // 2. 管理員專用：彙整四大指標（近 7 日活躍趨勢、模式使用佔比、最常答錯困難單字、裝置分布與錯誤紀錄）
  app.get(
    '/v1/admin/telemetry/summary',
    { preHandler: authMiddleware.requireAuth({ allowTransitionFirebase: true }) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const roleRes = await pool.query<{ role: string }>(
        'SELECT role FROM users WHERE id = $1 AND deleted_at IS NULL LIMIT 1',
        [req.authUser!.userId]
      );
      if (roleRes.rows[0]?.role !== 'admin') {
        return reply.code(403).send({ ok: false, error: '僅限管理員存取' });
      }

      const [dailyRes, modeRes, hardWordsRes, platformRes, errorsRes] = await Promise.all([
        pool.query<{ day: string; events: string; active_users: string }>(
          `SELECT to_char(created_at AT TIME ZONE 'Asia/Taipei', 'YYYY-MM-DD') AS day,
                  COUNT(*)::text AS events,
                  COUNT(DISTINCT COALESCE(user_id::text, platform || ':' || to_char(created_at, 'HH24')))::text AS active_users
           FROM telemetry_events
           WHERE created_at >= now() - interval '7 days'
           GROUP BY 1 ORDER BY 1 DESC`
        ),
        pool.query<{ mode: string; cnt: string }>(
          `SELECT COALESCE(payload->>'mode', event_type) AS mode, COUNT(*)::text AS cnt
           FROM telemetry_events
           WHERE event_type IN ('mode_open', 'card_review', 'dialogue_turn', 'world3d_enter')
             AND created_at >= now() - interval '14 days'
           GROUP BY 1 ORDER BY COUNT(*) DESC LIMIT 10`
        ),
        pool.query<{ word: string; misses: string }>(
          `SELECT LOWER(payload->>'word') AS word, COUNT(*)::text AS misses
           FROM telemetry_events
           WHERE event_type = 'word_miss' AND COALESCE(payload->>'word', '') <> ''
             AND created_at >= now() - interval '30 days'
           GROUP BY 1 ORDER BY COUNT(*) DESC LIMIT 15`
        ),
        pool.query<{ platform: string; cnt: string }>(
          `SELECT platform, COUNT(*)::text AS cnt
           FROM telemetry_events
           WHERE created_at >= now() - interval '14 days'
           GROUP BY 1 ORDER BY COUNT(*) DESC`
        ),
        pool.query<{ msg: string; src: string; cnt: string; last_seen: Date }>(
          `SELECT COALESCE(payload->>'msg', '') AS msg,
                  COALESCE(payload->>'src', '') AS src,
                  COUNT(*)::text AS cnt,
                  MAX(created_at) AS last_seen
           FROM telemetry_events
           WHERE event_type = 'client_error' AND created_at >= now() - interval '7 days'
           GROUP BY 1, 2 ORDER BY COUNT(*) DESC LIMIT 15`
        )
      ]);

      return {
        ok: true,
        dailyActive: dailyRes.rows,
        modeUsage: modeRes.rows,
        hardestWords: hardWordsRes.rows,
        platforms: platformRes.rows,
        recentErrors: errorsRes.rows
      };
    }
  );
}
