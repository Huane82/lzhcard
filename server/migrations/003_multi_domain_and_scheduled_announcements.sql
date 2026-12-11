-- 003_multi_domain_and_scheduled_announcements.sql
-- Additive, backward-compatible migration for:
-- 1) Server-authoritative first-time personalization & user learning preferences
-- 2) Multi-domain subjects, 6-mode card templates, notes, FSRS-compatible cards, and independent exams
-- 3) Admin scheduled announcements

-- 1. Extend user_settings safely without overwriting existing user preferences
ALTER TABLE user_settings
  ADD COLUMN IF NOT EXISTS onboarding_completed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS settings_initialized_version INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS learning_preferences JSONB NOT NULL DEFAULT '{}'::jsonb;

-- Mark existing active users as already onboarded so they NEVER re-enter onboarding
UPDATE user_settings us
SET onboarding_completed = TRUE,
    onboarding_completed_at = COALESCE(us.onboarding_completed_at, us.updated_at, now()),
    settings_initialized_version = GREATEST(us.settings_initialized_version, 1)
WHERE us.onboarding_completed = TRUE
   OR us.onboarding_v2_done = TRUE
   OR EXISTS (SELECT 1 FROM decks d WHERE d.user_id = us.user_id)
   OR EXISTS (SELECT 1 FROM word_cards wc WHERE wc.user_id = us.user_id)
   OR EXISTS (SELECT 1 FROM daily_study_activity dsa WHERE dsa.user_id = us.user_id);

-- 2. Extend announcements for scheduled publishing
ALTER TABLE announcements
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'scheduled', 'cancelled')),
  ADD COLUMN IF NOT EXISTS scheduled_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ;

UPDATE announcements
SET published_at = COALESCE(published_at, created_at)
WHERE status = 'published' AND published_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_announcements_status_scheduled
  ON announcements (status, scheduled_at);

-- 3. Multi-domain learning subjects
CREATE TABLE IF NOT EXISTS learning_subjects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  domain_type TEXT NOT NULL DEFAULT 'custom',
  icon TEXT NOT NULL DEFAULT 'fa-book',
  color TEXT NOT NULL DEFAULT 'indigo',
  description TEXT NOT NULL DEFAULT '',
  default_modes JSONB NOT NULL DEFAULT '["multi_field"]'::jsonb,
  tag_tree JSONB NOT NULL DEFAULT '[]'::jsonb,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_learning_subjects_user
  ON learning_subjects (user_id, sort_order, created_at);

-- 4. Custom card templates (Mode A & reusable structures)
CREATE TABLE IF NOT EXISTS card_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject_id UUID REFERENCES learning_subjects(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  domain_type TEXT NOT NULL DEFAULT 'custom',
  mode TEXT NOT NULL DEFAULT 'multi_field' CHECK (
    mode IN (
      'multi_field',
      'image_occlusion',
      'cloze',
      'hierarchy_tag',
      'scenario_problem',
      'comparison_diagnosis'
    )
  ),
  fields_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  card_rules_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_card_templates_user
  ON card_templates (user_id, domain_type);

-- 5. Independent Exam Projects ("我的考試")
CREATE TABLE IF NOT EXISTS learning_exams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  subject_id UUID REFERENCES learning_subjects(id) ON DELETE SET NULL,
  subject_name TEXT NOT NULL DEFAULT '',
  domain_type TEXT NOT NULL DEFAULT 'custom',
  exam_date DATE,
  knowledge_categories JSONB NOT NULL DEFAULT '[]'::jsonb,
  template_id UUID REFERENCES card_templates(id) ON DELETE SET NULL,
  review_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  wrong_card_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  progress_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_learning_exams_user
  ON learning_exams (user_id, exam_date NULLS LAST, created_at);

-- 6. Learning Notes (1 Note -> 1..N Cards)
CREATE TABLE IF NOT EXISTS learning_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject_id UUID REFERENCES learning_subjects(id) ON DELETE SET NULL,
  exam_id UUID REFERENCES learning_exams(id) ON DELETE SET NULL,
  template_id UUID REFERENCES card_templates(id) ON DELETE SET NULL,
  mode TEXT NOT NULL CHECK (
    mode IN (
      'multi_field',
      'image_occlusion',
      'cloze',
      'hierarchy_tag',
      'scenario_problem',
      'comparison_diagnosis'
    )
  ),
  title TEXT NOT NULL DEFAULT '',
  fields_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  tags_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  tag_path TEXT NOT NULL DEFAULT '',
  prerequisites_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  related_notes_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  hint TEXT NOT NULL DEFAULT '',
  extended_explanation TEXT NOT NULL DEFAULT '',
  media_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  difficulty_tag TEXT NOT NULL DEFAULT 'medium',
  source_ai BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_learning_notes_user_subject
  ON learning_notes (user_id, subject_id, exam_id, created_at DESC);

-- 7. Generated Learning Cards (FSRS-compatible with word_cards)
CREATE TABLE IF NOT EXISTS learning_cards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  note_id UUID NOT NULL REFERENCES learning_notes(id) ON DELETE CASCADE,
  subject_id UUID REFERENCES learning_subjects(id) ON DELETE SET NULL,
  exam_id UUID REFERENCES learning_exams(id) ON DELETE SET NULL,
  mode TEXT NOT NULL,
  card_key TEXT NOT NULL,
  prompt_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  answer_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  fsrs_state SMALLINT NOT NULL DEFAULT 0,
  stability DOUBLE PRECISION NOT NULL DEFAULT 0,
  difficulty DOUBLE PRECISION NOT NULL DEFAULT 0,
  reps INTEGER NOT NULL DEFAULT 0,
  lapses INTEGER NOT NULL DEFAULT 0,
  last_review_ms BIGINT NOT NULL DEFAULT 0,
  next_review_ms BIGINT NOT NULL DEFAULT 0,
  wrong_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (note_id, card_key)
);

CREATE INDEX IF NOT EXISTS idx_learning_cards_due
  ON learning_cards (user_id, next_review_ms, subject_id, exam_id);
