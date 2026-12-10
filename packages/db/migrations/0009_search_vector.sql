-- U09: Add full-text search vector to services table
-- Expand-only: no existing columns are modified.
-- Uses title (weight A) + description (weight B) only.
-- The category name subquery variant was tested and works on Neon Postgres 16;
-- however the simpler two-column form is used here for compatibility and to
-- avoid a hidden cross-table dependency inside the generated expression.
-- The category filter in searchServices() handles category-scoped ranking.

ALTER TABLE services
  ADD COLUMN IF NOT EXISTS search_vector tsvector
    GENERATED ALWAYS AS (
      setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
      setweight(to_tsvector('english', coalesce(description, '')), 'B')
    ) STORED;

CREATE INDEX IF NOT EXISTS services_search_vector_gin
  ON services USING GIN (search_vector);
