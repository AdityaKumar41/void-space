-- Licence state may change independently of the immutable lesson release content.
ALTER TABLE lesson_plan_releases ADD COLUMN licensing JSONB;
-- Existing public releases need explicit licence terms before entering the new publication flow.
DELETE FROM public_lesson_entries;
UPDATE lesson_plan_releases SET visibility = 'private' WHERE visibility = 'public';
