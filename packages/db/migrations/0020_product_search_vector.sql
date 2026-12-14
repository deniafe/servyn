-- U23: Add generated search_vector column + GIN index to products table
-- Expand-only migration (no DROP, no ALTER existing columns)

ALTER TABLE products
  ADD COLUMN IF NOT EXISTS search_vector tsvector
    GENERATED ALWAYS AS (
      to_tsvector('english',
        coalesce(title, '') || ' ' ||
        coalesce(description, '')
      )
    ) STORED;

CREATE INDEX IF NOT EXISTS products_search_vector_gin_idx
  ON products USING gin(search_vector);
