import crypto from 'node:crypto';
import type pg from 'pg';
import type { ServerConfig } from '../config/env.js';
import { TIER_ORDER, type MembershipTier } from '../ai/quotaEngine.js';
import { sanitizeJsonValue } from '../etl/normalizers.js';
import { applyCoinDeltaTx } from './coinLedger.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const ANDROID_PUBLISHER_BASE = 'https://androidpublisher.googleapis.com/androidpublisher/v3';
const APPLE_VERIFY_RECEIPT_PROD = 'https://buy.itunes.apple.com/verifyReceipt';
const APPLE_VERIFY_RECEIPT_SANDBOX = 'https://sandbox.itunes.apple.com/verifyReceipt';

export type CoinSkuItem = {
  sku: string;
  baseSku?: string;
  isPromo90?: boolean;
  kind: 'coins';
  priceNtd: number;
  coins: number;
  consumable: boolean;
  title: string;
};

export type MembershipSkuItem = {
  sku: string;
  baseSku?: string;
  isPromo90?: boolean;
  kind: 'membership';
  tier: Exclude<MembershipTier, 'free'>;
  cycle: 'monthly';
  days: number;
  priceNtd: number;
  consumable: boolean;
  frameId: string;
  bannerId: string;
  titleId: string;
  title: string;
};

export type BillingSkuItem = CoinSkuItem | MembershipSkuItem;

const BASE_BILLING_SKU_CATALOG: Record<string, BillingSkuItem> = {
  lzhcard_coins_120: {
    sku: 'lzhcard_coins_120',
    kind: 'coins',
    priceNtd: 30,
    coins: 120,
    consumable: true,
    title: '120 商店金幣包'
  },
  lzhcard_coins_360: {
    sku: 'lzhcard_coins_360',
    kind: 'coins',
    priceNtd: 90,
    coins: 360,
    consumable: true,
    title: '360 商店金幣包'
  },
  lzhcard_coins_720: {
    sku: 'lzhcard_coins_720',
    kind: 'coins',
    priceNtd: 180,
    coins: 720,
    consumable: true,
    title: '720 商店金幣包'
  },
  lzhcard_coins_1200: {
    sku: 'lzhcard_coins_1200',
    kind: 'coins',
    priceNtd: 300,
    coins: 1200,
    consumable: true,
    title: '1,200 商店金幣包'
  },
  lzhcard_mem_starter_30d: {
    sku: 'lzhcard_mem_starter_30d',
    kind: 'membership',
    tier: 'supporter_30',
    cycle: 'monthly',
    days: 30,
    priceNtd: 39,
    consumable: true,
    frameId: 'supporter_warm_amber',
    bannerId: 'supporter_warm_horizon',
    titleId: 'supporter_coffee',
    title: '入門方案 Starter (30天)'
  },
  lzhcard_mem_plus_30d: {
    sku: 'lzhcard_mem_plus_30d',
    kind: 'membership',
    tier: 'supporter_90',
    cycle: 'monthly',
    days: 30,
    priceNtd: 99,
    consumable: true,
    frameId: 'supporter_sapphire_aura',
    bannerId: 'supporter_aurora_palace',
    titleId: 'supporter_diamond',
    title: '進階方案 Plus (30天)'
  },
  lzhcard_mem_pro_30d: {
    sku: 'lzhcard_mem_pro_30d',
    kind: 'membership',
    tier: 'supporter_180',
    cycle: 'monthly',
    days: 30,
    priceNtd: 199,
    consumable: true,
    frameId: 'supporter_celestial_crown',
    bannerId: 'supporter_imperial_aurora',
    titleId: 'supporter_crown',
    title: '專業方案 Pro (30天)'
  },
  lzhcard_mem_teacher_30d: {
    sku: 'lzhcard_mem_teacher_30d',
    kind: 'membership',
    tier: 'teacher_class',
    cycle: 'monthly',
    days: 30,
    priceNtd: 490,
    consumable: true,
    frameId: 'supporter_celestial_crown',
    bannerId: 'supporter_imperial_aurora',
    titleId: 'supporter_crown',
    title: '班級教師方案 Teacher Class (30天)'
  }
};

// v15.5.0：自動為所有 8 組商品生成對應之「網紅首購 9 折專屬促銷 SKU (*_promo90)」
export const BILLING_SKU_CATALOG: Record<string, BillingSkuItem> = Object.values(BASE_BILLING_SKU_CATALOG).reduce(
  (acc, item) => {
    acc[item.sku] = item;
    const promoSku = `${item.sku}_promo90`;
    acc[promoSku] = {
      ...item,
      sku: promoSku,
      baseSku: item.sku,
      isPromo90: true,
      priceNtd: Math.max(1, Math.round(item.priceNtd * 0.9)),
      title: `${item.title}（網紅首購 9 折）`
    };
    return acc;
  },
  {} as Record<string, BillingSkuItem>
);

export const IOS_PRICE_NTD_BY_SKU: Record<string, number> = {
  lzhcard_coins_120: 33,
  lzhcard_coins_360: 99,
  lzhcard_coins_720: 198,
  lzhcard_coins_1200: 330,
  lzhcard_mem_starter_30d: 43,
  lzhcard_mem_plus_30d: 109,
  lzhcard_mem_pro_30d: 219,
  lzhcard_mem_teacher_30d: 539,
  lzhcard_coins_120_promo90: 30,
  lzhcard_coins_360_promo90: 89,
  lzhcard_coins_720_promo90: 178,
  lzhcard_coins_1200_promo90: 297,
  lzhcard_mem_starter_30d_promo90: 39,
  lzhcard_mem_plus_30d_promo90: 98,
  lzhcard_mem_pro_30d_promo90: 197,
  lzhcard_mem_teacher_30d_promo90: 485
};

export function getSkuPriceNtd(skuId: string, platform = 'android'): number {
  const meta = BILLING_SKU_CATALOG[skuId];
  if (!meta) return 0;
  if (String(platform || '').toLowerCase() === 'ios') {
    return IOS_PRICE_NTD_BY_SKU[skuId] ?? Math.round(meta.priceNtd * 1.1);
  }
  return meta.priceNtd;
}

export function formatTaiwanDateYmd(tsMs: number): string {
  const d = new Date(Number(tsMs) + 8 * 60 * 60 * 1000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function sha256Hex(input: string): string {
  return crypto.createHash('sha256').update(String(input || '')).digest('hex');
}

export function buildSafeTxDocId(platform: 'android' | 'ios' | 'web', rawTxId: string): string {
  const cleanRaw = String(rawTxId || '').trim();
  const hashOrRaw = cleanRaw.length > 96 ? sha256Hex(cleanRaw) : cleanRaw;
  return `${platform}_${hashOrRaw}`.replace(/[^a-zA-Z0-9_.-]/g, '_').slice(0, 120);
}

// ============================================================================
// 1. Atomic Idempotent Purchase Grant + Refund Clawback (PostgreSQL SSOT)
// ============================================================================

export async function grantVerifiedPurchasePg(
  pool: pg.Pool,
  params: {
    userId: string;
    productId: string;
    transactionId: string;
    platform: 'android' | 'ios' | 'web';
    externalOrderId?: string;
    purchaseTokenHash?: string;
    packageOrBundleId?: string;
    environment?: string;
    purchaseDateMs?: number;
    skipActiveTierCheck?: boolean;
    paidAmountNtdOverride?: number;
    referralDiscountApplied?: boolean;
    rawPayload?: Record<string, unknown>;
  }
) {
  const skuMeta = BILLING_SKU_CATALOG[params.productId];
  if (!skuMeta) {
    return { ok: false as const, status: 400, code: 'UNKNOWN_SKU', error: `無效的商品代碼 (${params.productId})` };
  }

  const cleanTx = String(params.transactionId || '').trim();
  if (!cleanTx) {
    return { ok: false as const, status: 400, code: 'MISSING_TX', error: '缺少有效交易編號 (transactionId)' };
  }

  const safeTxDocId = buildSafeTxDocId(params.platform, cleanTx);
  const safeOrderId = params.externalOrderId
    ? String(params.externalOrderId).replace(/[^a-zA-Z0-9_.-]/g, '_').slice(0, 120)
    : safeTxDocId;
  const nowMs = Date.now();
  const baseSkuId = skuMeta.baseSku || skuMeta.sku;
  const listPriceNtd = getSkuPriceNtd(baseSkuId, params.platform);
  const effectivePriceNtd =
    typeof params.paidAmountNtdOverride === 'number' && params.paidAmountNtdOverride > 0
      ? Math.round(params.paidAmountNtdOverride)
      : getSkuPriceNtd(params.productId, params.platform);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const userRes = await client.query<{
      id: string;
      firebase_uid: string | null;
      role: string;
      coins_balance: number;
      is_banned: boolean;
      ban_reason: string;
    }>(
      `SELECT id, firebase_uid, role, coins_balance, is_banned, ban_reason
       FROM users WHERE id = $1 AND deleted_at IS NULL FOR UPDATE`,
      [params.userId]
    );
    const user = userRes.rows[0];
    if (!user) {
      await client.query('ROLLBACK');
      return { ok: false as const, status: 404, code: 'USER_NOT_FOUND', error: '找不到使用者雲端資料' };
    }
    if (user.is_banned) {
      await client.query('ROLLBACK');
      return {
        ok: false as const,
        status: 403,
        code: 'ACCOUNT_BANNED',
        error: `此帳號已被封鎖（原因：${user.ban_reason || '違反規範'}），無法進行購買入帳。`
      };
    }

    const memRes = await client.query<{
      tier: string;
      tier_price_ntd: number;
      billing_cycle: string;
      started_at: Date | null;
      expires_at: Date | null;
      total_donated_ntd: number;
    }>(`SELECT tier, tier_price_ntd, billing_cycle, started_at, expires_at, total_donated_ntd FROM user_memberships WHERE user_id = $1 FOR UPDATE`, [
      params.userId
    ]);
    const currentMem = memRes.rows[0] || null;

    // Check existing processed transaction (by tx_doc_id OR platform+external_order_id)
    const dupRes = await client.query<{
      id: string;
      user_id: string | null;
      tx_doc_id: string;
      verification_status: string;
    }>(
      `SELECT id, user_id, tx_doc_id, verification_status
       FROM iap_transactions
       WHERE tx_doc_id = $1
          OR (platform = $2 AND external_order_id IS NOT NULL AND external_order_id = $3)
       LIMIT 1`,
      [safeTxDocId, params.platform, safeOrderId]
    );

    if (dupRes.rows[0]) {
      const existingTx = dupRes.rows[0];
      if (existingTx.user_id && existingTx.user_id !== params.userId) {
        await client.query('ROLLBACK');
        return {
          ok: false as const,
          status: 409,
          code: 'TX_OWNED_BY_OTHER_ACCOUNT',
          error: '此購買憑證已綁定於其他帳號，無法重複入帳。'
        };
      }
      if (existingTx.verification_status === 'refunded' || existingTx.verification_status === 'revoked') {
        await client.query('ROLLBACK');
        return {
          ok: false as const,
          status: 403,
          code: 'TX_REFUNDED',
          error: '此筆購買交易已退款或撤銷，無法再次驗證入帳。'
        };
      }

      const histRes = await client.query(
        `SELECT tier, price_ntd, billing_cycle, started_at, expires_at, source, order_id
         FROM membership_history WHERE user_id = $1 ORDER BY created_at DESC LIMIT 20`,
        [params.userId]
      );
      await client.query('COMMIT');
      return {
        ok: true as const,
        status: 200,
        alreadyProcessed: true,
        transactionId: existingTx.tx_doc_id,
        orderId: safeOrderId,
        kind: skuMeta.kind,
        productId: params.productId,
        coins: user.coins_balance,
        membership: currentMem
          ? {
              tier: currentMem.tier,
              tierPriceNtd: currentMem.tier_price_ntd,
              billingCycle: currentMem.billing_cycle,
              startedAt: currentMem.started_at ? currentMem.started_at.getTime() : 0,
              expiresAt: currentMem.expires_at ? currentMem.expires_at.getTime() : 0,
              totalDonatedNtd: currentMem.total_donated_ntd
            }
          : null,
        membershipHistory: histRes.rows.map((h) => ({
          tier: h.tier,
          priceNtd: h.price_ntd,
          billingCycle: h.billing_cycle,
          startedAt: h.started_at ? new Date(h.started_at).getTime() : 0,
          expiresAt: h.expires_at ? new Date(h.expires_at).getTime() : 0,
          source: h.source,
          orderId: h.order_id
        })),
        message: '此訂單已完成驗證與發放，不會重複入帳。'
      };
    }

    const isAdminUser = user.role === 'admin';
    if (skuMeta.kind === 'membership' && !isAdminUser && !params.skipActiveTierCheck && currentMem) {
      const curExpMs = currentMem.expires_at ? currentMem.expires_at.getTime() : 0;
      if (currentMem.tier !== 'free' && curExpMs > nowMs) {
        const curIdx = TIER_ORDER.indexOf(currentMem.tier as MembershipTier);
        const targetIdx = TIER_ORDER.indexOf(skuMeta.tier);
        if (curIdx >= targetIdx) {
          await client.query('ROLLBACK');
          return {
            ok: false as const,
            status: 409,
            code: 'ACTIVE_HIGHER_OR_SAME_TIER',
            expiresAt: curExpMs,
            error: `目前已是有效會員（到期日：${formatTaiwanDateYmd(curExpMs)}），無需重複購買同級或較低方案。`
          };
        }
      }
    }

    // v15.5.0：檢查網紅歸因與首購 9 折資格（Web 直接折價；iOS/Android 若走原價 SKU 則自動發放等值 +11% 金幣／+3 天會員）
    let attrRow: {
      link_id: string;
      code_snapshot: string;
      discount_percent: number;
      commission_rate: string;
      first_membership_discount_used_at: Date | null;
      first_topup_discount_used_at: Date | null;
    } | null = null;
    try {
      await client.query('SAVEPOINT sp_ref_check');
      const aRes = await client.query<{
        link_id: string;
        code_snapshot: string;
        discount_percent: number;
        commission_rate: string;
        first_membership_discount_used_at: Date | null;
        first_topup_discount_used_at: Date | null;
      }>(
        `SELECT a.link_id, a.code_snapshot, l.discount_percent, l.commission_rate,
                a.first_membership_discount_used_at, a.first_topup_discount_used_at
         FROM influencer_attributions a
         JOIN influencer_links l ON l.id = a.link_id
         WHERE a.user_id = $1
         FOR UPDATE OF a`,
        [params.userId]
      );
      attrRow = aRes.rows[0] || null;
      await client.query('RELEASE SAVEPOINT sp_ref_check');
    } catch {
      await client.query('ROLLBACK TO SAVEPOINT sp_ref_check').catch(() => {});
      attrRow = null;
    }

    const firstDiscountEligible = Boolean(
      attrRow &&
        ((skuMeta.kind === 'membership' && !attrRow.first_membership_discount_used_at) ||
          (skuMeta.kind === 'coins' && !attrRow.first_topup_discount_used_at))
    );
    const isDirectPriceDiscount = Boolean(skuMeta.isPromo90 || params.referralDiscountApplied || effectivePriceNtd < listPriceNtd);
    const applyEquivalentBonus = Boolean(
      firstDiscountEligible && !isDirectPriceDiscount && (params.platform === 'ios' || params.platform === 'android')
    );
    const firstDiscountConsumed = Boolean(firstDiscountEligible && (isDirectPriceDiscount || applyEquivalentBonus));

    const bonusCoins = skuMeta.kind === 'coins' && applyEquivalentBonus ? Math.max(1, Math.ceil(skuMeta.coins / 9)) : 0;
    const totalCoinsToGrant = skuMeta.kind === 'coins' ? skuMeta.coins + bonusCoins : 0;
    const bonusDays = skuMeta.kind === 'membership' && applyEquivalentBonus ? 3 : 0;
    const totalMembershipDays = skuMeta.kind === 'membership' ? skuMeta.days + bonusDays : 0;
    const bonusEquivalentNote = applyEquivalentBonus
      ? (skuMeta.kind === 'coins' ? `首購9折等值加贈 +${bonusCoins} 金幣` : `首購9折等值加贈 +${bonusDays} 天會員`)
      : '';

    await client.query(
      `INSERT INTO iap_transactions (
         user_id, firebase_uid_snapshot, platform, tx_doc_id,
         external_transaction_id, external_order_id, purchase_token_hash,
         package_or_bundle_id, product_id, kind, price_ntd, coins_granted,
         tier_granted, environment, verification_status, raw_payload, processed_at
       ) VALUES (
         $1, $2, $3, $4,
         $5, $6, $7,
         $8, $9, $10, $11, $12,
         $13, $14, 'verified', $15::jsonb, now()
       )`,
      [
        params.userId,
        user.firebase_uid || '',
        params.platform,
        safeTxDocId,
        cleanTx,
        safeOrderId,
        params.purchaseTokenHash || null,
        params.packageOrBundleId || '',
        params.productId,
        skuMeta.kind,
        effectivePriceNtd,
        totalCoinsToGrant,
        skuMeta.kind === 'membership' ? skuMeta.tier : '',
        params.environment || 'Production',
        JSON.stringify(
          sanitizeJsonValue({
            ...(params.rawPayload || {}),
            referralCode: attrRow?.code_snapshot || '',
            firstDiscountConsumed,
            bonusEquivalentNote
          }) || {}
        )
      ]
    );

    let nextCoins = user.coins_balance;
    let nextMembershipPayload: Record<string, unknown> | null = currentMem
      ? {
          tier: currentMem.tier,
          tierPriceNtd: currentMem.tier_price_ntd,
          billingCycle: currentMem.billing_cycle,
          startedAt: currentMem.started_at ? currentMem.started_at.getTime() : 0,
          expiresAt: currentMem.expires_at ? currentMem.expires_at.getTime() : 0,
          totalDonatedNtd: currentMem.total_donated_ntd
        }
      : { tier: 'free', tierPriceNtd: 0, billingCycle: 'monthly', startedAt: 0, expiresAt: 0, totalDonatedNtd: 0 };
    let nextCosmetics: Record<string, unknown> | null = null;

    if (skuMeta.kind === 'coins') {
      const ledgerRes = await applyCoinDeltaTx(client, {
        userId: params.userId,
        delta: totalCoinsToGrant,
        reason: 'iap_grant',
        refType: 'iap_transaction',
        refId: safeTxDocId,
        idempotencyKey: `iap:grant:${safeTxDocId}`,
        metadata: {
          productId: params.productId,
          platform: params.platform,
          priceNtd: effectivePriceNtd,
          bonusCoins,
          referralCode: attrRow?.code_snapshot || ''
        }
      });
      nextCoins = ledgerRes.balanceAfter;
    } else {
      const durationMs = totalMembershipDays * DAY_MS;
      const baseStart =
        params.purchaseDateMs && params.purchaseDateMs > 0 ? params.purchaseDateMs : nowMs;
      const newExpiresAt = Math.max(nowMs + 60_000, baseStart + durationMs);
      const totalDonated = (currentMem?.total_donated_ntd || 0) + effectivePriceNtd;
      const sourceLabel =
        params.platform === 'ios'
          ? 'apple_app_store'
          : params.platform === 'web'
            ? 'web_checkout'
            : 'google_play';

      await client.query(
        `INSERT INTO user_memberships (
           user_id, tier, tier_price_ntd, billing_cycle, started_at, expires_at,
           total_donated_ntd, auto_downgraded_at, source, last_order_id, updated_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, NULL, $8, $9, now())
         ON CONFLICT (user_id) DO UPDATE SET
           tier = EXCLUDED.tier,
           tier_price_ntd = EXCLUDED.tier_price_ntd,
           billing_cycle = EXCLUDED.billing_cycle,
           started_at = EXCLUDED.started_at,
           expires_at = EXCLUDED.expires_at,
           total_donated_ntd = EXCLUDED.total_donated_ntd,
           auto_downgraded_at = NULL,
           source = EXCLUDED.source,
           last_order_id = EXCLUDED.last_order_id,
           updated_at = now()`,
        [
          params.userId,
          skuMeta.tier,
          effectivePriceNtd,
          skuMeta.cycle,
          new Date(baseStart),
          new Date(newExpiresAt),
          totalDonated,
          sourceLabel,
          safeTxDocId
        ]
      );

      await client.query(
        `INSERT INTO membership_history (
           user_id, tier, price_ntd, billing_cycle, started_at, expires_at, source, order_id
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          params.userId,
          skuMeta.tier,
          effectivePriceNtd,
          skuMeta.cycle,
          new Date(baseStart),
          new Date(newExpiresAt),
          sourceLabel,
          safeTxDocId
        ]
      );

      const cosRes = await client.query<{
        cosmetic_frame: string;
        cosmetic_banner: string;
        cosmetic_title: string;
      }>(
        `UPDATE user_profiles
         SET cosmetic_frame = $2,
             cosmetic_banner = $3,
             cosmetic_title = $4,
             updated_at = now()
         WHERE user_id = $1
         RETURNING cosmetic_frame, cosmetic_banner, cosmetic_title`,
        [params.userId, skuMeta.frameId, skuMeta.bannerId, skuMeta.titleId]
      );
      if (cosRes.rows[0]) {
        nextCosmetics = {
          frame: cosRes.rows[0].cosmetic_frame,
          banner: cosRes.rows[0].cosmetic_banner,
          title: cosRes.rows[0].cosmetic_title
        };
      }

      nextMembershipPayload = {
        tier: skuMeta.tier,
        tierPriceNtd: effectivePriceNtd,
        billingCycle: skuMeta.cycle,
        startedAt: baseStart,
        expiresAt: newExpiresAt,
        totalDonatedNtd: totalDonated,
        lastOrderId: safeTxDocId
      };
    }

    // v15.5.0：寫入網紅收益歸因事件（含首購與後續所有複購）並標記首購 9 折已核銷
    if (attrRow && effectivePriceNtd > 0) {
      try {
        await client.query('SAVEPOINT sp_ref_rev');
        const storeFeeRate = params.platform === 'web' ? 0.03 : 0.15;
        const discountNtd = Math.max(0, listPriceNtd - effectivePriceNtd);
        const netRevenueNtd = Math.max(0, Math.round(effectivePriceNtd * (1 - storeFeeRate)));
        const commRate = Math.max(0, Math.min(100, Number(attrRow.commission_rate) || 0));
        const estCommNtd = Math.max(0, Math.round((netRevenueNtd * commRate) / 100));

        await client.query(
          `INSERT INTO influencer_revenue_events (
             link_id, code_snapshot, user_id, tx_doc_id, platform, product_id, kind,
             list_price_ntd, gross_amount_ntd, discount_ntd, store_fee_rate, net_revenue_ntd,
             commission_rate_snapshot, estimated_commission_ntd,
             is_first_discount_applied, bonus_equivalent_note
           ) VALUES (
             $1, $2, $3, $4, $5, $6, $7,
             $8, $9, $10, $11, $12,
             $13, $14, $15, $16
           )
           ON CONFLICT (tx_doc_id) DO NOTHING`,
          [
            attrRow.link_id,
            attrRow.code_snapshot,
            params.userId,
            safeTxDocId,
            params.platform,
            params.productId,
            skuMeta.kind,
            listPriceNtd,
            effectivePriceNtd,
            discountNtd,
            storeFeeRate,
            netRevenueNtd,
            commRate,
            estCommNtd,
            firstDiscountConsumed,
            bonusEquivalentNote
          ]
        );

        if (firstDiscountConsumed) {
          if (skuMeta.kind === 'membership') {
            await client.query(
              `UPDATE influencer_attributions
               SET first_membership_discount_used_at = COALESCE(first_membership_discount_used_at, now()),
                   first_membership_tx_id = COALESCE(first_membership_tx_id, $2)
               WHERE user_id = $1`,
              [params.userId, safeTxDocId]
            );
          } else {
            await client.query(
              `UPDATE influencer_attributions
               SET first_topup_discount_used_at = COALESCE(first_topup_discount_used_at, now()),
                   first_topup_tx_id = COALESCE(first_topup_tx_id, $2)
               WHERE user_id = $1`,
              [params.userId, safeTxDocId]
            );
          }
        }
        await client.query('RELEASE SAVEPOINT sp_ref_rev');
      } catch {
        await client.query('ROLLBACK TO SAVEPOINT sp_ref_rev').catch(() => {});
      }
    }

    const histRes = await client.query(
      `SELECT tier, price_ntd, billing_cycle, started_at, expires_at, source, order_id
       FROM membership_history WHERE user_id = $1 ORDER BY created_at DESC LIMIT 20`,
      [params.userId]
    );

    await client.query('COMMIT');

    return {
      ok: true as const,
      status: 200,
      alreadyProcessed: false,
      transactionId: safeTxDocId,
      orderId: safeOrderId,
      kind: skuMeta.kind,
      productId: params.productId,
      coins: nextCoins,
      membership: nextMembershipPayload,
      membershipHistory: histRes.rows.map((h) => ({
        tier: h.tier,
        priceNtd: h.price_ntd,
        billingCycle: h.billing_cycle,
        startedAt: h.started_at ? new Date(h.started_at).getTime() : 0,
        expiresAt: h.expires_at ? new Date(h.expires_at).getTime() : 0,
        source: h.source,
        orderId: h.order_id
      })),
      cosmetics: nextCosmetics,
      referralBonusNote: bonusEquivalentNote,
      message:
        skuMeta.kind === 'coins'
          ? `🎉 儲值成功！已發放 ${totalCoinsToGrant} 金幣${bonusCoins > 0 ? `（含首購優惠加贈 +${bonusCoins}）` : ''}`
          : `🎉 購買驗證成功！已開通「${skuMeta.title}」${bonusDays > 0 ? `（含首購優惠加贈 +${bonusDays} 天）` : ''}`
    };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function processRefundClawbackPg(
  pool: pg.Pool,
  params: {
    externalTransactionId: string;
    platform?: string;
    reason?: string;
    rawEvent?: Record<string, unknown>;
  }
) {
  const txKey = String(params.externalTransactionId || '').trim();
  if (!txKey) {
    return { ok: false as const, status: 400, error: 'Missing external transaction identifier' };
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const txRes = await client.query<{
      id: string;
      user_id: string | null;
      platform: string;
      tx_doc_id: string;
      kind: string;
      coins_granted: number;
      tier_granted: string;
      verification_status: string;
    }>(
      `SELECT id, user_id, platform, tx_doc_id, kind, coins_granted, tier_granted, verification_status
       FROM iap_transactions
       WHERE (external_transaction_id = $1 OR external_order_id = $1 OR tx_doc_id = $1)
         AND ($2::text = '' OR platform = $2)
       FOR UPDATE`,
      [txKey, params.platform || '',]
    );

    const tx = txRes.rows[0];
    if (!tx) {
      await client.query('ROLLBACK');
      return { ok: false as const, status: 404, error: 'Transaction not found' };
    }

    if (tx.verification_status === 'refunded' || tx.verification_status === 'revoked') {
      await client.query('COMMIT');
      return { ok: true as const, alreadyRefunded: true, txDocId: tx.tx_doc_id };
    }

    await client.query(
      `UPDATE iap_transactions
       SET verification_status = 'refunded',
           refunded_at = now(),
           raw_payload = raw_payload || $2::jsonb
       WHERE id = $1`,
      [
        tx.id,
        JSON.stringify(sanitizeJsonValue({ refundEvent: params.rawEvent || {}, refundReason: params.reason || '' }) || {})
      ]
    );

    let clawedBackCoins = 0;
    let membershipRevoked = false;

    if (tx.user_id) {
      if (tx.kind === 'coins' && tx.coins_granted > 0) {
        const clawRes = await applyCoinDeltaTx(client, {
          userId: tx.user_id,
          delta: -tx.coins_granted,
          reason: 'iap_refund_clawback',
          refType: 'iap_refund',
          refId: tx.tx_doc_id,
          idempotencyKey: `iap:refund:${tx.tx_doc_id}`,
          clampToZeroOnDebit: true,
          metadata: { platform: tx.platform, reason: params.reason || 'refund' }
        });
        clawedBackCoins = Math.abs(clawRes.actualDelta);
      } else if (tx.kind === 'membership') {
        const upd = await client.query(
          `UPDATE user_memberships
           SET tier = 'free',
               tier_price_ntd = 0,
               expires_at = now(),
               auto_downgraded_at = now(),
               source = 'refund_revoked',
               updated_at = now()
           WHERE user_id = $1 AND last_order_id = $2`,
          [tx.user_id, tx.tx_doc_id]
        );
        membershipRevoked = (upd.rowCount || 0) > 0;
      }
    }

    // 同步標記網紅歸因收益為已退款，避免計算分潤時灌水
    try {
      await client.query('SAVEPOINT sp_ref_refund');
      await client.query(
        `UPDATE influencer_revenue_events
         SET is_refunded = TRUE, refunded_at = now()
         WHERE tx_doc_id = $1`,
        [tx.tx_doc_id]
      );
      await client.query('RELEASE SAVEPOINT sp_ref_refund');
    } catch {
      await client.query('ROLLBACK TO SAVEPOINT sp_ref_refund').catch(() => {});
    }

    await client.query('COMMIT');
    return {
      ok: true as const,
      alreadyRefunded: false,
      txDocId: tx.tx_doc_id,
      clawedBackCoins,
      membershipRevoked
    };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

// ============================================================================
// 2. External Receipt & Payment Gateway Verifiers (Play / Apple / Stripe)
// ============================================================================

let playAccessTokenCache: { token: string; expiresAtSec: number } = { token: '', expiresAtSec: 0 };

function parseServiceAccount(raw: string): {
  client_email?: string;
  private_key?: string;
  token_uri?: string;
} | null {
  const clean = String(raw || '').trim();
  if (!clean) return null;
  try {
    return JSON.parse(clean) as { client_email?: string; private_key?: string; token_uri?: string };
  } catch {
    return null;
  }
}

async function getGooglePlayAccessToken(config: ServerConfig): Promise<string> {
  const sa = parseServiceAccount(config.billing.googlePlayServiceAccountJson);
  if (!sa?.client_email || !sa?.private_key) {
    throw Object.assign(
      new Error('伺服器尚未設定 GOOGLE_PLAY_SERVICE_ACCOUNT_JSON，無法驗證 Google Play 收據。'),
      { statusCode: 503, code: 'PLAY_BILLING_NOT_CONFIGURED' }
    );
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (playAccessTokenCache.token && playAccessTokenCache.expiresAtSec > nowSec + 60) {
    return playAccessTokenCache.token;
  }

  const headerB64 = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
  const payloadB64 = Buffer.from(
    JSON.stringify({
      iss: sa.client_email,
      sub: sa.client_email,
      aud: sa.token_uri || 'https://oauth2.googleapis.com/token',
      scope: 'https://www.googleapis.com/auth/androidpublisher',
      iat: nowSec,
      exp: nowSec + 3600
    })
  ).toString('base64url');

  const signingInput = `${headerB64}.${payloadB64}`;
  const sig = crypto.sign('RSA-SHA256', Buffer.from(signingInput), sa.private_key).toString('base64url');
  const assertion = `${signingInput}.${sig}`;

  const tokenRes = await fetch(sa.token_uri || 'https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion
    })
  });
  if (!tokenRes.ok) {
    throw Object.assign(new Error(`Google Play OAuth2 failed (${tokenRes.status})`), {
      statusCode: 502,
      code: 'PLAY_AUTH_ERROR'
    });
  }
  const tokenJson = (await tokenRes.json()) as { access_token?: string; expires_in?: number };
  if (!tokenJson.access_token) {
    throw Object.assign(new Error('Google Play OAuth2 returned empty access token'), {
      statusCode: 502,
      code: 'PLAY_AUTH_ERROR'
    });
  }
  playAccessTokenCache = {
    token: tokenJson.access_token,
    expiresAtSec: nowSec + (Number(tokenJson.expires_in) || 3500)
  };
  return tokenJson.access_token;
}

export async function verifyGooglePlayReceipt(
  config: ServerConfig,
  params: { packageName: string; productId: string; purchaseToken: string }
) {
  const token = await getGooglePlayAccessToken(config);
  const url = `${ANDROID_PUBLISHER_BASE}/applications/${encodeURIComponent(params.packageName)}/purchases/products/${encodeURIComponent(params.productId)}/tokens/${encodeURIComponent(params.purchaseToken)}`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    return {
      ok: false as const,
      status: 400,
      code: 'PLAY_RECEIPT_INVALID',
      error: `Google Play 商品收據驗證失敗 (${res.status}): ${txt.slice(0, 120)}`
    };
  }
  const prodData = (await res.json()) as {
    purchaseState?: number;
    orderId?: string;
    consumptionState?: number;
    acknowledgementState?: number;
  };
  if (Number(prodData.purchaseState) !== 0) {
    return {
      ok: false as const,
      status: 400,
      code: 'PLAY_PURCHASE_NOT_COMPLETED',
      error: `此 Google Play 交易尚未完成或已取消 (state=${prodData.purchaseState})`
    };
  }
  return {
    ok: true as const,
    orderId: String(prodData.orderId || '').trim(),
    raw: prodData as Record<string, unknown>
  };
}

export async function consumeOrAckGooglePlayPurchase(
  config: ServerConfig,
  params: { packageName: string; productId: string; purchaseToken: string; consumable: boolean }
): Promise<void> {
  try {
    const token = await getGooglePlayAccessToken(config);
    const action = params.consumable ? 'consume' : 'acknowledge';
    await fetch(
      `${ANDROID_PUBLISHER_BASE}/applications/${encodeURIComponent(params.packageName)}/purchases/products/${encodeURIComponent(params.productId)}/tokens/${encodeURIComponent(params.purchaseToken)}:${action}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: '{}'
      }
    );
  } catch {
    // Non-fatal: DB already recorded purchase atomically
  }
}

export interface VerifiedAppleTransaction {
  productId: string;
  transactionId: string;
  originalTransactionId: string;
  purchaseDateMs: number;
  environment: string;
}

// Apple Root CA - G3 (SHA-256 hex, lowercase without colons)
export const APPLE_ROOT_CA_G3_SHA256 =
  '63343abfb89a6a03ebb57e9b3f5fa7be7c4f5c756f3017b3a8c488c3653e9179';

function normalizeCertFingerprint(fp: string): string {
  return String(fp || '')
    .replace(/:/g, '')
    .trim()
    .toLowerCase();
}

export function verifyAppleStoreKit2Jws(
  jwsToken: string,
  expectedBundleId: string,
  options: { trustedRootFingerprints?: string[]; nowMs?: number } = {}
): { ok: true; transactions: VerifiedAppleTransaction[] } | { ok: false; error: string } {
  const parts = String(jwsToken || '').trim().split('.');
  if (parts.length !== 3) {
    return { ok: false, error: 'Apple JWS 格式錯誤' };
  }
  let header: { alg?: string; x5c?: string[] };
  let payload: Record<string, unknown>;
  try {
    header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')) as {
      alg?: string;
      x5c?: string[];
    };
    payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as Record<
      string,
      unknown
    >;
  } catch {
    return { ok: false, error: '無法解析 Apple JWS 內容' };
  }

  if (header?.alg !== 'ES256' || !Array.isArray(header.x5c) || header.x5c.length < 2) {
    return { ok: false, error: 'Apple JWS 缺少有效的 ES256 x5c 憑證鏈' };
  }

  try {
    const nowMs = options.nowMs ?? Date.now();
    const certs = header.x5c.map((derB64) => new crypto.X509Certificate(Buffer.from(derB64, 'base64')));
    for (let i = 0; i < certs.length; i += 1) {
      const c = certs[i];
      if (nowMs < Date.parse(c.validFrom) || nowMs > Date.parse(c.validTo)) {
        return { ok: false, error: 'Apple JWS 憑證已過期或尚未生效' };
      }
      if (i < certs.length - 1 && !c.verify(certs[i + 1].publicKey)) {
        return { ok: false, error: 'Apple JWS x5c 憑證鏈簽章驗證失敗' };
      }
    }

    const rootCert = certs[certs.length - 1];
    if (!rootCert.verify(rootCert.publicKey)) {
      return { ok: false, error: 'Apple JWS 根憑證自我簽章驗證失敗' };
    }
    const allowedRoots = (
      options.trustedRootFingerprints && options.trustedRootFingerprints.length > 0
        ? options.trustedRootFingerprints
        : [APPLE_ROOT_CA_G3_SHA256]
    ).map(normalizeCertFingerprint);
    const rootFingerprint = normalizeCertFingerprint(rootCert.fingerprint256);
    if (!allowedRoots.includes(rootFingerprint)) {
      return { ok: false, error: 'Apple JWS 根憑證非受信任的 Apple Root CA' };
    }

    const sigValid = crypto.verify(
      'sha256',
      Buffer.from(`${parts[0]}.${parts[1]}`),
      { key: certs[0].publicKey, dsaEncoding: 'ieee-p1363' },
      Buffer.from(parts[2], 'base64url')
    );
    if (!sigValid) {
      return { ok: false, error: 'Apple JWS 簽章驗證失敗' };
    }
  } catch (err) {
    return {
      ok: false,
      error: `Apple JWS 憑證驗證失敗: ${err instanceof Error ? err.message : String(err)}`
    };
  }

  if (expectedBundleId && payload.bundleId && payload.bundleId !== expectedBundleId) {
    return { ok: false, error: 'Apple 購買憑證 Bundle ID 不符' };
  }
  if (payload.revocationDate) {
    return { ok: false, error: '此 Apple 交易已退款或撤銷' };
  }

  const txId = String(payload.transactionId || payload.originalTransactionId || '').trim();
  const pid = String(payload.productId || '').trim();
  if (!txId || !pid) {
    return { ok: false, error: 'Apple JWS 缺少 transactionId 或 productId' };
  }

  return {
    ok: true,
    transactions: [
      {
        productId: pid,
        transactionId: txId,
        originalTransactionId: String(payload.originalTransactionId || '').trim(),
        purchaseDateMs: Number(payload.purchaseDate) || Date.now(),
        environment: String(payload.environment || 'Production')
      }
    ]
  };
}

export async function verifyAppleReceiptLegacy(
  receiptData: string,
  sharedSecret: string,
  expectedBundleId: string
): Promise<
  | { ok: true; transactions: VerifiedAppleTransaction[] }
  | { ok: false; status: number; error: string }
> {
  const reqBody: Record<string, unknown> = {
    'receipt-data': receiptData,
    'exclude-old-transactions': true
  };
  if (sharedSecret) reqBody.password = sharedSecret;

  const postVerify = async (endpoint: string) => {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(reqBody)
    });
    if (!res.ok) throw new Error(`Apple verifyReceipt HTTP ${res.status}`);
    return (await res.json()) as {
      status?: number;
      receipt?: { bundle_id?: string; in_app?: Array<Record<string, unknown>> };
      latest_receipt_info?: Array<Record<string, unknown>>;
    };
  };

  let data = await postVerify(APPLE_VERIFY_RECEIPT_PROD);
  let environment = 'Production';
  if (Number(data?.status) === 21007) {
    data = await postVerify(APPLE_VERIFY_RECEIPT_SANDBOX);
    environment = 'Sandbox';
  }
  if (!data || Number(data.status) !== 0) {
    return {
      ok: false,
      status: 400,
      error: `Apple 收據驗證失敗 (status=${data?.status ?? 'unknown'})`
    };
  }

  const bundleId = String(data.receipt?.bundle_id || '').trim();
  if (expectedBundleId && bundleId && bundleId !== expectedBundleId) {
    return { ok: false, status: 403, error: 'Apple 收據 Bundle ID 與應用程式不符' };
  }

  const inAppList = [
    ...(Array.isArray(data.latest_receipt_info) ? data.latest_receipt_info : []),
    ...(Array.isArray(data.receipt?.in_app) ? data.receipt.in_app : [])
  ];

  const validTxs: VerifiedAppleTransaction[] = [];
  const seen = new Set<string>();
  for (const item of inAppList) {
    if (!item || item.cancellation_date_ms || item.cancellation_date) continue;
    const pid = String(item.product_id || '').trim();
    const txId = String(item.transaction_id || item.original_transaction_id || '').trim();
    if (!pid || !txId || !BILLING_SKU_CATALOG[pid] || seen.has(txId)) continue;
    seen.add(txId);
    validTxs.push({
      productId: pid,
      transactionId: txId,
      originalTransactionId: String(item.original_transaction_id || '').trim(),
      purchaseDateMs: Number(item.purchase_date_ms) || Date.now(),
      environment
    });
  }

  if (validTxs.length === 0) {
    return { ok: false, status: 400, error: 'Apple 收據中找不到對應的商品交易項目' };
  }
  return { ok: true, transactions: validTxs };
}

export function verifyStripeWebhookSignature(
  rawBody: Buffer,
  signatureHeader: string,
  webhookSecret: string,
  nowSec = Math.floor(Date.now() / 1000)
): boolean {
  if (!webhookSecret || !signatureHeader) return false;
  let timestampStr = '';
  const v1Sigs: string[] = [];
  for (const part of signatureHeader.split(',')) {
    const [k, v] = part.split('=');
    if (k === 't' && v) timestampStr = v.trim();
    if (k === 'v1' && v) v1Sigs.push(v.trim().toLowerCase());
  }
  const tsSec = Number(timestampStr);
  if (!timestampStr || !Number.isFinite(tsSec) || Math.abs(nowSec - tsSec) > 300 || v1Sigs.length === 0) {
    return false;
  }

  const signedPayload = `${timestampStr}.${rawBody.toString('utf8')}`;
  const expectedBuf = Buffer.from(
    crypto.createHmac('sha256', webhookSecret).update(signedPayload).digest('hex'),
    'hex'
  );
  for (const candidateHex of v1Sigs) {
    const candBuf = Buffer.from(candidateHex, 'hex');
    if (candBuf.length === expectedBuf.length && crypto.timingSafeEqual(expectedBuf, candBuf)) {
      return true;
    }
  }
  return false;
}

export function verifyWebCheckoutHmac(
  secret: string,
  userId: string,
  productId: string,
  transactionId: string,
  providedHex: string
): boolean {
  if (!secret || !providedHex) return false;
  const expectedBuf = Buffer.from(
    crypto.createHmac('sha256', secret).update(`${userId}:${productId}:${transactionId}`).digest('hex'),
    'hex'
  );
  const providedBuf = Buffer.from(String(providedHex).trim().toLowerCase(), 'hex');
  if (expectedBuf.length !== providedBuf.length || expectedBuf.length === 0) return false;
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}
