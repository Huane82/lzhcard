import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type pg from 'pg';
import type { ServerConfig } from '../config/env.js';
import {
  BILLING_SKU_CATALOG,
  consumeOrAckGooglePlayPurchase,
  getSkuPriceNtd,
  grantVerifiedPurchasePg,
  processRefundClawbackPg,
  sha256Hex,
  verifyAppleReceiptLegacy,
  verifyAppleStoreKit2Jws,
  verifyGooglePlayReceipt,
  verifyStripeWebhookSignature,
  verifyWebCheckoutHmac,
  type VerifiedAppleTransaction
} from '../billing/iapService.js';
import type { createAuthenticateMiddleware } from '../middleware/authenticate.js';
import { getUserReferralDiscountState } from './referrals.js';

export interface BillingRoutesDeps {
  pool: pg.Pool;
  config: ServerConfig;
  authMiddleware: ReturnType<typeof createAuthenticateMiddleware>;
}

declare module 'fastify' {
  interface FastifyRequest {
    rawBody?: Buffer;
  }
}

function resolveAllowedReturnUrl(rawUrl: unknown, config: ServerConfig): string {
  const fallback = config.appPublicUrl || 'https://flashcards-5f514.web.app';
  const candidate = String(rawUrl || '').trim().split('#')[0];
  if (!candidate) return fallback;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return fallback;
    if (config.allowedCorsOrigins.includes(parsed.origin)) {
      return `${parsed.origin}${parsed.pathname}${parsed.search}`;
    }
    try {
      const appOrigin = new URL(fallback).origin;
      if (parsed.origin === appOrigin) {
        return `${parsed.origin}${parsed.pathname}${parsed.search}`;
      }
    } catch {
      // ignore
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export async function registerBillingRoutes(app: FastifyInstance, deps: BillingRoutesDeps) {
  const { pool, config, authMiddleware } = deps;
  const authOpts = { allowTransitionFirebase: true };

  // 1. SKU Catalog
  app.get('/v1/billing/catalog', async (req: FastifyRequest) => {
    const platform = String((req.query as { platform?: string })?.platform || 'android').toLowerCase();
    return {
      ok: true,
      items: Object.values(BILLING_SKU_CATALOG).map((item) => ({
        sku: item.sku,
        kind: item.kind,
        title: item.title,
        priceNtd: getSkuPriceNtd(item.sku, platform),
        coins: item.kind === 'coins' ? item.coins : 0,
        tier: item.kind === 'membership' ? item.tier : '',
        days: item.kind === 'membership' ? item.days : 0
      }))
    };
  });

  // 2. Android Google Play Receipt Verification
  const handleVerifyAndroid = async (req: FastifyRequest, reply: FastifyReply) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const productId = String(body.productId || '').trim();
    const purchaseToken = String(body.purchaseToken || '').trim();
    const clientOrderId = String(body.orderId || '').trim();
    const packageName = String(
      body.packageName || config.billing.googlePlayPackageName || 'com.lzhcard.app'
    ).trim();

    if (!BILLING_SKU_CATALOG[productId]) {
      return reply.code(400).send({ ok: false, error: '無效的商品代碼 (Unknown SKU)' });
    }
    const expectedPkg = config.billing.googlePlayPackageName || 'com.lzhcard.app';
    if (packageName !== expectedPkg) {
      return reply.code(403).send({ ok: false, error: '套件名稱與應用程式不相符' });
    }
    if (purchaseToken.length < 12) {
      return reply
        .code(400)
        .send({ ok: false, error: '缺少有效的 Google Play 購買憑證 (purchaseToken)' });
    }

    let playVerify;
    try {
      playVerify = await verifyGooglePlayReceipt(config, { packageName, productId, purchaseToken });
    } catch (err) {
      const e = err as { statusCode?: number; code?: string; message?: string };
      return reply.code(e.statusCode || 503).send({
        ok: false,
        code: e.code || 'PLAY_AUTH_ERROR',
        error: e.message || 'Google Play 驗證服務暫時無法使用'
      });
    }

    if (!playVerify.ok) {
      return reply
        .code(playVerify.status)
        .send({ ok: false, code: playVerify.code, error: playVerify.error });
    }

    const tokenHash = sha256Hex(purchaseToken);
    const rawOrderId = playVerify.orderId || clientOrderId || `tok_${tokenHash.slice(0, 32)}`;
    const grantRes = await grantVerifiedPurchasePg(pool, {
      userId: req.authUser!.userId,
      productId,
      transactionId: rawOrderId,
      platform: 'android',
      externalOrderId: rawOrderId,
      purchaseTokenHash: tokenHash,
      packageOrBundleId: packageName,
      environment: 'Production',
      rawPayload: playVerify.raw
    });

    if (!grantRes.ok) {
      return reply.code(grantRes.status).send(grantRes);
    }

    if (!grantRes.alreadyProcessed) {
      await consumeOrAckGooglePlayPurchase(config, {
        packageName,
        productId,
        purchaseToken,
        consumable: Boolean(BILLING_SKU_CATALOG[productId].consumable)
      });
    }

    return reply.send(grantRes);
  };

  app.post(
    '/v1/billing/verify/android',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    handleVerifyAndroid
  );
  app.post(
    '/api/verify-purchase/android',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    handleVerifyAndroid
  );
  app.post(
    '/billing/verify-purchase',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    handleVerifyAndroid
  );

  // 3. iOS Apple App Store StoreKit 2 JWS & Legacy verifyReceipt
  const handleVerifyIos = async (req: FastifyRequest, reply: FastifyReply) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const productId = String(body.productId || '').trim();
    const transactionId = String(body.transactionId || '').trim();
    const receipt = String(
      body.receipt || body.appStoreReceipt || body.jwsRepresentation || ''
    ).trim();
    const isRestore = Boolean(body.restore);
    const expectedBundleId = config.billing.appleBundleId || 'com.lzhcard.app';

    if (!receipt && !transactionId) {
      return reply
        .code(400)
        .send({ ok: false, error: '缺少 Apple StoreKit 購買收據 (receipt) 或交易編號' });
    }

    let verifiedTxs: VerifiedAppleTransaction[] = [];
    if (receipt && receipt.split('.').length === 3 && receipt.startsWith('eyJ')) {
      const jwsRes = verifyAppleStoreKit2Jws(receipt, expectedBundleId);
      if (!jwsRes.ok) {
        return reply.code(400).send({ ok: false, error: jwsRes.error });
      }
      verifiedTxs = jwsRes.transactions;
    } else if (receipt) {
      if (!config.billing.appleSharedSecret) {
        return reply.code(503).send({
          ok: false,
          code: 'APPLE_SECRET_NOT_CONFIGURED',
          error: '伺服器尚未設定 APPLE_SHARED_SECRET，無法向 Apple verifyReceipt 進行收據驗證。'
        });
      }
      const legacyRes = await verifyAppleReceiptLegacy(
        receipt,
        config.billing.appleSharedSecret,
        expectedBundleId
      );
      if (!legacyRes.ok) {
        return reply.code(legacyRes.status).send({ ok: false, error: legacyRes.error });
      }
      verifiedTxs = legacyRes.transactions;
    } else {
      return reply.code(400).send({ ok: false, error: '缺少可驗證的 Apple 收據資料' });
    }

    if (productId && !isRestore) {
      if (!BILLING_SKU_CATALOG[productId]) {
        return reply.code(400).send({ ok: false, error: '無效的商品代碼 (Unknown SKU)' });
      }
      const filtered = verifiedTxs.filter(
        (tx) =>
          tx.productId === productId &&
          (!transactionId ||
            tx.transactionId === transactionId ||
            tx.originalTransactionId === transactionId)
      );
      if (filtered.length === 0) {
        return reply.code(400).send({ ok: false, error: 'Apple 收據中找不到與指定商品相符的有效交易' });
      }
      verifiedTxs = [filtered[0]];
    }

    let lastGrant: Record<string, unknown> | null = null;
    let restoredCount = 0;

    for (const tx of verifiedTxs) {
      if (!BILLING_SKU_CATALOG[tx.productId]) continue;
      const grantRes = await grantVerifiedPurchasePg(pool, {
        userId: req.authUser!.userId,
        productId: tx.productId,
        transactionId: tx.transactionId,
        platform: 'ios',
        externalOrderId: tx.originalTransactionId || tx.transactionId,
        packageOrBundleId: expectedBundleId,
        environment: tx.environment,
        purchaseDateMs: tx.purchaseDateMs,
        skipActiveTierCheck: isRestore
      });
      if (grantRes.ok) {
        lastGrant = grantRes;
        if (!grantRes.alreadyProcessed) restoredCount += 1;
      } else if (!isRestore) {
        return reply.code(grantRes.status).send(grantRes);
      }
    }

    if (!lastGrant) {
      return reply.code(400).send({ ok: false, error: '找不到可核銷的 App Store 商品交易' });
    }

    return reply.send({ ...lastGrant, restoredCount });
  };

  app.post('/v1/billing/verify/ios', { preHandler: authMiddleware.requireAuth(authOpts) }, handleVerifyIos);
  app.post('/api/verify-purchase/ios', { preHandler: authMiddleware.requireAuth(authOpts) }, handleVerifyIos);

  // 4. Web Stripe Checkout & Verification
  const handleWebCheckout = async (req: FastifyRequest, reply: FastifyReply) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const productId = String(body.productId || '').trim();
    const skuMeta = BILLING_SKU_CATALOG[productId];
    if (!skuMeta) {
      return reply.code(400).send({ ok: false, error: '無效的商品代碼 (Unknown SKU)' });
    }

    if (!config.billing.stripeSecretKey) {
      return reply.code(503).send({
        ok: false,
        code: 'WEB_CHECKOUT_MAINTENANCE',
        error: '網頁版線上金流維護中，請使用 Android 或 iOS App 內購儲值，或於商店以金幣兌換會員方案'
      });
    }

    const returnUrl = resolveAllowedReturnUrl(body.returnUrl, config);
    const sep = returnUrl.includes('?') ? '&' : '?';
    const userId = req.authUser!.userId;

    // v15.5.0：若用戶透過網紅優惠連結登入且該類別尚未用過首購 9 折，Stripe 直接以 9 折建立結帳工作階段
    const refState = await getUserReferralDiscountState(pool, userId);
    const eligibleForDiscount = Boolean(
      refState &&
        !skuMeta.isPromo90 &&
        ((skuMeta.kind === 'membership' && refState.membershipFirstDiscountAvailable) ||
          (skuMeta.kind === 'coins' && refState.topupFirstDiscountAvailable))
    );
    const discountPct = eligibleForDiscount ? (refState?.discountPercent || 10) : 0;
    const chargedNtd = eligibleForDiscount
      ? Math.max(1, Math.round((skuMeta.priceNtd * (100 - discountPct)) / 100))
      : skuMeta.priceNtd;
    const displayTitle = eligibleForDiscount
      ? `${skuMeta.title}（${refState?.influencerName || '網紅'} 專屬首購 ${100 - discountPct} 折）`
      : skuMeta.title;

    const params = new URLSearchParams({
      mode: 'payment',
      'line_items[0][price_data][currency]': 'twd',
      'line_items[0][price_data][product_data][name]': displayTitle,
      'line_items[0][price_data][unit_amount]': String(chargedNtd * 100),
      'line_items[0][quantity]': '1',
      success_url: `${returnUrl}${sep}web_checkout=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${returnUrl}${sep}web_checkout=cancel`,
      'metadata[userId]': userId,
      'metadata[uid]': req.authUser!.firebaseUid || userId,
      'metadata[productId]': productId,
      'metadata[chargedNtd]': String(chargedNtd),
      'metadata[discountApplied]': eligibleForDiscount ? '1' : '0',
      'metadata[referralCode]': refState?.code || ''
    });

    const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.billing.stripeSecretKey}`,
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: params
    });
    const session = (await stripeRes.json()) as { id?: string; url?: string; error?: { message?: string } };
    if (!stripeRes.ok || !session.url) {
      return reply.code(502).send({
        ok: false,
        code: 'STRIPE_CHECKOUT_ERROR',
        error: session.error?.message || '建立網頁結帳失敗'
      });
    }

    return reply.send({ ok: true, checkoutUrl: session.url, sessionId: session.id });
  };

  app.post('/v1/billing/web-checkout', { preHandler: authMiddleware.requireAuth(authOpts) }, handleWebCheckout);
  app.post('/api/payment/web-checkout', { preHandler: authMiddleware.requireAuth(authOpts) }, handleWebCheckout);

  const handleVerifyWeb = async (req: FastifyRequest, reply: FastifyReply) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const sessionId = String(body.sessionId || '').trim();
    const userId = req.authUser!.userId;
    const firebaseUid = req.authUser!.firebaseUid || '';

    if (sessionId && config.billing.stripeSecretKey) {
      const sRes = await fetch(
        `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`,
        { headers: { Authorization: `Bearer ${config.billing.stripeSecretKey}` } }
      );
      if (!sRes.ok) {
        return reply.code(400).send({ ok: false, error: '無法查詢網頁結帳訂單狀態' });
      }
      const session = (await sRes.json()) as {
        id?: string;
        payment_status?: string;
        payment_intent?: string;
        currency?: string;
        amount_total?: number;
        metadata?: {
          userId?: string;
          uid?: string;
          productId?: string;
          chargedNtd?: string;
          discountApplied?: string;
        };
      };
      if (session.payment_status !== 'paid') {
        return reply.code(402).send({ ok: false, error: '此網頁訂單尚未完成付款' });
      }
      const metaUserId = String(session.metadata?.userId || '').trim();
      const metaUid = String(session.metadata?.uid || '').trim();
      if (metaUserId && metaUserId !== userId) {
        return reply.code(403).send({ ok: false, error: '訂單所屬帳號與目前登入者不符' });
      }
      if (!metaUserId && metaUid && metaUid !== userId && metaUid !== firebaseUid) {
        return reply.code(403).send({ ok: false, error: '訂單所屬帳號與目前登入者不符' });
      }
      const metaProductId = String(session.metadata?.productId || '').trim();
      const skuMeta = BILLING_SKU_CATALOG[metaProductId];
      if (!skuMeta) {
        return reply.code(400).send({ ok: false, error: '訂單商品代碼無效' });
      }
      const discountApplied = session.metadata?.discountApplied === '1';
      const minExpectedNtd = discountApplied
        ? Math.max(1, Math.round(skuMeta.priceNtd * 0.5))
        : skuMeta.priceNtd;
      if (
        (session.currency && session.currency.toLowerCase() !== 'twd') ||
        (typeof session.amount_total === 'number' && session.amount_total < minExpectedNtd * 100)
      ) {
        return reply.code(400).send({ ok: false, error: '網頁結帳實付金額與商品價格不符' });
      }
      const paidNtd = typeof session.amount_total === 'number'
        ? Math.round(session.amount_total / 100)
        : (Number(session.metadata?.chargedNtd) || skuMeta.priceNtd);
      const grantRes = await grantVerifiedPurchasePg(pool, {
        userId,
        productId: metaProductId,
        transactionId: session.payment_intent || session.id || sessionId,
        platform: 'web',
        externalOrderId: session.id || sessionId,
        environment: 'WebStripe',
        paidAmountNtdOverride: paidNtd,
        referralDiscountApplied: discountApplied
      });
      return reply.code(grantRes.status).send(grantRes);
    }

    const productId = String(body.productId || '').trim();
    const transactionId = String(body.transactionId || '').trim();
    const signature = String(body.signature || '').trim();
    const hmacValid =
      verifyWebCheckoutHmac(config.billing.webCheckoutSecret, userId, productId, transactionId, signature) ||
      (firebaseUid
        ? verifyWebCheckoutHmac(
            config.billing.webCheckoutSecret,
            firebaseUid,
            productId,
            transactionId,
            signature
          )
        : false);

    if (!config.billing.webCheckoutSecret || !productId || !transactionId || !signature) {
      return reply
        .code(503)
        .send({ ok: false, error: '網頁版線上金流尚未設定完成或缺少有效驗簽憑證' });
    }
    if (!hmacValid) {
      return reply.code(403).send({ ok: false, error: '網頁交易簽章驗證失敗' });
    }

    const grantRes = await grantVerifiedPurchasePg(pool, {
      userId,
      productId,
      transactionId,
      platform: 'web',
      externalOrderId: transactionId,
      environment: 'WebHmac'
    });
    return reply.code(grantRes.status).send(grantRes);
  };

  app.post('/v1/billing/verify/web', { preHandler: authMiddleware.requireAuth(authOpts) }, handleVerifyWeb);
  app.post('/api/verify-purchase/web', { preHandler: authMiddleware.requireAuth(authOpts) }, handleVerifyWeb);

  // 5. Stripe Webhook (Refund & Dispute Clawback with Stripe-Signature HMAC verification)
  app.post('/v1/billing/webhooks/stripe', async (req: FastifyRequest, reply: FastifyReply) => {
    if (!config.billing.stripeWebhookSecret) {
      return reply.code(503).send({ ok: false, error: 'Stripe webhook secret not configured' });
    }
    const sigHeader = String(req.headers['stripe-signature'] || '').trim();
    const rawBuf = req.rawBody || Buffer.from(JSON.stringify(req.body || {}));
    if (!verifyStripeWebhookSignature(rawBuf, sigHeader, config.billing.stripeWebhookSecret)) {
      return reply.code(400).send({ ok: false, error: 'Invalid Stripe webhook signature' });
    }

    const event = (req.body || {}) as {
      type?: string;
      data?: { object?: { payment_intent?: string; id?: string; reason?: string } };
    };
    const evType = String(event.type || '');
    if (evType === 'charge.refunded' || evType === 'charge.dispute.created') {
      const obj = event.data?.object || {};
      const txId = String(obj.payment_intent || obj.id || '').trim();
      if (txId) {
        const res = await processRefundClawbackPg(pool, {
          externalTransactionId: txId,
          platform: 'web',
          reason: evType,
          rawEvent: event as Record<string, unknown>
        });
        return reply.send({ ok: true, handled: true, result: res });
      }
    }
    return reply.send({ ok: true, handled: false });
  });

  // 6. Billing Transaction & Coin Ledger History
  app.get(
    '/v1/billing/history',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest) => {
      const userId = req.authUser!.userId;
      const [txRes, ledgerRes] = await Promise.all([
        pool.query(
          `SELECT tx_doc_id, platform, product_id, kind, price_ntd, coins_granted,
                  tier_granted, environment, verification_status, processed_at, refunded_at
           FROM iap_transactions
           WHERE user_id = $1
           ORDER BY processed_at DESC
           LIMIT 50`,
          [userId]
        ),
        pool.query(
          `SELECT id::text, delta, balance_after, reason, ref_type, ref_id, created_at
           FROM coin_ledger
           WHERE user_id = $1
           ORDER BY created_at DESC, id DESC
           LIMIT 100`,
          [userId]
        )
      ]);
      return {
        ok: true,
        transactions: txRes.rows,
        coinLedger: ledgerRes.rows
      };
    }
  );
}
