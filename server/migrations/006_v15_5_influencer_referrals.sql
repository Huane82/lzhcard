-- LZHCard v15.5.0 — Influencer Custom Referral Links, 10% First-Purchase Discount & Revenue Attribution

CREATE TABLE IF NOT EXISTS influencer_links (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(64) NOT NULL,
    code_lower VARCHAR(64) NOT NULL UNIQUE,
    influencer_name VARCHAR(120) NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    discount_percent INTEGER NOT NULL DEFAULT 10 CHECK (discount_percent >= 0 AND discount_percent <= 50),
    commission_rate NUMERIC(5,2) NOT NULL DEFAULT 15.00 CHECK (commission_rate >= 0 AND commission_rate <= 100),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    click_count BIGINT NOT NULL DEFAULT 0,
    created_by_user_id UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_influencer_links_active ON influencer_links (is_active, created_at DESC);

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

CREATE INDEX IF NOT EXISTS idx_influencer_attributions_link ON influencer_attributions (link_id, bound_at DESC);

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

CREATE INDEX IF NOT EXISTS idx_influencer_revenue_link ON influencer_revenue_events (link_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_influencer_revenue_user ON influencer_revenue_events (user_id, created_at DESC);
