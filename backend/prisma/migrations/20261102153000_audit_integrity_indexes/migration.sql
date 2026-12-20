-- Deduplicate open mistakes before enforcing uniqueness.
WITH ranked AS (
  SELECT
    id,
    ROW_NUMBER() OVER (
      PARTITION BY user_id, question_id
      ORDER BY created_at DESC, id DESC
    ) AS rn
  FROM mistakes
  WHERE resolved = false
)
DELETE FROM mistakes
WHERE id IN (SELECT id FROM ranked WHERE rn > 1);

-- At most one open mistake per user/question.
CREATE UNIQUE INDEX IF NOT EXISTS mistakes_one_open_per_user_question
ON mistakes (user_id, question_id)
WHERE resolved = false;

-- At most one in-progress attempt per user/test.
CREATE UNIQUE INDEX IF NOT EXISTS test_attempts_one_in_progress_per_user_test
ON test_attempts (user_id, test_id)
WHERE status = 'IN_PROGRESS';
