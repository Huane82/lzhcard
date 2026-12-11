-- LZHCard v15.9.1: 小狐每日 AI 通知系統（100 句永久精選 + 每月 100 句台日節日 AI 輪替 + 管理員時事優先插播）
-- 與大世界 3D 角色雲端所有權（含永久發放 kohaku_hanabi 至管理員帳號 tomlin980415@gmail.com）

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

CREATE INDEX IF NOT EXISTS idx_kohaku_notifs_pool_month
  ON kohaku_notification_phrases (pool_type, month_key, is_active);

CREATE INDEX IF NOT EXISTS idx_kohaku_notifs_priority_dates
  ON kohaku_notification_phrases (is_priority, priority_start_date, priority_end_date)
  WHERE is_active = true;

CREATE TABLE IF NOT EXISTS user_world3d_state (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  owned_chars JSONB NOT NULL DEFAULT '["traveler_female","traveler_male"]'::jsonb,
  owned_weapons JSONB NOT NULL DEFAULT '["starter_sword"]'::jsonb,
  equipped_char_id TEXT NOT NULL DEFAULT 'traveler_female',
  equipped_weapon_id TEXT NOT NULL DEFAULT 'starter_sword',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 永久發放「緋影花火・小狐 3D 模型 (kohaku_hanabi)」給管理員帳號 tomlin980415@gmail.com
-- 僅補入角色庫，不強制更動原本上場角色 (equipped_char_id)
INSERT INTO user_world3d_state (user_id, owned_chars, owned_weapons, equipped_char_id, equipped_weapon_id)
SELECT
  u.id,
  '["traveler_female","traveler_male","kohaku_hanabi"]'::jsonb,
  '["iron_sword"]'::jsonb,
  'traveler_female',
  'iron_sword'
FROM users u
WHERE LOWER(COALESCE(u.email, '')) = 'tomlin980415@gmail.com'
ON CONFLICT (user_id) DO UPDATE
SET owned_chars = CASE
      WHEN NOT (user_world3d_state.owned_chars ? 'kohaku_hanabi')
        THEN user_world3d_state.owned_chars || '["kohaku_hanabi"]'::jsonb
      ELSE user_world3d_state.owned_chars
    END,
    updated_at = now();
