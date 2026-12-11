import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { z } from 'zod';
import { applyCoinDeltaTx } from '../billing/coinLedger.js';
import type { ServerConfig } from '../config/env.js';
import type { createAuthenticateMiddleware } from '../middleware/authenticate.js';
import {
  buildDailyNotificationSchedule,
  ensurePermanent100Seeded,
  generateCurrentEventPhrasesWithAi,
  getHolidaysForMonth,
  getTaiwanDateParts,
  refreshMonthlyAiPhrases
} from '../ai/kohakuNotifications.js';

export interface V15RoutesDeps {
  pool: pg.Pool;
  config: ServerConfig;
  authMiddleware: ReturnType<typeof createAuthenticateMiddleware>;
}

const KOHAKU_VIP_OWNER_EMAILS = new Set(['tomlin980415@gmail.com']);
const VALID_WORLD3D_CHARS = new Set([
  'traveler_female',
  'traveler_male',
  'kohaku_hanabi',
  'aria_frost',
  'ren_thunder',
  'lumina_star',
  'kaito_wind',
  'mika_flame'
]);

async function ensureV15ExtensionTables(pool: pg.Pool): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS kohaku_notification_phrases (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      pool_type TEXT NOT NULL CHECK (pool_type IN ('permanent', 'monthly_ai', 'current_event')),
      permanent_key TEXT UNIQUE,
      month_key TEXT NOT NULL DEFAULT '',
      title_zh TEXT NOT NULL,
      body_zh TEXT NOT NULL,
      title_en TEXT NOT NULL DEFAULT '',
      body_en TEXT NOT NULL DEFAULT '',
      title_ja TEXT NOT NULL DEFAULT '',
      body_ja TEXT NOT NULL DEFAULT '',
      holiday_tag TEXT NOT NULL DEFAULT '',
      is_priority BOOLEAN NOT NULL DEFAULT false,
      priority_start_date DATE,
      priority_end_date DATE,
      is_active BOOLEAN NOT NULL DEFAULT true,
      created_by UUID REFERENCES users(id) ON DELETE SET NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS user_world3d_state (
      user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      owned_chars JSONB NOT NULL DEFAULT '[]'::jsonb,
      owned_weapons JSONB NOT NULL DEFAULT '["starter_sword"]'::jsonb,
      equipped_char_id TEXT NOT NULL DEFAULT '',
      equipped_weapon_id TEXT NOT NULL DEFAULT 'starter_sword',
      starter_char_id TEXT NOT NULL DEFAULT '',
      picked_starter BOOLEAN NOT NULL DEFAULT FALSE,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    ALTER TABLE user_world3d_state ADD COLUMN IF NOT EXISTS starter_char_id TEXT NOT NULL DEFAULT '';
    ALTER TABLE user_world3d_state ADD COLUMN IF NOT EXISTS picked_starter BOOLEAN NOT NULL DEFAULT FALSE;
  `);
}

/**
 * 雙貨幣角色造型與道具目錄：
 * - currency: 'coins' → 遊戲內刷卡/每日任務即可免費獲取
 * - currency: 'crystals' → 儲值限定「星光晶石」，僅可透過儲值獲取
 */
export const V15_OUTFIT_CATALOG = [
  { id: 'kohaku_default', charId: 'kohaku', name: '學院藍緞帶（預設）', currency: 'coins', price: 0, exclusive: false },
  { id: 'kohaku_festival', charId: 'kohaku', name: '狐火夏祭浴衣', currency: 'coins', price: 600, exclusive: false },
  { id: 'kohaku_starlight', charId: 'kohaku', name: '星穹巡禮禮裝（限定）', currency: 'crystals', price: 180, exclusive: true },
  { id: 'sakura_default', charId: 'sakura', name: '奶油針織學院（預設）', currency: 'coins', price: 0, exclusive: false },
  { id: 'sakura_cafe', charId: 'sakura', name: '午後咖啡廳洋裝', currency: 'coins', price: 650, exclusive: false },
  { id: 'sakura_moonlight', charId: 'sakura', name: '月影櫻華晚禮服（限定）', currency: 'crystals', price: 220, exclusive: true },
  { id: 'soma_default', charId: 'soma', name: '簡約深藍西裝（預設）', currency: 'coins', price: 0, exclusive: false },
  { id: 'soma_street', charId: 'soma', name: '東京街頭連帽風', currency: 'coins', price: 650, exclusive: false },
  { id: 'soma_prince', charId: 'soma', name: '星海騎士禮服（限定）', currency: 'crystals', price: 220, exclusive: true }
] as const;

export const V15_ITEM_CATALOG = [
  { id: 'streak_shield', name: '連勝護盾', desc: '漏簽一天時自動抵銷斷簽懲罰', currency: 'coins', price: 150 },
  { id: 'double_xp', name: '雙倍經驗卡', desc: '接下來 30 分鐘刷卡與戰鬥經驗 2 倍', currency: 'coins', price: 120 },
  { id: 'hint_card', name: '字根提示卡', desc: '測驗與打怪時顯示提示與字根拆解', currency: 'coins', price: 60 },
  { id: 'time_freeze', name: '時間凍結沙漏', desc: '限時挑戰與 Boss 戰暫停倒數 15 秒', currency: 'coins', price: 100 },
  { id: 'review_postpone', name: '複習延期券', desc: '將今日未完複習順延一天且夥伴不生氣', currency: 'coins', price: 180 }
] as const;

const companionPatchSchema = z.object({
  mode: z.enum(['pet', 'partner']).optional(),
  activeCharacterId: z.string().trim().min(1).max(40).optional(),
  guideVoiceLang: z.enum(['zh', 'ja', 'en']).optional(),
  personality: z.enum(['gentle', 'energetic']).optional(),
  affectionDelta: z.number().int().min(-50).max(50).optional(),
  mood: z.string().trim().max(24).optional(),
  isAngry: z.boolean().optional(),
  angryReason: z.string().max(200).optional(),
  equippedOutfits: z.record(z.string(), z.string()).optional(),
  customProfile: z.record(z.string(), z.unknown()).optional()
});

const dailyGoalPatchSchema = z.object({
  targetReviews: z.number().int().min(1).max(500).optional(),
  targetNewWords: z.number().int().min(0).max(200).optional(),
  targetMinutes: z.number().int().min(1).max(300).optional(),
  reminderHour: z.number().int().min(0).max(23).optional(),
  reminderEnabled: z.boolean().optional(),
  lastEvaluatedDate: z.string().max(20).optional(),
  inventory: z.record(z.string(), z.number().int().min(0).max(999)).optional(),
  missionsState: z.record(z.string(), z.unknown()).optional()
});

export async function registerV15Routes(app: FastifyInstance, deps: V15RoutesDeps) {
  const { pool, config, authMiddleware } = deps;
  const auth = authMiddleware.requireAuth({ allowTransitionFirebase: true });
  void ensureV15ExtensionTables(pool).then(() => ensurePermanent100Seeded(pool)).catch(() => {});

  // 1. 取得雙貨幣餘額 + 夥伴狀態 + 每日目標 + 造型/道具商店目錄
  app.get('/v1/v15/state', { preHandler: auth }, async (req: FastifyRequest) => {
    const userId = req.authUser!.userId;
    const [uRes, cRes, gRes] = await Promise.all([
      pool.query<{ coins_balance: number; crystals_balance: number }>(
        'SELECT coins_balance, crystals_balance FROM users WHERE id = $1 LIMIT 1',
        [userId]
      ),
      pool.query('SELECT * FROM user_companion_state WHERE user_id = $1 LIMIT 1', [userId]),
      pool.query('SELECT * FROM user_daily_goals WHERE user_id = $1 LIMIT 1', [userId])
    ]);

    const u = uRes.rows[0] || { coins_balance: 0, crystals_balance: 0 };
    const c = cRes.rows[0] || null;
    const g = gRes.rows[0] || null;

    return {
      ok: true,
      wallet: {
        coins: Number(u.coins_balance) || 0,
        crystals: Number(u.crystals_balance) || 0
      },
      companion: c
        ? {
            mode: c.mode,
            activeCharacterId: c.active_character_id,
            guideVoiceLang: c.guide_voice_lang,
            personality: c.personality,
            affectionPoints: Number(c.affection_points) || 100,
            mood: c.mood || 'happy',
            isAngry: Boolean(c.is_angry),
            angryReason: c.angry_reason || '',
            equippedOutfits: c.equipped_outfits || {},
            ownedOutfits: Array.isArray(c.owned_outfits) ? c.owned_outfits : [],
            customProfile: c.custom_profile || {}
          }
        : null,
      dailyGoal: g
        ? {
            targetReviews: Number(g.target_reviews) || 20,
            targetNewWords: Number(g.target_new_words) || 10,
            targetMinutes: Number(g.target_minutes) || 15,
            reminderHour: Number(g.reminder_hour) || 20,
            reminderEnabled: Boolean(g.reminder_enabled),
            lastEvaluatedDate: g.last_evaluated_date || '',
            inventory: g.inventory || {},
            missionsState: g.missions_state || {}
          }
        : null,
      catalogs: {
        outfits: V15_OUTFIT_CATALOG,
        items: V15_ITEM_CATALOG
      }
    };
  });

  // 2. 更新夥伴狀態（模式切換、角色切換、語音語種、好感度增減、生氣解除、自訂角色資料）
  app.patch('/v1/v15/companion', { preHandler: auth }, async (req: FastifyRequest, reply: FastifyReply) => {
    const parsed = companionPatchSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ ok: false, error: '夥伴狀態格式不正確' });
    }
    const userId = req.authUser!.userId;
    const d = parsed.data;

    await pool.query(
      `INSERT INTO user_companion_state (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`,
      [userId]
    );

    const res = await pool.query(
      `UPDATE user_companion_state
       SET mode = COALESCE($2, mode),
           active_character_id = COALESCE($3, active_character_id),
           guide_voice_lang = COALESCE($4, guide_voice_lang),
           personality = COALESCE($5, personality),
           affection_points = GREATEST(0, LEAST(9999, affection_points + COALESCE($6, 0))),
           mood = COALESCE($7, mood),
           is_angry = COALESCE($8, is_angry),
           angry_reason = COALESCE($9, angry_reason),
           equipped_outfits = COALESCE($10::jsonb, equipped_outfits),
           custom_profile = COALESCE($11::jsonb, custom_profile),
           updated_at = now()
       WHERE user_id = $1
       RETURNING *`,
      [
        userId,
        d.mode ?? null,
        d.activeCharacterId ?? null,
        d.guideVoiceLang ?? null,
        d.personality ?? null,
        d.affectionDelta ?? null,
        d.mood ?? null,
        d.isAngry ?? null,
        d.angryReason ?? null,
        d.equippedOutfits ? JSON.stringify(d.equippedOutfits) : null,
        d.customProfile ? JSON.stringify(d.customProfile) : null
      ]
    );

    return { ok: true, companion: res.rows[0] };
  });

  // 3. 更新每日目標、任務進度與道具庫存
  app.patch('/v1/v15/daily-goals', { preHandler: auth }, async (req: FastifyRequest, reply: FastifyReply) => {
    const parsed = dailyGoalPatchSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ ok: false, error: '每日目標格式不正確' });
    }
    const userId = req.authUser!.userId;
    const d = parsed.data;

    await pool.query(
      `INSERT INTO user_daily_goals (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`,
      [userId]
    );

    const res = await pool.query(
      `UPDATE user_daily_goals
       SET target_reviews = COALESCE($2, target_reviews),
           target_new_words = COALESCE($3, target_new_words),
           target_minutes = COALESCE($4, target_minutes),
           reminder_hour = COALESCE($5, reminder_hour),
           reminder_enabled = COALESCE($6, reminder_enabled),
           last_evaluated_date = COALESCE($7, last_evaluated_date),
           inventory = COALESCE($8::jsonb, inventory),
           missions_state = COALESCE($9::jsonb, missions_state),
           updated_at = now()
       WHERE user_id = $1
       RETURNING *`,
      [
        userId,
        d.targetReviews ?? null,
        d.targetNewWords ?? null,
        d.targetMinutes ?? null,
        d.reminderHour ?? null,
        d.reminderEnabled ?? null,
        d.lastEvaluatedDate ?? null,
        d.inventory ? JSON.stringify(d.inventory) : null,
        d.missionsState ? JSON.stringify(d.missionsState) : null
      ]
    );

    return { ok: true, dailyGoal: res.rows[0] };
  });

  // 4. 雙貨幣商店購買造型或道具（金幣 vs 儲值限定星光晶石）
  app.post('/v1/v15/shop/purchase', { preHandler: auth }, async (req: FastifyRequest, reply: FastifyReply) => {
    const body = (req.body || {}) as { kind?: string; itemId?: string };
    const userId = req.authUser!.userId;
    const kind = body.kind === 'outfit' ? 'outfit' : 'item';
    const itemId = String(body.itemId || '').trim();

    const outfit = kind === 'outfit' ? V15_OUTFIT_CATALOG.find((x) => x.id === itemId) : null;
    const item = kind === 'item' ? V15_ITEM_CATALOG.find((x) => x.id === itemId) : null;
    const product = outfit || item;
    if (!product) {
      return reply.code(404).send({ ok: false, error: '找不到指定商品' });
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      if (product.price > 0) {
        if (product.currency === 'crystals') {
          const uRes = await client.query<{ crystals_balance: number }>(
            'SELECT crystals_balance FROM users WHERE id = $1 FOR UPDATE',
            [userId]
          );
          const cur = Number(uRes.rows[0]?.crystals_balance || 0);
          if (cur < product.price) {
            await client.query('ROLLBACK');
            return reply.code(400).send({
              ok: false,
              code: 'INSUFFICIENT_CRYSTALS',
              error: `星光晶石不足（需要 ${product.price}，目前 ${cur}；星光晶石為儲值限定貨幣）`
            });
          }
          const nextBal = cur - product.price;
          await client.query('UPDATE users SET crystals_balance = $2, updated_at = now() WHERE id = $1', [userId, nextBal]);
          await client.query(
            `INSERT INTO crystal_ledger (user_id, delta, balance_after, reason, ref_type, ref_id)
             VALUES ($1, $2, $3, $4, $5, $6)`,
            [userId, -product.price, nextBal, `purchase_${kind}`, kind, itemId]
          );
        } else {
          await applyCoinDeltaTx(client, {
            userId,
            delta: -product.price,
            reason: kind === 'outfit' ? 'cosmetic_debit' : 'store_purchase_debit',
            refType: kind,
            refId: itemId
          });
        }
      }

      if (outfit) {
        await client.query(`INSERT INTO user_companion_state (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`, [userId]);
        const cRes = await client.query<{ owned_outfits: string[] }>(
          'SELECT owned_outfits FROM user_companion_state WHERE user_id = $1 FOR UPDATE',
          [userId]
        );
        const owned = Array.isArray(cRes.rows[0]?.owned_outfits) ? cRes.rows[0].owned_outfits : [];
        if (!owned.includes(outfit.id)) owned.push(outfit.id);
        await client.query(
          'UPDATE user_companion_state SET owned_outfits = $2::jsonb, updated_at = now() WHERE user_id = $1',
          [userId, JSON.stringify(owned)]
        );
      } else if (item) {
        await client.query(`INSERT INTO user_daily_goals (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`, [userId]);
        const gRes = await client.query<{ inventory: Record<string, number> }>(
          'SELECT inventory FROM user_daily_goals WHERE user_id = $1 FOR UPDATE',
          [userId]
        );
        const inv = { ...(gRes.rows[0]?.inventory || {}) };
        inv[item.id] = (Number(inv[item.id]) || 0) + 1;
        await client.query(
          'UPDATE user_daily_goals SET inventory = $2::jsonb, updated_at = now() WHERE user_id = $1',
          [userId, JSON.stringify(inv)]
        );
      }

      const balRes = await client.query<{ coins_balance: number; crystals_balance: number }>(
        'SELECT coins_balance, crystals_balance FROM users WHERE id = $1',
        [userId]
      );
      await client.query('COMMIT');
      return reply.send({
        ok: true,
        purchased: product,
        wallet: {
          coins: Number(balRes.rows[0]?.coins_balance || 0),
          crystals: Number(balRes.rows[0]?.crystals_balance || 0)
        }
      });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      return reply.code(400).send({ ok: false, error: (err as Error).message || '購買失敗' });
    } finally {
      client.release();
    }
  });

  // =========================================================================
  // 5. 夥伴每日 AI 通知排程（100 句永久精選 + 每月 100 句台日節日輪替 + 時事優先插播）
  // =========================================================================
  app.get('/v1/v15/notifications/schedule', async (req: FastifyRequest, reply: FastifyReply) => {
    await ensureV15ExtensionTables(pool);
    const q = (req.query || {}) as { days?: string };
    const days = Math.max(1, Math.min(30, Number(q.days) || 14));
    const items = await buildDailyNotificationSchedule(pool, config, days);
    const parts = getTaiwanDateParts();
    const first = items[0] || null;
    const latestPriority = first && first.poolType === 'current_event' && first.isPriority ? first : null;
    reply.header('Cache-Control', 'no-store, max-age=0');
    return {
      ok: true,
      monthKey: parts.monthKey,
      today: parts.isoDate,
      serverTs: Date.now(),
      latestPriority,
      holidaysThisMonth: getHolidaysForMonth(parts.month),
      items
    };
  });

  // 6. 管理員：通知與時事優先插播文案管理中心
  const requireAdminGuard = (req: FastifyRequest, reply: FastifyReply): boolean => {
    if (req.authUser?.role !== 'admin') {
      reply.code(403).send({ ok: false, error: '僅限管理員存取' });
      return false;
    }
    return true;
  };

  app.get('/v1/admin/kohaku-notifications', { preHandler: auth }, async (req: FastifyRequest, reply: FastifyReply) => {
    if (!requireAdminGuard(req, reply)) return;
    await ensureV15ExtensionTables(pool);
    await ensurePermanent100Seeded(pool);
    const q = (req.query || {}) as { pool?: string; limit?: string };
    const poolFilter = ['permanent', 'monthly_ai', 'current_event'].includes(String(q.pool || ''))
      ? String(q.pool)
      : '';
    const limit = Math.max(10, Math.min(250, Number(q.limit) || 120));
    const parts = getTaiwanDateParts();

    const selectCols = `
      id, pool_type, permanent_key, month_key,
      title_zh, body_zh, title_en, body_en, title_ja, body_ja,
      holiday_tag, is_priority,
      TO_CHAR(priority_start_date, 'YYYY-MM-DD') AS priority_start_date,
      TO_CHAR(priority_end_date, 'YYYY-MM-DD') AS priority_end_date,
      is_active, created_by, created_at
    `;

    const [statsRes, rowsRes] = await Promise.all([
      pool.query<{ pool_type: string; cnt: string }>(
        `SELECT pool_type, COUNT(*)::text AS cnt FROM kohaku_notification_phrases WHERE is_active = true GROUP BY pool_type`
      ),
      poolFilter
        ? pool.query(
            `SELECT ${selectCols} FROM kohaku_notification_phrases WHERE is_active = true AND pool_type = $1 ORDER BY is_priority DESC, created_at DESC LIMIT $2`,
            [poolFilter, limit]
          )
        : pool.query(
            `SELECT ${selectCols} FROM kohaku_notification_phrases WHERE is_active = true ORDER BY CASE pool_type WHEN 'current_event' THEN 0 WHEN 'monthly_ai' THEN 1 ELSE 2 END, is_priority DESC, created_at DESC LIMIT $1`,
            [limit]
          )
    ]);

    const counts: Record<string, number> = { permanent: 0, monthly_ai: 0, current_event: 0 };
    for (const r of statsRes.rows) counts[r.pool_type] = Number(r.cnt) || 0;

    reply.header('Cache-Control', 'no-store, max-age=0');
    return {
      ok: true,
      monthKey: parts.monthKey,
      today: parts.isoDate,
      holidaysThisMonth: getHolidaysForMonth(parts.month),
      counts,
      items: rowsRes.rows
    };
  });

  app.post('/v1/admin/kohaku-notifications', { preHandler: auth }, async (req: FastifyRequest, reply: FastifyReply) => {
    if (!requireAdminGuard(req, reply)) return;
    await ensureV15ExtensionTables(pool);
    const body = (req.body || {}) as Record<string, unknown>;
    const titleZh = String(body.titleZh || body.title_zh || '').trim().slice(0, 60);
    const bodyZh = String(body.bodyZh || body.body_zh || '').trim().slice(0, 160);
    if (!titleZh || !bodyZh) {
      return reply.code(400).send({ ok: false, error: '請填寫通知標題與內文' });
    }
    const titleEn = String(body.titleEn || body.title_en || titleZh).trim().slice(0, 80);
    const bodyEn = String(body.bodyEn || body.body_en || bodyZh).trim().slice(0, 180);
    const titleJa = String(body.titleJa || body.title_ja || titleZh).trim().slice(0, 80);
    const bodyJa = String(body.bodyJa || body.body_ja || bodyZh).trim().slice(0, 180);
    const holidayTag = String(body.holidayTag || body.holiday_tag || 'event:custom').trim().slice(0, 48);
    const isPriority = body.isPriority !== false;
    const startRaw = String(body.priorityStartDate || body.priority_start_date || '').trim();
    const endRaw = String(body.priorityEndDate || body.priority_end_date || '').trim();
    const startDate = /^\d{4}-\d{2}-\d{2}$/.test(startRaw) ? startRaw : null;
    const endDate = /^\d{4}-\d{2}-\d{2}$/.test(endRaw) ? endRaw : null;

    const ins = await pool.query(
      `INSERT INTO kohaku_notification_phrases
        (pool_type, month_key, title_zh, body_zh, title_en, body_en, title_ja, body_ja, holiday_tag, is_priority, priority_start_date, priority_end_date, created_by)
       VALUES ('current_event', $1, $2, $3, $4, $5, $6, $7, $8, $9, $10::date, $11::date, $12)
       RETURNING *`,
      [
        getTaiwanDateParts().monthKey,
        titleZh,
        bodyZh,
        titleEn,
        bodyEn,
        titleJa,
        bodyJa,
        holidayTag,
        isPriority,
        startDate,
        endDate,
        req.authUser!.userId
      ]
    );
    return { ok: true, item: ins.rows[0] };
  });

  app.post('/v1/admin/kohaku-notifications/ai-generate', { preHandler: auth }, async (req: FastifyRequest, reply: FastifyReply) => {
    if (!requireAdminGuard(req, reply)) return;
    await ensureV15ExtensionTables(pool);
    const body = (req.body || {}) as Record<string, unknown>;
    const topic = String(body.topic || '').trim();
    if (topic.length < 2) {
      return reply.code(400).send({ ok: false, error: '請輸入至少 2 字的時事或節日主題' });
    }
    const count = Math.max(1, Math.min(20, Number(body.count) || 5));
    const saveDirectly = body.saveDirectly === true;
    const isPriority = body.isPriority !== false;
    const startRaw = String(body.priorityStartDate || '').trim();
    const endRaw = String(body.priorityEndDate || '').trim();
    const startDate = /^\d{4}-\d{2}-\d{2}$/.test(startRaw) ? startRaw : null;
    const endDate = /^\d{4}-\d{2}-\d{2}$/.test(endRaw) ? endRaw : null;

    const gen = await generateCurrentEventPhrasesWithAi(config, topic, count);
    const savedItems: unknown[] = [];
    if (saveDirectly) {
      const mKey = getTaiwanDateParts().monthKey;
      for (const item of gen.items) {
        const ins = await pool.query(
          `INSERT INTO kohaku_notification_phrases
            (pool_type, month_key, title_zh, body_zh, title_en, body_en, title_ja, body_ja, holiday_tag, is_priority, priority_start_date, priority_end_date, created_by)
           VALUES ('current_event', $1, $2, $3, $4, $5, $6, $7, $8, $9, $10::date, $11::date, $12)
           RETURNING *`,
          [
            mKey,
            item.titleZh,
            item.bodyZh,
            item.titleEn,
            item.bodyEn,
            item.titleJa,
            item.bodyJa,
            item.holidayTag || 'event:custom',
            isPriority,
            startDate,
            endDate,
            req.authUser!.userId
          ]
        );
        if (ins.rows[0]) savedItems.push(ins.rows[0]);
      }
    }
    return { ok: true, usedAi: gen.usedAi, items: saveDirectly ? savedItems : gen.items, saved: saveDirectly };
  });

  app.post('/v1/admin/kohaku-notifications/refresh-monthly', { preHandler: auth }, async (req: FastifyRequest, reply: FastifyReply) => {
    if (!requireAdminGuard(req, reply)) return;
    await ensureV15ExtensionTables(pool);
    const body = (req.body || {}) as { force?: boolean; monthKey?: string };
    const result = await refreshMonthlyAiPhrases(pool, config, {
      force: body.force !== false,
      monthKey: body.monthKey
    });
    return { ok: true, ...result };
  });

  app.delete('/v1/admin/kohaku-notifications/:id', { preHandler: auth }, async (req: FastifyRequest, reply: FastifyReply) => {
    if (!requireAdminGuard(req, reply)) return;
    await ensureV15ExtensionTables(pool);
    const id = String((req.params as { id?: string }).id || '').trim();
    const check = await pool.query<{ pool_type: string }>(
      `SELECT pool_type FROM kohaku_notification_phrases WHERE id = $1 LIMIT 1`,
      [id]
    );
    if (!check.rows[0]) {
      return reply.code(404).send({ ok: false, error: '找不到指定通知文案' });
    }
    if (check.rows[0].pool_type === 'permanent') {
      return reply.code(403).send({ ok: false, error: '永久精選 100 句不可刪除，僅可刪除每月動態句或時事句' });
    }
    await pool.query(`DELETE FROM kohaku_notification_phrases WHERE id = $1`, [id]);
    return { ok: true, deletedId: id };
  });

  // =========================================================================
  // 7. 大世界 3D 雲端角色庫與指定帳號永久發放（含 tomlin980415@gmail.com 永久發放 kohaku_hanabi）
  // =========================================================================
  app.get('/v1/v15/world3d', { preHandler: auth }, async (req: FastifyRequest) => {
    await ensureV15ExtensionTables(pool);
    const userId = req.authUser!.userId;
    const uRes = await pool.query<{ email: string | null }>('SELECT email FROM users WHERE id = $1 LIMIT 1', [userId]);
    const emailLower = String(uRes.rows[0]?.email || '').trim().toLowerCase();
    const shouldHaveKohaku = KOHAKU_VIP_OWNER_EMAILS.has(emailLower);

    await pool.query(
      `INSERT INTO user_world3d_state (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`,
      [userId]
    );
    const wRes = await pool.query<{
      owned_chars: string[];
      owned_weapons: string[];
      equipped_char_id: string;
      equipped_weapon_id: string;
      starter_char_id: string;
      picked_starter: boolean;
    }>('SELECT owned_chars, owned_weapons, equipped_char_id, equipped_weapon_id, starter_char_id, picked_starter FROM user_world3d_state WHERE user_id = $1 LIMIT 1', [userId]);

    const row = wRes.rows[0];
    let starterCharId = String(row?.starter_char_id || '').trim();
    const pickedStarter = Boolean(row?.picked_starter || starterCharId);
    let ownedChars = Array.isArray(row?.owned_chars) ? [...row.owned_chars] : [];
    if (starterCharId === 'traveler_female' || starterCharId === 'traveler_male') {
      const other = starterCharId === 'traveler_female' ? 'traveler_male' : 'traveler_female';
      ownedChars = ownedChars.filter((c) => c !== other);
      if (!ownedChars.includes(starterCharId)) ownedChars.unshift(starterCharId);
    }
    if (shouldHaveKohaku && !ownedChars.includes('kohaku_hanabi')) {
      ownedChars.push('kohaku_hanabi');
      await pool.query(
        'UPDATE user_world3d_state SET owned_chars = $2::jsonb, updated_at = now() WHERE user_id = $1',
        [userId, JSON.stringify(ownedChars)]
      );
    }

    return {
      ok: true,
      world3d: {
        pickedStarter,
        starterCharId,
        ownedChars,
        ownedWeapons: Array.isArray(row?.owned_weapons) ? row.owned_weapons : ['starter_sword'],
        equippedCharId: row?.equipped_char_id || starterCharId || '',
        equippedWeaponId: row?.equipped_weapon_id || 'starter_sword'
      }
    };
  });

  app.patch('/v1/v15/world3d', { preHandler: auth }, async (req: FastifyRequest) => {
    await ensureV15ExtensionTables(pool);
    const userId = req.authUser!.userId;
    const body = (req.body || {}) as {
      pickedStarter?: boolean;
      starterCharId?: string;
      ownedChars?: unknown[];
      ownedWeapons?: unknown[];
      equippedCharId?: string;
      equippedWeaponId?: string;
    };

    const uRes = await pool.query<{ email: string | null }>('SELECT email FROM users WHERE id = $1 LIMIT 1', [userId]);
    const emailLower = String(uRes.rows[0]?.email || '').trim().toLowerCase();
    const shouldHaveKohaku = KOHAKU_VIP_OWNER_EMAILS.has(emailLower);

    await pool.query(
      `INSERT INTO user_world3d_state (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`,
      [userId]
    );
    const curRes = await pool.query<{
      owned_chars: string[];
      owned_weapons: string[];
      equipped_char_id: string;
      equipped_weapon_id: string;
      starter_char_id: string;
      picked_starter: boolean;
    }>('SELECT owned_chars, owned_weapons, equipped_char_id, equipped_weapon_id, starter_char_id, picked_starter FROM user_world3d_state WHERE user_id = $1 LIMIT 1', [userId]);

    const curRow = curRes.rows[0];
    // 初始角色一旦選定永久鎖定，不可再次覆蓋為另一名初始主角
    const lockedStarter = (curRow?.starter_char_id === 'traveler_female' || curRow?.starter_char_id === 'traveler_male')
      ? curRow.starter_char_id
      : ((body.starterCharId === 'traveler_female' || body.starterCharId === 'traveler_male') ? body.starterCharId : '');
    const pickedStarter = Boolean(curRow?.picked_starter || body.pickedStarter || lockedStarter);
    const forbiddenStarter = lockedStarter === 'traveler_female' ? 'traveler_male' : (lockedStarter === 'traveler_male' ? 'traveler_female' : '');

    const existingChars = new Set<string>(Array.isArray(curRow?.owned_chars) ? curRow.owned_chars : []);
    if (Array.isArray(body.ownedChars)) {
      for (const c of body.ownedChars) {
        const clean = String(c || '').trim();
        if (VALID_WORLD3D_CHARS.has(clean) && clean !== forbiddenStarter) existingChars.add(clean);
      }
    }
    if (lockedStarter) existingChars.add(lockedStarter);
    if (forbiddenStarter) existingChars.delete(forbiddenStarter);
    if (shouldHaveKohaku) existingChars.add('kohaku_hanabi');

    const existingWeapons = new Set<string>(Array.isArray(curRow?.owned_weapons) ? curRow.owned_weapons : ['starter_sword']);
    if (Array.isArray(body.ownedWeapons)) {
      for (const w of body.ownedWeapons) {
        const clean = String(w || '').trim();
        if (clean && clean.length <= 40) existingWeapons.add(clean);
      }
    }

    const reqEquip = body.equippedCharId && body.equippedCharId !== forbiddenStarter && existingChars.has(body.equippedCharId)
      ? body.equippedCharId
      : '';
    const nextEquippedChar = reqEquip || (curRow?.equipped_char_id && curRow.equipped_char_id !== forbiddenStarter ? curRow.equipped_char_id : lockedStarter);
    const nextEquippedWeapon = body.equippedWeaponId && existingWeapons.has(body.equippedWeaponId)
      ? body.equippedWeaponId
      : (curRow?.equipped_weapon_id || 'starter_sword');

    const ownedCharsArr = Array.from(existingChars);
    const ownedWeaponsArr = Array.from(existingWeapons);

    await pool.query(
      `UPDATE user_world3d_state
       SET owned_chars = $2::jsonb,
           owned_weapons = $3::jsonb,
           equipped_char_id = $4,
           equipped_weapon_id = $5,
           starter_char_id = $6,
           picked_starter = $7,
           updated_at = now()
       WHERE user_id = $1`,
      [userId, JSON.stringify(ownedCharsArr), JSON.stringify(ownedWeaponsArr), nextEquippedChar, nextEquippedWeapon, lockedStarter, pickedStarter]
    );

    return {
      ok: true,
      world3d: {
        pickedStarter,
        starterCharId: lockedStarter,
        ownedChars: ownedCharsArr,
        ownedWeapons: ownedWeaponsArr,
        equippedCharId: nextEquippedChar,
        equippedWeaponId: nextEquippedWeapon
      }
    };
  });

  // 管理員直接發放或回收指定玩家的 3D 角色模型（例如發送 kohaku_hanabi 給任意帳號）
  app.post('/v1/admin/players/:uid/world3d-grant', { preHandler: auth }, async (req: FastifyRequest, reply: FastifyReply) => {
    if (!requireAdminGuard(req, reply)) return;
    await ensureV15ExtensionTables(pool);
    const targetRaw = String((req.params as { uid?: string }).uid || '').trim();
    const body = (req.body || {}) as { charId?: string; action?: 'grant' | 'revoke' };
    const charId = String(body.charId || 'kohaku_hanabi').trim();
    if (!VALID_WORLD3D_CHARS.has(charId)) {
      return reply.code(400).send({ ok: false, error: '無效的 3D 角色代碼' });
    }
    const uRes = await pool.query<{ id: string }>(
      `SELECT id FROM users WHERE (firebase_uid = $1 OR id::text = $1 OR LOWER(COALESCE(email,'')) = LOWER($1)) AND deleted_at IS NULL LIMIT 1`,
      [targetRaw]
    );
    const targetUserId = uRes.rows[0]?.id;
    if (!targetUserId) {
      return reply.code(404).send({ ok: false, error: '找不到指定玩家帳號' });
    }
    await pool.query(`INSERT INTO user_world3d_state (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`, [targetUserId]);
    const wRes = await pool.query<{ owned_chars: string[] }>('SELECT owned_chars FROM user_world3d_state WHERE user_id = $1 LIMIT 1', [targetUserId]);
    const set = new Set<string>(Array.isArray(wRes.rows[0]?.owned_chars) ? wRes.rows[0].owned_chars : ['traveler_female', 'traveler_male']);
    if (body.action === 'revoke' && charId !== 'traveler_female' && charId !== 'traveler_male') {
      set.delete(charId);
    } else {
      set.add(charId);
    }
    const nextArr = Array.from(set);
    await pool.query('UPDATE user_world3d_state SET owned_chars = $2::jsonb, updated_at = now() WHERE user_id = $1', [targetUserId, JSON.stringify(nextArr)]);
    return { ok: true, ownedChars: nextArr };
  });
}
