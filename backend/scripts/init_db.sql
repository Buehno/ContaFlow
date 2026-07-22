-- Enable pgvector extension (used by HistoryMatcher for semantic similarity)
CREATE EXTENSION IF NOT EXISTS vector;

-- Row-Level Security helper function
CREATE OR REPLACE FUNCTION current_tenant_id() RETURNS UUID AS $$
  SELECT NULLIF(current_setting('app.tenant_id', true), '')::UUID;
$$ LANGUAGE SQL STABLE;

-- RLS Policies are applied per table after creation via Alembic migrations
