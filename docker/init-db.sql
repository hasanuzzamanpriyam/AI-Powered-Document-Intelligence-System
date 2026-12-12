-- Enable pgvector extension
CREATE EXTENSION IF NOT EXISTS vector;

-- Create custom enum types
CREATE TYPE document_status AS ENUM (
  'pending',
  'processing',
  'completed',
  'failed'
);

CREATE TYPE validation_severity AS ENUM (
  'info',
  'warning',
  'error'
);

CREATE TYPE job_status AS ENUM (
  'queued',
  'running',
  'completed',
  'failed',
  'cancelled'
);

-- Grant all privileges on the database to postgres user
GRANT ALL PRIVILEGES ON DATABASE document_intelligence TO postgres;