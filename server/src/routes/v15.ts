import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { z } from 'zod';
import { applyCoinDeltaTx } from '../billing/coinLedger.js';
import type { createAuthenticateMiddleware } from '../middleware/authenticate.js';

export interface V15RoutesDeps {
  pool: pg.Pool;
  authMiddleware: ReturnType<typeof createAuthenticateMiddleware>;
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
  { id: 'review_postpone', name: '複習延期券', desc: '將今日未完複習順延一天且伴侶不生氣', currency: 'coins', price: 180 }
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
  const { pool, authMiddleware } = deps;
  const auth = authMiddleware.requireAuth({ allowTransitionFirebase: true });

  // 1. 取得雙貨幣餘額 + 伴侶狀態 + 每日目標 + 造型/道具商店目錄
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

  // 2. 更新伴侶狀態（模式切換、角色切換、語音語種、好感度增減、生氣解除、自訂角色資料）
  app.patch('/v1/v15/companion', { preHandler: auth }, async (req: FastifyRequest, reply: FastifyReply) => {
    const parsed = companionPatchSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ ok: false, error: '伴侶狀態格式不正確' });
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
            reason: `purchase_${kind}_${itemId}`,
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
}
