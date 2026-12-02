-- LZHCard v15 Comprehensive Schema Migration
-- 1. Update default settings (show_sentence_front = TRUE, auto_play_audio = TRUE)
ALTER TABLE user_settings
  ALTER COLUMN auto_play_audio SET DEFAULT TRUE,
  ALTER COLUMN show_sentence_front SET DEFAULT TRUE;

-- 2. Dual Currency System: Crystals (儲值限定貨幣，供限定角色造型購買)
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS crystals_balance INTEGER NOT NULL DEFAULT 0 CHECK (crystals_balance >= 0);

CREATE TABLE IF NOT EXISTS crystal_ledger (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  delta INTEGER NOT NULL,
  balance_after INTEGER NOT NULL CHECK (balance_after >= 0),
  reason TEXT NOT NULL,
  ref_type TEXT NOT NULL DEFAULT '',
  ref_id TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_crystal_ledger_user ON crystal_ledger (user_id, created_at DESC);

-- 3. Shared Built-in & Community Auto-Promoted Dictionary (滿 10 名不同玩家填入自動收錄)
CREATE TABLE IF NOT EXISTS shared_dictionary (
  id BIGSERIAL PRIMARY KEY,
  word TEXT NOT NULL,
  word_norm TEXT NOT NULL,
  lang TEXT NOT NULL DEFAULT 'en',
  pos TEXT NOT NULL DEFAULT '',
  phonetic TEXT NOT NULL DEFAULT '',
  meaning TEXT NOT NULL,
  sentence TEXT NOT NULL DEFAULT '',
  translation TEXT NOT NULL DEFAULT '',
  level TEXT NOT NULL DEFAULT '',
  tags JSONB NOT NULL DEFAULT '[]'::jsonb,
  source TEXT NOT NULL DEFAULT 'community_10plus',
  contributor_count INTEGER NOT NULL DEFAULT 10,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (word_norm, lang)
);
CREATE INDEX IF NOT EXISTS idx_shared_dict_lookup ON shared_dictionary (lang, word_norm);

CREATE TABLE IF NOT EXISTS dictionary_submissions (
  id BIGSERIAL PRIMARY KEY,
  word TEXT NOT NULL,
  word_norm TEXT NOT NULL,
  lang TEXT NOT NULL DEFAULT 'en',
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pos TEXT NOT NULL DEFAULT '',
  phonetic TEXT NOT NULL DEFAULT '',
  meaning TEXT NOT NULL,
  sentence TEXT NOT NULL DEFAULT '',
  translation TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (word_norm, lang, user_id)
);
CREATE INDEX IF NOT EXISTS idx_dict_sub_word ON dictionary_submissions (lang, word_norm);

-- 4. Companion & Guide State (狐耳嚮導 + 美少女/美少男伴侶 + 好感度 + 服裝造型)
CREATE TABLE IF NOT EXISTS user_companion_state (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  mode TEXT NOT NULL DEFAULT 'partner' CHECK (mode IN ('pet', 'partner')),
  active_character_id TEXT NOT NULL DEFAULT 'kohaku',
  guide_voice_lang TEXT NOT NULL DEFAULT 'zh' CHECK (guide_voice_lang IN ('zh', 'ja', 'en')),
  personality TEXT NOT NULL DEFAULT 'energetic',
  affection_points INTEGER NOT NULL DEFAULT 100,
  mood TEXT NOT NULL DEFAULT 'happy',
  is_angry BOOLEAN NOT NULL DEFAULT FALSE,
  angry_reason TEXT NOT NULL DEFAULT '',
  equipped_outfits JSONB NOT NULL DEFAULT '{}'::jsonb,
  owned_outfits JSONB NOT NULL DEFAULT '[]'::jsonb,
  custom_profile JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Daily Goals, Daily Missions & Item Inventory
CREATE TABLE IF NOT EXISTS user_daily_goals (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  target_reviews INTEGER NOT NULL DEFAULT 20 CHECK (target_reviews >= 1 AND target_reviews <= 500),
  target_new_words INTEGER NOT NULL DEFAULT 10 CHECK (target_new_words >= 0 AND target_new_words <= 200),
  target_minutes INTEGER NOT NULL DEFAULT 15 CHECK (target_minutes >= 1 AND target_minutes <= 300),
  reminder_hour INTEGER NOT NULL DEFAULT 20 CHECK (reminder_hour >= 0 AND reminder_hour <= 23),
  reminder_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  last_evaluated_date TEXT NOT NULL DEFAULT '',
  inventory JSONB NOT NULL DEFAULT '{"streak_shield":1,"double_xp":1,"hint_card":3,"time_freeze":2,"review_postpone":1}'::jsonb,
  missions_state JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
