import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { z } from 'zod';
import {
  buildQuotaSnapshotPayloadFromRow,
  getTaiwanDateKeys,
  TIER_ORDER,
  type MembershipTier
} from '../ai/quotaEngine.js';
import { applyCoinDeltaTx } from '../billing/coinLedger.js';
import { formatTaiwanDateYmd } from '../billing/iapService.js';
import { canonicalizeCard, sanitizeJsonValue } from '../etl/normalizers.js';
import type { createAuthenticateMiddleware } from '../middleware/authenticate.js';

export interface StoreRoutesDeps {
  pool: pg.Pool;
  authMiddleware: ReturnType<typeof createAuthenticateMiddleware>;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const STREAK_SHIELD_COST = 80;
const STREAK_SHIELD_MAX = 3;

export interface CoinRedeemPack {
  id: string;
  name: string;
  costCoins: number;
  credits: { def_fill: number; article_gen: number; vision_ocr: number; fast_refine: number };
  trialDays: number;
  trialTier: MembershipTier | '';
  fullMembershipDays: number;
  fullMembershipTier: Exclude<MembershipTier, 'free'> | '';
  priceNtdValue?: number;
  frameId?: string;
  bannerId?: string;
  titleId?: string;
}

export const COIN_REDEEM_PACKS: Record<string, CoinRedeemPack> = {
  pack_trial_starter_7d: {
    id: 'pack_trial_starter_7d',
    name: '7 天 Starter 入門會員體驗卡',
    costCoins: 80,
    credits: { def_fill: 0, article_gen: 0, vision_ocr: 0, fast_refine: 0 },
    trialDays: 7,
    trialTier: 'supporter_30',
    fullMembershipDays: 0,
    fullMembershipTier: ''
  },
  redeem_starter_30d: {
    id: 'redeem_starter_30d',
    name: '30 天 Starter 入門會員',
    costCoins: 160,
    credits: { def_fill: 0, article_gen: 0, vision_ocr: 0, fast_refine: 0 },
    trialDays: 0,
    trialTier: '',
    fullMembershipDays: 30,
    fullMembershipTier: 'supporter_30',
    priceNtdValue: 39,
    frameId: 'supporter_warm_amber',
    bannerId: 'supporter_warm_horizon',
    titleId: 'supporter_coffee'
  },
  redeem_plus_30d: {
    id: 'redeem_plus_30d',
    name: '30 天 Plus 進階會員',
    costCoins: 400,
    credits: { def_fill: 0, article_gen: 0, vision_ocr: 0, fast_refine: 0 },
    trialDays: 0,
    trialTier: '',
    fullMembershipDays: 30,
    fullMembershipTier: 'supporter_90',
    priceNtdValue: 99,
    frameId: 'supporter_sapphire_aura',
    bannerId: 'supporter_aurora_palace',
    titleId: 'supporter_diamond'
  },
  redeem_pro_30d: {
    id: 'redeem_pro_30d',
    name: '30 天 Pro 專業會員',
    costCoins: 800,
    credits: { def_fill: 0, article_gen: 0, vision_ocr: 0, fast_refine: 0 },
    trialDays: 0,
    trialTier: '',
    fullMembershipDays: 30,
    fullMembershipTier: 'supporter_180',
    priceNtdValue: 199,
    frameId: 'supporter_celestial_crown',
    bannerId: 'supporter_imperial_aurora',
    titleId: 'supporter_crown'
  },
  redeem_teacher_30d: {
    id: 'redeem_teacher_30d',
    name: '30 天班級教師方案 (含50人共享)',
    costCoins: 1960,
    credits: { def_fill: 0, article_gen: 0, vision_ocr: 0, fast_refine: 0 },
    trialDays: 0,
    trialTier: '',
    fullMembershipDays: 30,
    fullMembershipTier: 'teacher_class',
    priceNtdValue: 490,
    frameId: 'supporter_celestial_crown',
    bannerId: 'supporter_imperial_aurora',
    titleId: 'supporter_crown'
  }
};

export const PAID_COSMETICS_CATALOG: Record<
  string,
  { type: 'frames' | 'banners' | 'titles'; id: string; name: string; coinPrice: number }
> = {
  'frames:paid_gold_dragon': { type: 'frames', id: 'paid_gold_dragon', name: '金龍聖環', coinPrice: 80 },
  'frames:paid_nebula_prism': { type: 'frames', id: 'paid_nebula_prism', name: '星雲稜鏡', coinPrice: 120 },
  'frames:paid_jade_emperor': { type: 'frames', id: 'paid_jade_emperor', name: '翡翠帝冠', coinPrice: 160 },
  'banners:paid_cyber_tokyo': { type: 'banners', id: 'paid_cyber_tokyo', name: '賽博東京夜', coinPrice: 100 },
  'banners:paid_golden_sanctuary': { type: 'banners', id: 'paid_golden_sanctuary', name: '黃金聖殿', coinPrice: 150 },
  'banners:paid_celestial_eclipse': { type: 'banners', id: 'paid_celestial_eclipse', name: '天穹日蝕', coinPrice: 200 },
  'titles:paid_vocab_tycoon': { type: 'titles', id: 'paid_vocab_tycoon', name: '詞彙大亨', coinPrice: 80 },
  'titles:paid_polyglot_legend': { type: 'titles', id: 'paid_polyglot_legend', name: '多語傳奇', coinPrice: 150 }
};

const createDeckSchema = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(2000).optional(),
  category: z.string().trim().max(80).optional(),
  targetLang: z.string().trim().max(24).optional(),
  nativeLang: z.string().trim().max(24).optional(),
  isPaid: z.boolean().optional(),
  priceCoins: z.number().int().min(0).max(10000).optional(),
  cards: z.array(z.record(z.string(), z.unknown())).min(1).max(3000)
});

function isUuidLike(s: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
}

export async function registerStoreRoutes(app: FastifyInstance, deps: StoreRoutesDeps) {
  const { pool, authMiddleware } = deps;
  const authOpts = { allowTransitionFirebase: true };

  // ==========================================================================
  // 1. Store Decks Catalog, Detail, Publish, Soft Delete, Reactions & Views
  // ==========================================================================

  app.get('/v1/store/decks', async (req: FastifyRequest) => {
    const query = (req.query || {}) as Record<string, unknown>;
    const search = String(query.q || '').trim().toLowerCase();
    const targetLang = String(query.targetLang || '').trim();
    const sort = String(query.sort || 'popular').trim();
    const limit = Math.min(100, Math.max(1, Number(query.limit || 40) || 40));
    const offset = Math.max(0, Number(query.offset || 0) || 0);

    const conditions: string[] = ['is_deleted = FALSE'];
    const params: unknown[] = [];

    if (search) {
      params.push(`%${search}%`);
      const idx = params.length;
      conditions.push(
        `(LOWER(title) LIKE $${idx} OR LOWER(description) LIKE $${idx} OR LOWER(category) LIKE $${idx} OR LOWER(author_name_snapshot) LIKE $${idx})`
      );
    }
    if (targetLang && targetLang !== 'all') {
      params.push(targetLang);
      conditions.push(`target_lang = $${params.length}`);
    }

    const orderBy =
      sort === 'newest'
        ? 'created_at DESC'
        : sort === 'likes'
          ? 'likes_count DESC, downloads_count DESC'
          : 'downloads_count DESC, likes_count DESC, created_at DESC';

    params.push(limit, offset);
    const limitIdx = params.length - 1;
    const offsetIdx = params.length;

    const res = await pool.query(
      `SELECT id, legacy_firestore_id, author_user_id, author_uid_snapshot, author_name_snapshot,
              author_avatar_snapshot, title, description, category, target_lang, native_lang,
              is_paid, price_coins, card_count, cards_preview_json,
              likes_count, favorites_count, downloads_count, views_count,
              monthly_views, monthly_downloads, stat_month_key, created_at, updated_at
       FROM store_decks
       WHERE ${conditions.join(' AND ')}
       ORDER BY ${orderBy}
       LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
      params
    );

    return {
      ok: true,
      decks: res.rows.map((d) => ({
        id: d.legacy_firestore_id || d.id,
        uuid: d.id,
        authorUserId: d.author_user_id,
        authorUid: d.author_uid_snapshot,
        authorName: d.author_name_snapshot,
        authorAvatar: d.author_avatar_snapshot,
        title: d.title,
        description: d.description,
        category: d.category,
        targetLang: d.target_lang,
        nativeLang: d.native_lang,
        isPaid: d.is_paid,
        price: d.price_coins,
        cardCount: d.card_count,
        cardsPreview: d.cards_preview_json,
        likesCount: d.likes_count,
        favoritesCount: d.favorites_count,
        downloadsCount: d.downloads_count,
        viewsCount: d.views_count,
        monthlyViews: d.monthly_views,
        monthlyDownloads: d.monthly_downloads,
        statMonthKey: d.stat_month_key,
        createdAt: new Date(d.created_at).getTime(),
        updatedAt: new Date(d.updated_at).getTime()
      }))
    };
  });

  app.get(
    '/v1/store/decks/:deckKey',
    { preHandler: authMiddleware.optionalAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const deckKey = String((req.params as { deckKey?: string }).deckKey || '').trim();
      if (!deckKey) return reply.code(400).send({ ok: false, error: '缺少字庫編號' });

      const deckRes = await pool.query(
        `SELECT * FROM store_decks
         WHERE (legacy_firestore_id = $1 OR ($2::boolean AND id::text = $1))
           AND is_deleted = FALSE
         LIMIT 1`,
        [deckKey, isUuidLike(deckKey)]
      );
      const d = deckRes.rows[0];
      if (!d) return reply.code(404).send({ ok: false, error: '找不到該商城字庫' });

      const userId = req.authUser?.userId || null;
      let isPurchased = !d.is_paid || d.price_coins === 0;
      let reactions: string[] = [];

      if (userId) {
        const [purchRes, reactRes] = await Promise.all([
          pool.query(
            `SELECT 1 FROM store_deck_purchases
             WHERE buyer_user_id = $1 AND (store_deck_id = $2 OR deck_key = $3)
             LIMIT 1`,
            [userId, d.id, d.legacy_firestore_id || d.id]
          ),
          pool.query<{ reaction_type: string }>(
            `SELECT reaction_type FROM store_deck_reactions WHERE store_deck_id = $1 AND user_id = $2`,
            [d.id, userId]
          )
        ]);
        if (
          req.authUser?.role === 'admin' ||
          d.author_user_id === userId ||
          (purchRes.rowCount || 0) > 0
        ) {
          isPurchased = true;
        }
        reactions = reactRes.rows.map((r) => r.reaction_type);
      }

      return reply.send({
        ok: true,
        deck: {
          id: d.legacy_firestore_id || d.id,
          uuid: d.id,
          authorUserId: d.author_user_id,
          authorUid: d.author_uid_snapshot,
          authorName: d.author_name_snapshot,
          authorAvatar: d.author_avatar_snapshot,
          title: d.title,
          description: d.description,
          category: d.category,
          targetLang: d.target_lang,
          nativeLang: d.native_lang,
          isPaid: d.is_paid,
          price: d.price_coins,
          cardCount: d.card_count,
          cardsPreview: d.cards_preview_json,
          cards: isPurchased ? d.cards_json : d.cards_preview_json,
          isUnlocked: isPurchased,
          reactions,
          likesCount: d.likes_count,
          favoritesCount: d.favorites_count,
          downloadsCount: d.downloads_count,
          viewsCount: d.views_count,
          createdAt: new Date(d.created_at).getTime()
        }
      });
    }
  );

  app.post(
    '/v1/store/decks',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const parsed = createDeckSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.code(400).send({ ok: false, error: '字庫上架資料格式無效' });
      }
      const userId = req.authUser!.userId;
      const d = parsed.data;
      const priceCoins = d.isPaid ? Math.max(1, d.priceCoins || 10) : 0;
      const canonicalCards = d.cards.map((raw, idx) => canonicalizeCard(raw, idx));
      const previewCards = canonicalCards.slice(0, 6);

      const profileRes = await pool.query<{ nickname: string; avatar_url: string }>(
        'SELECT nickname, avatar_url FROM user_profiles WHERE user_id = $1 LIMIT 1',
        [userId]
      );
      const authorName = profileRes.rows[0]?.nickname || '創作者';
      const authorAvatar = profileRes.rows[0]?.avatar_url || '';
      const { monthlyKey } = getTaiwanDateKeys();

      const ins = await pool.query<{ id: string }>(
        `INSERT INTO store_decks (
           author_user_id, author_uid_snapshot, author_name_snapshot, author_avatar_snapshot,
           title, description, category, target_lang, native_lang,
           is_paid, price_coins, card_count, cards_json, cards_preview_json, stat_month_key
         ) VALUES (
           $1, $2, $3, $4,
           $5, $6, $7, $8, $9,
           $10, $11, $12, $13::jsonb, $14::jsonb, $15
         )
         RETURNING id`,
        [
          userId,
          req.authUser!.firebaseUid || userId,
          authorName,
          authorAvatar,
          d.title,
          d.description || '',
          d.category || d.title,
          d.targetLang || 'en',
          d.nativeLang || 'zh-TW',
          priceCoins > 0,
          priceCoins,
          canonicalCards.length,
          JSON.stringify(sanitizeJsonValue(canonicalCards) || []),
          JSON.stringify(sanitizeJsonValue(previewCards) || []),
          monthlyKey
        ]
      );

      return reply.code(201).send({
        ok: true,
        deckId: ins.rows[0].id,
        cardCount: canonicalCards.length
      });
    }
  );

  // Author or admin soft-delete: buyer snapshots in store_deck_purchases survive permanently!
  app.delete(
    '/v1/store/decks/:deckKey',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const deckKey = String((req.params as { deckKey?: string }).deckKey || '').trim();
      const userId = req.authUser!.userId;
      const isAdmin = req.authUser!.role === 'admin';

      const deckRes = await pool.query<{ id: string; author_user_id: string | null }>(
        `SELECT id, author_user_id FROM store_decks
         WHERE (legacy_firestore_id = $1 OR ($2::boolean AND id::text = $1))
           AND is_deleted = FALSE
         LIMIT 1`,
        [deckKey, isUuidLike(deckKey)]
      );
      const deck = deckRes.rows[0];
      if (!deck) return reply.code(404).send({ ok: false, error: '找不到字庫' });
      if (!isAdmin && deck.author_user_id !== userId) {
        return reply.code(403).send({ ok: false, error: '僅限原作者或管理員可下架此字庫' });
      }

      await pool.query(
        `UPDATE store_decks SET is_deleted = TRUE, deleted_at = now(), updated_at = now() WHERE id = $1`,
        [deck.id]
      );
      return reply.send({ ok: true });
    }
  );

  app.post(
    '/v1/store/decks/:deckKey/react',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const deckKey = String((req.params as { deckKey?: string }).deckKey || '').trim();
      const body = (req.body || {}) as Record<string, unknown>;
      const type = String(body.type || '').trim();
      if (type !== 'like' && type !== 'favorite' && type !== 'download') {
        return reply.code(400).send({ ok: false, error: '無效的互動類型' });
      }
      const userId = req.authUser!.userId;

      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const dRes = await client.query<{ id: string }>(
          `SELECT id FROM store_decks
           WHERE (legacy_firestore_id = $1 OR ($2::boolean AND id::text = $1))
             AND is_deleted = FALSE
           FOR UPDATE`,
          [deckKey, isUuidLike(deckKey)]
        );
        const deck = dRes.rows[0];
        if (!deck) {
          await client.query('ROLLBACK');
          return reply.code(404).send({ ok: false, error: '找不到字庫' });
        }

        const existing = await client.query(
          `SELECT 1 FROM store_deck_reactions
           WHERE store_deck_id = $1 AND user_id = $2 AND reaction_type = $3`,
          [deck.id, userId, type]
        );

        let active = true;
        if (type === 'download') {
          await client.query(
            `INSERT INTO store_deck_reactions (store_deck_id, user_id, reaction_type)
             VALUES ($1, $2, 'download') ON CONFLICT DO NOTHING`,
            [deck.id, userId]
          );
          if ((existing.rowCount || 0) === 0) {
            const { monthlyKey } = getTaiwanDateKeys();
            await client.query(
              `UPDATE store_decks
               SET downloads_count = downloads_count + 1,
                   monthly_downloads = CASE WHEN stat_month_key = $2 THEN monthly_downloads + 1 ELSE 1 END,
                   stat_month_key = $2,
                   updated_at = now()
               WHERE id = $1`,
              [deck.id, monthlyKey]
            );
          }
        } else if ((existing.rowCount || 0) > 0) {
          active = false;
          await client.query(
            `DELETE FROM store_deck_reactions
             WHERE store_deck_id = $1 AND user_id = $2 AND reaction_type = $3`,
            [deck.id, userId, type]
          );
        } else {
          await client.query(
            `INSERT INTO store_deck_reactions (store_deck_id, user_id, reaction_type)
             VALUES ($1, $2, $3)`,
            [deck.id, userId, type]
          );
        }

        if (type === 'like' || type === 'favorite') {
          const cntRes = await client.query<{ cnt: string }>(
            `SELECT COUNT(*)::text AS cnt FROM store_deck_reactions
             WHERE store_deck_id = $1 AND reaction_type = $2`,
            [deck.id, type]
          );
          const nextCnt = Number(cntRes.rows[0]?.cnt || 0);
          if (type === 'like') {
            await client.query(`UPDATE store_decks SET likes_count = $2, updated_at = now() WHERE id = $1`, [
              deck.id,
              nextCnt
            ]);
          } else {
            await client.query(
              `UPDATE store_decks SET favorites_count = $2, updated_at = now() WHERE id = $1`,
              [deck.id, nextCnt]
            );
          }
        }

        await client.query('COMMIT');
        return reply.send({ ok: true, type, active });
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    }
  );

  app.post('/v1/store/decks/:deckKey/view', async (req: FastifyRequest, reply: FastifyReply) => {
    const deckKey = String((req.params as { deckKey?: string }).deckKey || '').trim();
    const { monthlyKey } = getTaiwanDateKeys();
    await pool.query(
      `UPDATE store_decks
       SET views_count = views_count + 1,
           monthly_views = CASE WHEN stat_month_key = $3 THEN monthly_views + 1 ELSE 1 END,
           stat_month_key = $3
       WHERE (legacy_firestore_id = $1 OR ($2::boolean AND id::text = $1))
         AND is_deleted = FALSE`,
      [deckKey, isUuidLike(deckKey), monthlyKey]
    );
    return reply.send({ ok: true });
  });

  // ==========================================================================
  // 2. Atomic Paid Deck Purchase (70% Author Royalty + Permanent Buyer Snapshot)
  // ==========================================================================

  const handleBuyDeck = async (req: FastifyRequest, reply: FastifyReply) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const rawDeckKey = String(body.deckId || '').trim();
    if (!rawDeckKey) {
      return reply.code(400).send({ error: '缺少商品字庫 ID' });
    }

    const buyerId = req.authUser!.userId;
    const isAdmin = req.authUser!.role === 'admin';
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const deckRes = await client.query<{
        id: string;
        legacy_firestore_id: string | null;
        author_user_id: string | null;
        author_uid_snapshot: string;
        price_coins: number;
        title: string;
        description: string;
        category: string;
        target_lang: string;
        native_lang: string;
        cards_json: unknown;
      }>(
        `SELECT id, legacy_firestore_id, author_user_id, author_uid_snapshot, price_coins,
                title, description, category, target_lang, native_lang, cards_json
         FROM store_decks
         WHERE (legacy_firestore_id = $1 OR ($2::boolean AND id::text = $1))
           AND is_deleted = FALSE
         LIMIT 1`,
        [rawDeckKey, isUuidLike(rawDeckKey)]
      );
      const deck = deckRes.rows[0];
      if (!deck) {
        await client.query('ROLLBACK');
        return reply.code(404).send({ error: '找不到該商城字庫' });
      }

      const canonicalKey = deck.legacy_firestore_id || deck.id;
      const authorId = deck.author_user_id;

      // Lock user rows in deterministic UUID order to guarantee zero deadlocks
      const userIdsToLock =
        authorId && authorId !== buyerId
          ? [buyerId, authorId].sort()
          : [buyerId];
      for (const lockUid of userIdsToLock) {
        await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [lockUid]);
      }

      const existingPurch = await client.query<{ id: string }>(
        `SELECT id FROM store_deck_purchases
         WHERE buyer_user_id = $1 AND (deck_key = $2 OR store_deck_id = $3)
         LIMIT 1`,
        [buyerId, canonicalKey, deck.id]
      );
      const buyerBalRes = await client.query<{ coins_balance: number }>(
        'SELECT coins_balance FROM users WHERE id = $1',
        [buyerId]
      );
      const currentCoins = buyerBalRes.rows[0]?.coins_balance ?? 0;

      if (existingPurch.rows[0]) {
        await client.query('COMMIT');
        return reply.send({
          success: true,
          alreadyPurchased: true,
          newCoins: currentCoins,
          message: '您已購買過此字庫，本次免費重新取得'
        });
      }

      const price = Math.max(0, Number(deck.price_coins) || 0);
      const effectiveCharge = isAdmin || authorId === buyerId ? 0 : price;
      const sellerEarnings = Math.floor(effectiveCharge * 0.7);

      let newBuyerCoins = currentCoins;
      if (effectiveCharge > 0) {
        const debitRes = await applyCoinDeltaTx(client, {
          userId: buyerId,
          delta: -effectiveCharge,
          reason: 'store_purchase_debit',
          refType: 'store_deck',
          refId: canonicalKey,
          idempotencyKey: `store:buy:${buyerId}:${canonicalKey}`,
          metadata: { deckId: deck.id, title: deck.title }
        });
        newBuyerCoins = debitRes.balanceAfter;
      }

      if (authorId && authorId !== buyerId && sellerEarnings > 0) {
        await applyCoinDeltaTx(client, {
          userId: authorId,
          delta: sellerEarnings,
          reason: 'store_royalty_credit',
          refType: 'store_deck_sale',
          refId: `${buyerId}:${canonicalKey}`,
          idempotencyKey: `store:royalty:${buyerId}:${canonicalKey}`,
          actorUserId: buyerId,
          metadata: { deckId: deck.id, title: deck.title, grossCoins: effectiveCharge }
        });
      }

      const snapshotPayload = {
        id: canonicalKey,
        title: deck.title,
        description: deck.description,
        category: deck.category,
        targetLang: deck.target_lang,
        nativeLang: deck.native_lang,
        cards: deck.cards_json
      };

      await client.query(
        `INSERT INTO store_deck_purchases (
           buyer_user_id, store_deck_id, deck_key, author_user_id, author_uid_snapshot,
           price_coins_paid, author_royalty_coins, deck_title_snapshot, deck_snapshot_json
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)
         ON CONFLICT (buyer_user_id, deck_key) DO NOTHING`,
        [
          buyerId,
          deck.id,
          canonicalKey,
          authorId,
          deck.author_uid_snapshot,
          effectiveCharge,
          sellerEarnings,
          deck.title,
          JSON.stringify(snapshotPayload)
        ]
      );

      await client.query('COMMIT');
      return reply.send({
        success: true,
        alreadyPurchased: false,
        newCoins: newBuyerCoins,
        charged: effectiveCharge,
        sellerEarnings,
        message: isAdmin ? '管理員特權：已免費解鎖此字庫' : `交易成功！扣除 ${effectiveCharge} 金幣`
      });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      const e = err as { statusCode?: number; message?: string };
      if (e.statusCode) {
        return reply.code(e.statusCode).send({ error: e.message || '購買失敗' });
      }
      throw err;
    } finally {
      client.release();
    }
  };

  app.post('/v1/store/buy-deck', { preHandler: authMiddleware.requireAuth(authOpts) }, handleBuyDeck);
  app.post('/v1/shop/buy-deck', { preHandler: authMiddleware.requireAuth(authOpts) }, handleBuyDeck);
  app.post('/buy-deck', { preHandler: authMiddleware.requireAuth(authOpts) }, handleBuyDeck);

  app.get(
    '/v1/store/purchases',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest) => {
      const res = await pool.query(
        `SELECT deck_key, store_deck_id, author_uid_snapshot, price_coins_paid,
                deck_title_snapshot, deck_snapshot_json, purchased_at
         FROM store_deck_purchases
         WHERE buyer_user_id = $1
         ORDER BY purchased_at DESC`,
        [req.authUser!.userId]
      );
      return {
        ok: true,
        purchases: res.rows.map((r) => ({
          deckKey: r.deck_key,
          storeDeckId: r.store_deck_id,
          authorUid: r.author_uid_snapshot,
          pricePaid: r.price_coins_paid,
          title: r.deck_title_snapshot,
          snapshot: r.deck_snapshot_json,
          purchasedAt: new Date(r.purchased_at).getTime()
        }))
      };
    }
  );

  // ==========================================================================
  // 3. Coin Redemption (7d Trial / 30d Tier / Credits)
  // ==========================================================================

  const handleRedeemCoins = async (req: FastifyRequest, reply: FastifyReply) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const packId = String(body.packId || '').trim();
    const pack = COIN_REDEEM_PACKS[packId];
    if (!pack) {
      return reply.code(400).send({ ok: false, error: '無效的兌換方案代碼' });
    }

    const userId = req.authUser!.userId;
    const isAdmin = req.authUser!.role === 'admin';
    const nowMs = Date.now();
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const uRes = await client.query<{ coins_balance: number }>(
        'SELECT coins_balance FROM users WHERE id = $1 FOR UPDATE',
        [userId]
      );
      let newCoins = uRes.rows[0]?.coins_balance ?? 0;

      const memRes = await client.query<{
        tier: string;
        expires_at: Date | null;
        total_donated_ntd: number;
      }>(
        'SELECT tier, expires_at, total_donated_ntd FROM user_memberships WHERE user_id = $1 FOR UPDATE',
        [userId]
      );
      const curMem = memRes.rows[0];

      if (pack.fullMembershipDays > 0 && pack.fullMembershipTier && !isAdmin && curMem) {
        const curExp = curMem.expires_at ? curMem.expires_at.getTime() : 0;
        if (curMem.tier !== 'free' && curExp > nowMs) {
          const curIdx = TIER_ORDER.indexOf(curMem.tier as MembershipTier);
          const targetIdx = TIER_ORDER.indexOf(pack.fullMembershipTier);
          if (curIdx >= targetIdx) {
            await client.query('ROLLBACK');
            return reply.code(409).send({
              ok: false,
              code: 'ACTIVE_HIGHER_OR_SAME_TIER',
              error: `目前已是有效會員（到期日：${formatTaiwanDateYmd(curExp)}），無需重複兌換同級或較低方案。`
            });
          }
        }
      }

      const effectiveCost = isAdmin ? 0 : pack.costCoins;
      if (effectiveCost > 0) {
        const debitRes = await applyCoinDeltaTx(client, {
          userId,
          delta: -effectiveCost,
          reason: 'coin_redeem_debit',
          refType: 'coin_pack',
          refId: pack.id,
          metadata: { packName: pack.name }
        });
        newCoins = debitRes.balanceAfter;
      }

      if (pack.fullMembershipDays > 0 && pack.fullMembershipTier) {
        const newExpiresAt = nowMs + pack.fullMembershipDays * DAY_MS;
        await client.query(
          `INSERT INTO user_memberships (
             user_id, tier, tier_price_ntd, billing_cycle, started_at, expires_at,
             total_donated_ntd, auto_downgraded_at, source, updated_at
           ) VALUES ($1, $2, $3, 'monthly', $4, $5, $6, NULL, 'coin_redeem', now())
           ON CONFLICT (user_id) DO UPDATE SET
             tier = EXCLUDED.tier,
             tier_price_ntd = EXCLUDED.tier_price_ntd,
             billing_cycle = 'monthly',
             started_at = EXCLUDED.started_at,
             expires_at = EXCLUDED.expires_at,
             auto_downgraded_at = NULL,
             source = 'coin_redeem',
             updated_at = now()`,
          [
            userId,
            pack.fullMembershipTier,
            pack.priceNtdValue || 0,
            new Date(nowMs),
            new Date(newExpiresAt),
            curMem?.total_donated_ntd || 0
          ]
        );

        await client.query(
          `INSERT INTO membership_history (
             user_id, tier, price_ntd, billing_cycle, started_at, expires_at, source, order_id
           ) VALUES ($1, $2, 0, 'monthly', $3, $4, 'coin_redeem', $5)`,
          [userId, pack.fullMembershipTier, new Date(nowMs), new Date(newExpiresAt), `coin_${pack.id}_${nowMs}`]
        );

        const cosRes = await client.query<{
          cosmetic_frame: string;
          cosmetic_banner: string;
          cosmetic_title: string;
        }>(
          `UPDATE user_profiles
           SET cosmetic_frame = COALESCE($2, cosmetic_frame),
               cosmetic_banner = COALESCE($3, cosmetic_banner),
               cosmetic_title = COALESCE($4, cosmetic_title),
               updated_at = now()
           WHERE user_id = $1
           RETURNING cosmetic_frame, cosmetic_banner, cosmetic_title`,
          [userId, pack.frameId || null, pack.bannerId || null, pack.titleId || null]
        );

        const quotaSnap = await buildQuotaSnapshotPayloadFromRow(client, userId, nowMs);
        await client.query('COMMIT');
        return reply.send({
          ok: true,
          packId: pack.id,
          packName: pack.name,
          newCoins,
          membership: {
            tier: pack.fullMembershipTier,
            tierPriceNtd: pack.priceNtdValue || 0,
            billingCycle: 'monthly',
            startedAt: nowMs,
            expiresAt: newExpiresAt,
            totalDonatedNtd: curMem?.total_donated_ntd || 0,
            source: 'coin_redeem'
          },
          cosmetics: cosRes.rows[0]
            ? {
                frame: cosRes.rows[0].cosmetic_frame,
                banner: cosRes.rows[0].cosmetic_banner,
                title: cosRes.rows[0].cosmetic_title
              }
            : null,
          quota: quotaSnap,
          message: `🎉 成功以金幣兌換「${pack.name}」！`
        });
      }

      // Trial card or AI credit boost
      await client.query('INSERT INTO user_ai_quotas (user_id) VALUES ($1) ON CONFLICT DO NOTHING', [userId]);
      const qRes = await client.query<{
        trial_tier: string;
        trial_expires_at: Date | null;
        credit_def_fill: number;
        credit_article_gen: number;
        credit_vision_ocr: number;
        credit_fast_refine: number;
      }>(
        `SELECT trial_tier, trial_expires_at,
                credit_def_fill, credit_article_gen, credit_vision_ocr, credit_fast_refine
         FROM user_ai_quotas WHERE user_id = $1 FOR UPDATE`,
        [userId]
      );
      const q = qRes.rows[0];
      const nextCredits = {
        def_fill: (q?.credit_def_fill || 0) + (pack.credits.def_fill || 0),
        article_gen: (q?.credit_article_gen || 0) + (pack.credits.article_gen || 0),
        vision_ocr: (q?.credit_vision_ocr || 0) + (pack.credits.vision_ocr || 0),
        fast_refine: (q?.credit_fast_refine || 0) + (pack.credits.fast_refine || 0)
      };

      let nextTrialTier = q?.trial_tier || 'free';
      let nextTrialExpMs = q?.trial_expires_at ? q.trial_expires_at.getTime() : 0;
      if (nextTrialExpMs <= nowMs) {
        nextTrialTier = 'free';
        nextTrialExpMs = 0;
      }
      if (pack.trialDays > 0 && pack.trialTier) {
        const base = nextTrialExpMs > nowMs ? nextTrialExpMs : nowMs;
        nextTrialTier = pack.trialTier;
        nextTrialExpMs = base + pack.trialDays * DAY_MS;
      }

      await client.query(
        `UPDATE user_ai_quotas
         SET trial_tier = $2,
             trial_expires_at = $3,
             credit_def_fill = $4,
             credit_article_gen = $5,
             credit_vision_ocr = $6,
             credit_fast_refine = $7,
             last_redeemed_at = now(),
             updated_at = now()
         WHERE user_id = $1`,
        [
          userId,
          nextTrialTier,
          nextTrialExpMs > 0 ? new Date(nextTrialExpMs) : null,
          nextCredits.def_fill,
          nextCredits.article_gen,
          nextCredits.vision_ocr,
          nextCredits.fast_refine
        ]
      );

      const quotaSnap = await buildQuotaSnapshotPayloadFromRow(client, userId, nowMs);
      await client.query('COMMIT');
      return reply.send({
        ok: true,
        packId: pack.id,
        packName: pack.name,
        newCoins,
        coinBoost: {
          trialTier: nextTrialTier,
          trialExpiresAt: nextTrialExpMs,
          credits: nextCredits,
          lastRedeemedAt: nowMs
        },
        quota: quotaSnap,
        message: `🎉 成功兌換「${pack.name}」！`
      });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      const e = err as { statusCode?: number; message?: string };
      if (e.statusCode) {
        return reply.code(e.statusCode).send({ ok: false, error: e.message || '兌換失敗' });
      }
      throw err;
    } finally {
      client.release();
    }
  };

  app.post('/v1/shop/redeem-coins', { preHandler: authMiddleware.requireAuth(authOpts) }, handleRedeemCoins);
  app.post('/membership/redeem-coins', { preHandler: authMiddleware.requireAuth(authOpts) }, handleRedeemCoins);

  // ==========================================================================
  // 4. Paid Cosmetics Shop
  // ==========================================================================

  const handleBuyCosmetic = async (req: FastifyRequest, reply: FastifyReply) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const type = String(body.type || '').trim();
    const id = String(body.id || '').trim();
    const catalogKey = `${type}:${id}`;
    const item = PAID_COSMETICS_CATALOG[catalogKey];
    if (!item) {
      return reply.code(404).send({ ok: false, error: '找不到該付費外觀商品' });
    }

    const userId = req.authUser!.userId;
    const isAdmin = req.authUser!.role === 'admin';
    const client = await pool.connect();

    try {
      await client.query('BEGIN');
      const uRes = await client.query<{ coins_balance: number }>(
        'SELECT coins_balance FROM users WHERE id = $1 FOR UPDATE',
        [userId]
      );
      let newCoins = uRes.rows[0]?.coins_balance ?? 0;

      const ownedRes = await client.query<{ cosmetic_id: string }>(
        'SELECT cosmetic_id FROM user_owned_cosmetics WHERE user_id = $1',
        [userId]
      );
      const ownedList = ownedRes.rows.map((r) => r.cosmetic_id);

      const profRes = await client.query<{
        cosmetic_frame: string;
        cosmetic_banner: string;
        cosmetic_title: string;
        unlocked_frames: string[];
        unlocked_banners: string[];
        unlocked_titles: string[];
      }>(
        `SELECT cosmetic_frame, cosmetic_banner, cosmetic_title,
                unlocked_frames, unlocked_banners, unlocked_titles
         FROM user_profiles WHERE user_id = $1 FOR UPDATE`,
        [userId]
      );
      const prof = profRes.rows[0];
      const cosmetics = {
        frame: prof?.cosmetic_frame || 'default',
        banner: prof?.cosmetic_banner || 'default',
        title: prof?.cosmetic_title || 'newcomer',
        unlockedFrames: Array.isArray(prof?.unlocked_frames) ? [...prof.unlocked_frames] : [],
        unlockedBanners: Array.isArray(prof?.unlocked_banners) ? [...prof.unlocked_banners] : [],
        unlockedTitles: Array.isArray(prof?.unlocked_titles) ? [...prof.unlocked_titles] : []
      };

      if (ownedList.includes(catalogKey)) {
        await client.query('COMMIT');
        return reply.send({
          ok: true,
          alreadyOwned: true,
          newCoins,
          purchasedCosmetics: ownedList,
          cosmetics,
          message: '您已擁有此限定外觀，已可直接裝備！'
        });
      }

      const cost = isAdmin ? 0 : item.coinPrice;
      if (cost > 0) {
        const debit = await applyCoinDeltaTx(client, {
          userId,
          delta: -cost,
          reason: 'cosmetic_debit',
          refType: 'cosmetic',
          refId: catalogKey,
          idempotencyKey: `cosmetic:${userId}:${catalogKey}`,
          metadata: { name: item.name }
        });
        newCoins = debit.balanceAfter;
      }

      await client.query(
        `INSERT INTO user_owned_cosmetics (user_id, cosmetic_id, source)
         VALUES ($1, $2, 'coin_shop') ON CONFLICT DO NOTHING`,
        [userId, catalogKey]
      );
      const nextOwned = Array.from(new Set([...ownedList, catalogKey]));

      if (item.type === 'frames') {
        if (!cosmetics.unlockedFrames.includes(item.id)) cosmetics.unlockedFrames.push(item.id);
        cosmetics.frame = item.id;
      } else if (item.type === 'banners') {
        if (!cosmetics.unlockedBanners.includes(item.id)) cosmetics.unlockedBanners.push(item.id);
        cosmetics.banner = item.id;
      } else {
        if (!cosmetics.unlockedTitles.includes(item.id)) cosmetics.unlockedTitles.push(item.id);
        cosmetics.title = item.id;
      }

      await client.query(
        `UPDATE user_profiles
         SET cosmetic_frame = $2,
             cosmetic_banner = $3,
             cosmetic_title = $4,
             unlocked_frames = $5::jsonb,
             unlocked_banners = $6::jsonb,
             unlocked_titles = $7::jsonb,
             updated_at = now()
         WHERE user_id = $1`,
        [
          userId,
          cosmetics.frame,
          cosmetics.banner,
          cosmetics.title,
          JSON.stringify(cosmetics.unlockedFrames),
          JSON.stringify(cosmetics.unlockedBanners),
          JSON.stringify(cosmetics.unlockedTitles)
        ]
      );

      await client.query('COMMIT');
      return reply.send({
        ok: true,
        alreadyOwned: false,
        type: item.type,
        id: item.id,
        newCoins,
        purchasedCosmetics: nextOwned,
        cosmetics,
        message: isAdmin
          ? `管理員特權：已免費解鎖並裝備「${item.name}」！`
          : `🎉 成功購買並裝備「${item.name}」！`
      });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      const e = err as { statusCode?: number; message?: string };
      if (e.statusCode) {
        return reply.code(e.statusCode).send({ ok: false, error: e.message || '購買失敗' });
      }
      throw err;
    } finally {
      client.release();
    }
  };

  app.post('/v1/shop/buy-cosmetic', { preHandler: authMiddleware.requireAuth(authOpts) }, handleBuyCosmetic);
  app.post('/cosmetics/buy', { preHandler: authMiddleware.requireAuth(authOpts) }, handleBuyCosmetic);

  // ==========================================================================
  // 5. Streak Freeze Shield Purchase
  // ==========================================================================

  const handleBuyShield = async (req: FastifyRequest, reply: FastifyReply) => {
    const userId = req.authUser!.userId;
    const isAdmin = req.authUser!.role === 'admin';
    const client = await pool.connect();

    try {
      await client.query('BEGIN');
      const uRes = await client.query<{ coins_balance: number }>(
        'SELECT coins_balance FROM users WHERE id = $1 FOR UPDATE',
        [userId]
      );
      let newCoins = uRes.rows[0]?.coins_balance ?? 0;

      const progRes = await client.query<{ streak_shields: number }>(
        'SELECT streak_shields FROM user_progression WHERE user_id = $1 FOR UPDATE',
        [userId]
      );
      const currentShields = Math.min(
        STREAK_SHIELD_MAX,
        Math.max(0, progRes.rows[0]?.streak_shields || 0)
      );
      if (currentShields >= STREAK_SHIELD_MAX) {
        await client.query('ROLLBACK');
        return reply
          .code(400)
          .send({ ok: false, error: `連勝冷凍護盾已達上限（最多 ${STREAK_SHIELD_MAX} 個）` });
      }

      const cost = isAdmin ? 0 : STREAK_SHIELD_COST;
      if (cost > 0) {
        const debit = await applyCoinDeltaTx(client, {
          userId,
          delta: -cost,
          reason: 'shield_debit',
          refType: 'streak_shield',
          refId: `${currentShields + 1}`,
          metadata: { shieldsBefore: currentShields }
        });
        newCoins = debit.balanceAfter;
      }

      const nextShields = currentShields + 1;
      await client.query(
        `UPDATE user_progression SET streak_shields = $2, updated_at = now() WHERE user_id = $1`,
        [userId, nextShields]
      );

      await client.query('COMMIT');
      return reply.send({
        ok: true,
        newCoins,
        streakShields: nextShields,
        message: `🛡️ 成功購買連勝冷凍護盾！（目前持有 ${nextShields}/${STREAK_SHIELD_MAX} 個）`
      });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      const e = err as { statusCode?: number; message?: string };
      if (e.statusCode) {
        return reply.code(e.statusCode).send({ ok: false, error: e.message || '購買失敗' });
      }
      throw err;
    } finally {
      client.release();
    }
  };

  app.post('/v1/shop/buy-shield', { preHandler: authMiddleware.requireAuth(authOpts) }, handleBuyShield);
  app.post('/shop/buy-shield', { preHandler: authMiddleware.requireAuth(authOpts) }, handleBuyShield);
}
