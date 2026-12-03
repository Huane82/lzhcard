import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { z } from 'zod';
import type { ServerConfig } from '../config/env.js';
import type { createAuthenticateMiddleware } from '../middleware/authenticate.js';

export interface ReferralRoutesDeps {
  pool: pg.Pool;
  config: ServerConfig;
  authMiddleware: ReturnType<typeof createAuthenticateMiddleware>;
}

const CODE_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9_-]{1,39}$/;

function normalizeRefCode(raw: unknown): { code: string; codeLower: string } | null {
  const clean = String(raw || '').trim();
  if (!clean || !CODE_REGEX.test(clean)) return null;
  return { code: clean, codeLower: clean.toLowerCase() };
}

const createLinkSchema = z.object({
  code: z.string().trim().min(2).max(40),
  influencerName: z.string().trim().min(1).max(120),
  note: z.string().trim().max(500).optional(),
  discountPercent: z.number().int().min(1).max(50).optional(),
  commissionRate: z.number().min(0).max(100).optional(),
  isActive: z.boolean().optional()
});

const updateLinkSchema = z.object({
  influencerName: z.string().trim().min(1).max(120).optional(),
  note: z.string().trim().max(500).optional(),
  discountPercent: z.number().int().min(1).max(50).optional(),
  commissionRate: z.number().min(0).max(100).optional(),
  isActive: z.boolean().optional()
});

async function ensureReferralTables(pool: pg.Pool) {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS influencer_links (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      code VARCHAR(64) NOT NULL,
      code_lower VARCHAR(64) NOT NULL UNIQUE,
      influencer_name VARCHAR(120) NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      discount_percent INTEGER NOT NULL DEFAULT 10,
      commission_rate NUMERIC(5,2) NOT NULL DEFAULT 15.00,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      click_count BIGINT NOT NULL DEFAULT 0,
      created_by_user_id UUID NULL REFERENCES users(id) ON DELETE SET NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS influencer_attributions (
      user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      link_id UUID NOT NULL REFERENCES influencer_links(id) ON DELETE RESTRICT,
      code_snapshot VARCHAR(64) NOT NULL,
      source_platform VARCHAR(24) NOT NULL DEFAULT 'web',
      bound_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      first_membership_discount_used_at TIMESTAMPTZ NULL,
      first_membership_tx_id VARCHAR(140) NULL,
      first_topup_discount_used_at TIMESTAMPTZ NULL,
      first_topup_tx_id VARCHAR(140) NULL
    );
    CREATE TABLE IF NOT EXISTS influencer_revenue_events (
      id BIGSERIAL PRIMARY KEY,
      link_id UUID NOT NULL REFERENCES influencer_links(id) ON DELETE RESTRICT,
      code_snapshot VARCHAR(64) NOT NULL,
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      tx_doc_id VARCHAR(140) NOT NULL UNIQUE,
      platform VARCHAR(24) NOT NULL,
      product_id VARCHAR(120) NOT NULL,
      kind VARCHAR(24) NOT NULL,
      list_price_ntd INTEGER NOT NULL DEFAULT 0,
      gross_amount_ntd INTEGER NOT NULL DEFAULT 0,
      discount_ntd INTEGER NOT NULL DEFAULT 0,
      store_fee_rate NUMERIC(5,4) NOT NULL DEFAULT 0.1500,
      net_revenue_ntd INTEGER NOT NULL DEFAULT 0,
      commission_rate_snapshot NUMERIC(5,2) NOT NULL DEFAULT 15.00,
      estimated_commission_ntd INTEGER NOT NULL DEFAULT 0,
      is_first_discount_applied BOOLEAN NOT NULL DEFAULT FALSE,
      bonus_equivalent_note TEXT NOT NULL DEFAULT '',
      is_refunded BOOLEAN NOT NULL DEFAULT FALSE,
      refunded_at TIMESTAMPTZ NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `).catch(() => {});
}

export async function getUserReferralDiscountState(pool: pg.Pool, userId: string) {
  try {
    const res = await pool.query<{
      link_id: string;
      code: string;
      influencer_name: string;
      discount_percent: number;
      commission_rate: string;
      is_active: boolean;
      bound_at: Date;
      first_membership_discount_used_at: Date | null;
      first_topup_discount_used_at: Date | null;
    }>(
      `SELECT a.link_id, l.code, l.influencer_name, l.discount_percent, l.commission_rate,
              l.is_active, a.bound_at,
              a.first_membership_discount_used_at, a.first_topup_discount_used_at
       FROM influencer_attributions a
       JOIN influencer_links l ON l.id = a.link_id
       WHERE a.user_id = $1
       LIMIT 1`,
      [userId]
    );
    const row = res.rows[0];
    if (!row) return null;
    return {
      linkId: row.link_id,
      code: row.code,
      influencerName: row.influencer_name,
      discountPercent: Math.max(0, Math.min(50, Number(row.discount_percent) || 10)),
      commissionRate: Number(row.commission_rate) || 0,
      isActive: Boolean(row.is_active),
      boundAt: row.bound_at ? new Date(row.bound_at).getTime() : 0,
      membershipFirstDiscountAvailable: !row.first_membership_discount_used_at,
      topupFirstDiscountAvailable: !row.first_topup_discount_used_at
    };
  } catch {
    return null;
  }
}

export async function registerReferralRoutes(app: FastifyInstance, deps: ReferralRoutesDeps) {
  const { pool, config, authMiddleware } = deps;
  const authOpts = { allowTransitionFirebase: true };

  await ensureReferralTables(pool);

  async function requireAdminPreHandler(req: FastifyRequest, reply: FastifyReply) {
    await authMiddleware.requireAuth(authOpts)(req, reply);
    if (reply.sent) return;
    if (!req.authUser || req.authUser.role !== 'admin') {
      return reply.code(403).send({ ok: false, error: '需要管理員權限' });
    }
  }

  // 1. Public: Resolve referral code & optionally increment click count
  app.get('/v1/referrals/resolve/:code', async (req: FastifyRequest, reply: FastifyReply) => {
    const rawCode = (req.params as { code?: string })?.code;
    const norm = normalizeRefCode(rawCode);
    if (!norm) {
      return reply.send({ ok: true, found: false, error: '無效的優惠代碼格式' });
    }
    const trackClick = String((req.query as { click?: string })?.click ?? '1') !== '0';
    const res = await pool.query<{
      id: string;
      code: string;
      influencer_name: string;
      discount_percent: number;
      is_active: boolean;
    }>(
      `SELECT id, code, influencer_name, discount_percent, is_active
       FROM influencer_links
       WHERE code_lower = $1
       LIMIT 1`,
      [norm.codeLower]
    );
    const link = res.rows[0];
    if (!link || !link.is_active) {
      return reply.send({ ok: true, found: false, error: '此網紅優惠連結不存在或已停用' });
    }
    if (trackClick) {
      await pool
        .query('UPDATE influencer_links SET click_count = click_count + 1 WHERE id = $1', [link.id])
        .catch(() => {});
    }
    return reply.send({
      ok: true,
      found: true,
      code: link.code,
      influencerName: link.influencer_name,
      discountPercent: Number(link.discount_percent) || 10
    });
  });

  // 2. Authenticated: Get current user's bound referral & first-purchase discount eligibility
  app.get(
    '/v1/referrals/me',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const state = await getUserReferralDiscountState(pool, req.authUser!.userId);
      return reply.send({ ok: true, referral: state });
    }
  );

  // 3. Authenticated: Bind user to an active influencer link (new OR never-paid user not already bound)
  app.post(
    '/v1/referrals/claim',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const body = (req.body || {}) as { code?: string; platform?: string };
      const norm = normalizeRefCode(body.code);
      if (!norm) {
        return reply.code(400).send({ ok: false, error: '請輸入有效的網紅優惠碼（2~40 字英數或底線）' });
      }
      const userId = req.authUser!.userId;
      const platform = ['ios', 'android', 'web', 'desktop'].includes(String(body.platform || '').toLowerCase())
        ? String(body.platform).toLowerCase()
        : 'web';

      const existing = await getUserReferralDiscountState(pool, userId);
      if (existing) {
        if (existing.code.toLowerCase() === norm.codeLower) {
          return reply.send({ ok: true, alreadyBound: true, referral: existing });
        }
        return reply.code(409).send({
          ok: false,
          code: 'ALREADY_BOUND',
          error: `您的帳號已綁定優惠碼「${existing.code}」，無法重複更換其他網紅連結`,
          referral: existing
        });
      }

      // Check whether user already has verified paid orders (only new OR never-paid accounts eligible)
      const paidCheck = await pool.query<{ cnt: string }>(
        `SELECT COUNT(*)::text AS cnt
         FROM iap_transactions
         WHERE user_id = $1 AND verification_status = 'verified' AND price_ntd > 0`,
        [userId]
      );
      if (Number(paidCheck.rows[0]?.cnt || 0) > 0) {
        return reply.code(409).send({
          ok: false,
          code: 'ALREADY_PAID_USER',
          error: '此帳號已有歷史付費紀錄，首購 9 折網紅優惠僅限新帳號或尚未付費過之帳號使用'
        });
      }

      const linkRes = await pool.query<{
        id: string;
        code: string;
        influencer_name: string;
        discount_percent: number;
        is_active: boolean;
      }>(
        `SELECT id, code, influencer_name, discount_percent, is_active
         FROM influencer_links
         WHERE code_lower = $1
         LIMIT 1`,
        [norm.codeLower]
      );
      const link = linkRes.rows[0];
      if (!link || !link.is_active) {
        return reply.code(404).send({ ok: false, code: 'LINK_NOT_FOUND', error: '找不到此網紅優惠碼或該活動已結束' });
      }

      await pool.query(
        `INSERT INTO influencer_attributions (user_id, link_id, code_snapshot, source_platform, bound_at)
         VALUES ($1, $2, $3, $4, now())
         ON CONFLICT (user_id) DO NOTHING`,
        [userId, link.id, link.code, platform]
      );

      const boundState = await getUserReferralDiscountState(pool, userId);
      return reply.send({
        ok: true,
        newlyBound: true,
        referral: boundState,
        message: `🎉 已套用「${link.influencer_name}」專屬優惠！您的首筆會員方案與首筆金幣儲值皆享 ${100 - (Number(link.discount_percent) || 10)} 折優惠`
      });
    }
  );

  // 4. Admin: List all influencer links with aggregated revenue & conversion stats
  const handleAdminListReferrals = async (_req: FastifyRequest, reply: FastifyReply) => {
    const res = await pool.query<{
      id: string;
      code: string;
      influencer_name: string;
      note: string;
      discount_percent: number;
      commission_rate: string;
      is_active: boolean;
      click_count: string;
      created_at: Date;
      updated_at: Date;
      bound_users: string;
      paying_users: string;
      order_count: string;
      first_discount_orders: string;
      gross_revenue_ntd: string;
      discount_total_ntd: string;
      net_revenue_ntd: string;
      estimated_commission_ntd: string;
    }>(
      `SELECT
         l.id, l.code, l.influencer_name, l.note, l.discount_percent, l.commission_rate,
         l.is_active, l.click_count::text, l.created_at, l.updated_at,
         COALESCE(a_agg.bound_users, 0)::text AS bound_users,
         COALESCE(r_agg.paying_users, 0)::text AS paying_users,
         COALESCE(r_agg.order_count, 0)::text AS order_count,
         COALESCE(r_agg.first_discount_orders, 0)::text AS first_discount_orders,
         COALESCE(r_agg.gross_revenue_ntd, 0)::text AS gross_revenue_ntd,
         COALESCE(r_agg.discount_total_ntd, 0)::text AS discount_total_ntd,
         COALESCE(r_agg.net_revenue_ntd, 0)::text AS net_revenue_ntd,
         COALESCE(r_agg.estimated_commission_ntd, 0)::text AS estimated_commission_ntd
       FROM influencer_links l
       LEFT JOIN (
         SELECT link_id, COUNT(*)::bigint AS bound_users
         FROM influencer_attributions
         GROUP BY link_id
       ) a_agg ON a_agg.link_id = l.id
       LEFT JOIN (
         SELECT link_id,
                COUNT(DISTINCT user_id)::bigint AS paying_users,
                COUNT(*)::bigint AS order_count,
                COUNT(*) FILTER (WHERE is_first_discount_applied)::bigint AS first_discount_orders,
                COALESCE(SUM(gross_amount_ntd), 0)::bigint AS gross_revenue_ntd,
                COALESCE(SUM(discount_ntd), 0)::bigint AS discount_total_ntd,
                COALESCE(SUM(net_revenue_ntd), 0)::bigint AS net_revenue_ntd,
                COALESCE(SUM(estimated_commission_ntd), 0)::bigint AS estimated_commission_ntd
         FROM influencer_revenue_events
         WHERE is_refunded = FALSE
         GROUP BY link_id
       ) r_agg ON r_agg.link_id = l.id
       ORDER BY l.created_at DESC`
    );

    const publicBase = (config.appPublicUrl || 'https://flashcards-5f514.web.app').replace(/\/+$/, '');
    const links = res.rows.map((r) => {
      const boundUsers = Number(r.bound_users) || 0;
      const payingUsers = Number(r.paying_users) || 0;
      const clicks = Number(r.click_count) || 0;
      const grossRevenueNtd = Number(r.gross_revenue_ntd) || 0;
      const netRevenueNtd = Number(r.net_revenue_ntd) || 0;
      const estimatedCommissionNtd = Number(r.estimated_commission_ntd) || 0;
      const conversionRate = boundUsers > 0 ? Math.round((payingUsers / boundUsers) * 1000) / 10 : 0;
      return {
        id: r.id,
        code: r.code,
        shareUrl: `${publicBase}/?ref=${encodeURIComponent(r.code)}`,
        influencerName: r.influencer_name,
        note: r.note || '',
        discountPercent: Number(r.discount_percent) || 10,
        commissionRate: Number(r.commission_rate) || 0,
        isActive: Boolean(r.is_active),
        clicks,
        boundUsers,
        payingUsers,
        conversionRate,
        orderCount: Number(r.order_count) || 0,
        firstDiscountOrders: Number(r.first_discount_orders) || 0,
        grossRevenueNtd,
        discountTotalNtd: Number(r.discount_total_ntd) || 0,
        netRevenueNtd,
        estimatedCommissionNtd,
        hasGeneratedRevenue: grossRevenueNtd > 0,
        createdAt: new Date(r.created_at).getTime(),
        updatedAt: new Date(r.updated_at).getTime()
      };
    });

    const summary = links.reduce(
      (acc, l) => {
        if (l.isActive) acc.activeLinks += 1;
        acc.totalLinks += 1;
        acc.totalClicks += l.clicks;
        acc.totalBoundUsers += l.boundUsers;
        acc.totalPayingUsers += l.payingUsers;
        acc.totalOrders += l.orderCount;
        acc.totalGrossRevenueNtd += l.grossRevenueNtd;
        acc.totalNetRevenueNtd += l.netRevenueNtd;
        acc.totalEstimatedCommissionNtd += l.estimatedCommissionNtd;
        return acc;
      },
      {
        totalLinks: 0,
        activeLinks: 0,
        totalClicks: 0,
        totalBoundUsers: 0,
        totalPayingUsers: 0,
        totalOrders: 0,
        totalGrossRevenueNtd: 0,
        totalNetRevenueNtd: 0,
        totalEstimatedCommissionNtd: 0
      }
    );

    return reply.send({ ok: true, summary, links });
  };
  app.get('/v1/admin/referrals', { preHandler: requireAdminPreHandler }, handleAdminListReferrals);
  app.get('/admin/referrals', { preHandler: requireAdminPreHandler }, handleAdminListReferrals);

  // 5. Admin: Create custom influencer link
  const handleAdminCreateReferral = async (req: FastifyRequest, reply: FastifyReply) => {
    const parsed = createLinkSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return reply.code(400).send({ ok: false, error: '欄位格式不正確（請確認代碼 2~40 字與網紅名稱）' });
    }
    const norm = normalizeRefCode(parsed.data.code);
    if (!norm) {
      return reply.code(400).send({ ok: false, error: '優惠代碼僅允許英文字母、數字、連字號 (-) 與底線 (_)，且須以英數開頭' });
    }
    try {
      const ins = await pool.query<{ id: string; code: string }>(
        `INSERT INTO influencer_links
           (code, code_lower, influencer_name, note, discount_percent, commission_rate, is_active, created_by_user_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id, code`,
        [
          norm.code,
          norm.codeLower,
          parsed.data.influencerName,
          parsed.data.note || '',
          parsed.data.discountPercent ?? 10,
          parsed.data.commissionRate ?? 15,
          parsed.data.isActive ?? true,
          req.authUser!.userId
        ]
      );
      const publicBase = (config.appPublicUrl || 'https://flashcards-5f514.web.app').replace(/\/+$/, '');
      return reply.code(201).send({
        ok: true,
        id: ins.rows[0].id,
        code: ins.rows[0].code,
        shareUrl: `${publicBase}/?ref=${encodeURIComponent(ins.rows[0].code)}`
      });
    } catch (err) {
      const e = err as { code?: string };
      if (e && e.code === '23505') {
        return reply.code(409).send({ ok: false, error: `優惠代碼「${norm.code}」已存在，請改用其他自訂名稱` });
      }
      throw err;
    }
  };
  app.post('/v1/admin/referrals', { preHandler: requireAdminPreHandler }, handleAdminCreateReferral);
  app.post('/admin/referrals', { preHandler: requireAdminPreHandler }, handleAdminCreateReferral);

  // 6. Admin: Update influencer link
  const handleAdminUpdateReferral = async (req: FastifyRequest, reply: FastifyReply) => {
    const id = String((req.params as { id?: string })?.id || '').trim();
    if (!id) return reply.code(400).send({ ok: false, error: '缺少連結編號' });
    const parsed = updateLinkSchema.safeParse(req.body || {});
    if (!parsed.success) return reply.code(400).send({ ok: false, error: '更新欄位格式錯誤' });

    const sets: string[] = ['updated_at = now()'];
    const vals: unknown[] = [];
    if (parsed.data.influencerName !== undefined) {
      vals.push(parsed.data.influencerName);
      sets.push(`influencer_name = $${vals.length}`);
    }
    if (parsed.data.note !== undefined) {
      vals.push(parsed.data.note);
      sets.push(`note = $${vals.length}`);
    }
    if (parsed.data.discountPercent !== undefined) {
      vals.push(parsed.data.discountPercent);
      sets.push(`discount_percent = $${vals.length}`);
    }
    if (parsed.data.commissionRate !== undefined) {
      vals.push(parsed.data.commissionRate);
      sets.push(`commission_rate = $${vals.length}`);
    }
    if (parsed.data.isActive !== undefined) {
      vals.push(parsed.data.isActive);
      sets.push(`is_active = $${vals.length}`);
    }
    vals.push(id);
    const upd = await pool.query(
      `UPDATE influencer_links SET ${sets.join(', ')} WHERE id::text = $${vals.length} RETURNING id`,
      vals
    );
    if ((upd.rowCount || 0) === 0) {
      return reply.code(404).send({ ok: false, error: '找不到該網紅連結' });
    }
    return reply.send({ ok: true, id });
  };
  app.patch('/v1/admin/referrals/:id', { preHandler: requireAdminPreHandler }, handleAdminUpdateReferral);
  app.patch('/admin/referrals/:id', { preHandler: requireAdminPreHandler }, handleAdminUpdateReferral);

  // 7. Admin: Delete unused link (or deactivate if already has attributions/orders)
  const handleAdminDeleteReferral = async (req: FastifyRequest, reply: FastifyReply) => {
    const id = String((req.params as { id?: string })?.id || '').trim();
    if (!id) return reply.code(400).send({ ok: false, error: '缺少連結編號' });
    const refCheck = await pool.query<{ cnt: string }>(
      `SELECT (
         (SELECT COUNT(*) FROM influencer_attributions WHERE link_id::text = $1) +
         (SELECT COUNT(*) FROM influencer_revenue_events WHERE link_id::text = $1)
       )::text AS cnt`,
      [id]
    );
    if (Number(refCheck.rows[0]?.cnt || 0) > 0) {
      await pool.query(
        'UPDATE influencer_links SET is_active = FALSE, updated_at = now() WHERE id::text = $1',
        [id]
      );
      return reply.send({
        ok: true,
        deactivatedOnly: true,
        message: '此連結已有玩家綁定或營收紀錄，為保留帳務完整性已自動改為「已停用」'
      });
    }
    await pool.query('DELETE FROM influencer_links WHERE id::text = $1', [id]);
    return reply.send({ ok: true, deleted: true });
  };
  app.delete('/v1/admin/referrals/:id', { preHandler: requireAdminPreHandler }, handleAdminDeleteReferral);
  app.delete('/admin/referrals/:id', { preHandler: requireAdminPreHandler }, handleAdminDeleteReferral);

  // 8. Admin: Detailed attributed users & orders for a specific influencer link (for negotiation & CSV export)
  const handleAdminReferralDetail = async (req: FastifyRequest, reply: FastifyReply) => {
    const id = String((req.params as { id?: string })?.id || '').trim();
    if (!id) return reply.code(400).send({ ok: false, error: '缺少連結編號' });

    const [linkRes, usersRes, ordersRes] = await Promise.all([
      pool.query(
        `SELECT id, code, influencer_name, note, discount_percent, commission_rate, is_active, click_count, created_at
         FROM influencer_links WHERE id::text = $1 LIMIT 1`,
        [id]
      ),
      pool.query(
        `SELECT a.user_id, u.email, u.firebase_uid, up.nickname, a.source_platform, a.bound_at,
                a.first_membership_discount_used_at, a.first_topup_discount_used_at,
                COALESCE(SUM(r.gross_amount_ntd) FILTER (WHERE r.is_refunded = FALSE), 0)::bigint AS user_gross_ntd,
                COUNT(r.id) FILTER (WHERE r.is_refunded = FALSE)::bigint AS user_orders
         FROM influencer_attributions a
         JOIN users u ON u.id = a.user_id
         LEFT JOIN user_profiles up ON up.user_id = a.user_id
         LEFT JOIN influencer_revenue_events r ON r.user_id = a.user_id AND r.link_id = a.link_id
         WHERE a.link_id::text = $1
         GROUP BY a.user_id, u.email, u.firebase_uid, up.nickname, a.source_platform, a.bound_at,
                  a.first_membership_discount_used_at, a.first_topup_discount_used_at
         ORDER BY a.bound_at DESC
         LIMIT 200`,
        [id]
      ),
      pool.query(
        `SELECT r.id::text, r.tx_doc_id, r.platform, r.product_id, r.kind,
                r.list_price_ntd, r.gross_amount_ntd, r.discount_ntd,
                r.store_fee_rate, r.net_revenue_ntd, r.commission_rate_snapshot,
                r.estimated_commission_ntd, r.is_first_discount_applied, r.bonus_equivalent_note,
                r.is_refunded, r.created_at, u.email, up.nickname
         FROM influencer_revenue_events r
         JOIN users u ON u.id = r.user_id
         LEFT JOIN user_profiles up ON up.user_id = r.user_id
         WHERE r.link_id::text = $1
         ORDER BY r.created_at DESC
         LIMIT 300`,
        [id]
      )
    ]);

    const link = linkRes.rows[0];
    if (!link) return reply.code(404).send({ ok: false, error: '找不到該網紅連結' });

    return reply.send({
      ok: true,
      link: {
        id: link.id,
        code: link.code,
        influencerName: link.influencer_name,
        note: link.note || '',
        discountPercent: Number(link.discount_percent) || 10,
        commissionRate: Number(link.commission_rate) || 0,
        isActive: Boolean(link.is_active),
        clicks: Number(link.click_count) || 0
      },
      users: usersRes.rows.map((u) => ({
        userId: u.user_id,
        uid: u.firebase_uid || u.user_id,
        email: u.email || '',
        nickname: u.nickname || '學習者',
        platform: u.source_platform || 'web',
        boundAt: new Date(u.bound_at).getTime(),
        membershipDiscountUsed: Boolean(u.first_membership_discount_used_at),
        topupDiscountUsed: Boolean(u.first_topup_discount_used_at),
        orderCount: Number(u.user_orders) || 0,
        totalGrossNtd: Number(u.user_gross_ntd) || 0
      })),
      orders: ordersRes.rows.map((o) => ({
        id: o.id,
        txDocId: o.tx_doc_id,
        platform: o.platform,
        productId: o.product_id,
        kind: o.kind,
        listPriceNtd: Number(o.list_price_ntd) || 0,
        grossAmountNtd: Number(o.gross_amount_ntd) || 0,
        discountNtd: Number(o.discount_ntd) || 0,
        storeFeeRate: Number(o.store_fee_rate) || 0,
        netRevenueNtd: Number(o.net_revenue_ntd) || 0,
        commissionRate: Number(o.commission_rate_snapshot) || 0,
        estimatedCommissionNtd: Number(o.estimated_commission_ntd) || 0,
        isFirstDiscountApplied: Boolean(o.is_first_discount_applied),
        bonusNote: o.bonus_equivalent_note || '',
        isRefunded: Boolean(o.is_refunded),
        createdAt: new Date(o.created_at).getTime(),
        buyerEmail: o.email || '',
        buyerNickname: o.nickname || '學習者'
      }))
    });
  };
  app.get('/v1/admin/referrals/:id/orders', { preHandler: requireAdminPreHandler }, handleAdminReferralDetail);
  app.get('/admin/referrals/:id/orders', { preHandler: requireAdminPreHandler }, handleAdminReferralDetail);
}
