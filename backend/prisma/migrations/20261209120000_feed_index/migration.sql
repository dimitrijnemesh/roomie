-- CreateIndex
-- IF NOT EXISTS: an early version of this migration (20261207120000_feed_index, never merged) may already
-- have created the index on someone's local database.
CREATE INDEX IF NOT EXISTS "profiles_university_gender_course_idx" ON "profiles"("university", "gender", "course");
