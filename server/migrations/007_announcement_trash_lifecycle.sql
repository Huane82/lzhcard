-- 007_announcement_trash_lifecycle.sql
-- Support soft-deleted announcements with restore, manual permanent deletion,
-- and automatic permanent purge 30 days after cancellation.

ALTER TABLE announcements
  ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ;

UPDATE announcements
SET cancelled_at = COALESCE(cancelled_at, created_at, now())
WHERE status = 'cancelled' AND cancelled_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_announcements_cancelled_at
  ON announcements (status, cancelled_at)
  WHERE status = 'cancelled';
