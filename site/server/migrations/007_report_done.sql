-- When a report was resolved: resolved reports are deleted a week later (community.ts pruneReports).
-- Reports already resolved count from when this runs.

ALTER TABLE reports ADD COLUMN done_at INTEGER;
UPDATE reports SET done_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000 WHERE status = 'done';
CREATE INDEX IF NOT EXISTS reports_done ON reports (done_at);
