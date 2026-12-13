-- ============================================================================
-- Document Intelligence Database Schema
-- PostgreSQL 16 + pgvector
-- This file is the source of truth - synced to docs/schema.sql
-- ============================================================================
--
-- Database ERD (Entity Relationship Diagram)
--
--                                                                        ┌─────────────────────────┐
--                                                                        │    processing_jobs      │
--                                                                        │─────────────────────────│
--                                                                        │ id (PK)                 │
--                                                                        │ job_id (UK)             │
--                                                                        │ queue_name              │
--                                                                        │ document_id (FK) ───────┼──┐
--                                                                        │ job_type                │  │
--                                                                        │ status (job_status)     │  │
--                                                                        │ progress (0-100)        │  │
--                                                                        │ error_message           │  │
--                                                                        │ payload (JSONB)         │  │
--                                                                        │ result (JSONB)          │  │
--                                                                        │ started_at              │  │
--                                                                        │ completed_at            │  │
--                                                                        │ created_at              │  │
--                                                                        │ updated_at              │  │
--                                                                        └───────────┬─────────────┘   │
--                                                                                    │
--                                                                                    │ document_id (FK, nullable)
--                                                                                    │
-- ┌─────────────────┐                                                               │
-- │   documents     │                                                               │
-- │─────────────────│                                                               │
-- │ id (PK)         │                                                               │
-- │ filename        │                                                               │
-- │ original_filename│                                                              │
-- │ mime_type       │                                                               │
-- │ file_size       │                                                               │
-- │ storage_path    │                                                               │
-- │ status (doc_    │                                                               │
-- │   _status)      │                                                               │
-- │ error_reason    │                                                               │
-- │ page_count      │                                                               │
-- │ sheet_count     │                                                               │
-- │ uploaded_by     │                                                               │
-- │ created_at      │                                                               │
-- │ updated_at      │                                                               │
-- │ processed_at    │                                                               │
-- └───────┬─────────┘                                                               │
--         │                                                                         │
--         │ 1:M (document_id)                                                       │
--         │                                                                         │
--     ┌───┼────┬────────────────┬──────────────┐                                   │
--     │   │    │                │              │                                   │
--     ▼   ▼    ▼                ▼              ▼                                   │
-- ┌─────────┐ ┌──────────────┐ ┌────────────┐ ┌───────────────┐ ┌──────────────┐  │
-- │document_│ │  extracted_  │ │ validation_│ │  document_    │ │  document_   │  │
-- │pages_or_│ │   invoices   │ │  issues    │ │ corrections  │ │ embeddings   │  │
-- │ sheets  │ │              │ │            │ │              │ │              │  │
-- │─────────│ │──────────────│ │────────────│ │──────────────│ │──────────────│  │
-- │id (PK)  │ │id (PK)       │ │id (PK)     │ │id (PK)       │ │id (PK)       │  │
-- │document_│ │document_id   │ │document_id │ │document_id   │ │document_id   │──┘
-- │_id (FK) │ │(FK, UK)      │ │(FK)        │ │(FK)          │ │(FK, UK)      │
-- │page_    │ │invoice_      │ │invoice_id  │ │invoice_id    │ │embedding     │
-- │number   │ │  number      │ │(FK)        │ │(FK)          │ │  VECTOR(768) │
-- │sheet_   │ │invoice_      │ │rule_code   │ │field_path    │ │content_      │
-- │name     │ │  date        │ │severity    │ │old_value     │ │  summary     │
-- │page_    │ │due_date      │ │message     │ │new_value     │ │created_at    │
-- │type     │ │vendor_*      │ │field_name  │ │corrected_by  │ └──────────────┘
-- │raw_text │ │customer_*    │ │resolved    │ │corrected_at  │
-- │parsed_  │ │currency      │ │resolved_at │ └──────────────┘
-- │rows     │ │subtotal      │ │created_at  │
-- │created_ │ │tax_amount    │ └────────────┘
-- │_at      │ │total_amount  │
-- │updated_ │ │line_items    │
-- │_at      │ │(JSONB)       │
-- └─────────┘ │raw_llm_json  │
--             │needs_review  │
--             │confidence_   │
--             │score         │
--             │created_at    │
--             │updated_at    │
--             └──────────────┘
--
-- Relationship Summary:
-- 
-- documents (1) ─────< (M) document_pages_or_sheets    [CASCADE DELETE]
-- documents (1) ─────< (M) extracted_invoices          [CASCADE DELETE, UNIQUE document_id]
-- documents (1) ─────< (M) validation_issues           [CASCADE DELETE]
-- documents (1) ─────< (M) document_corrections        [CASCADE DELETE]
-- documents (1) ─────< (1) document_embeddings         [CASCADE DELETE, UNIQUE document_id]
-- documents (1) ─────< (M) processing_jobs             [SET NULL on document delete]
-- 
-- extracted_invoices (1) ────< (M) validation_issues   [CASCADE DELETE, via invoice_id]
-- extracted_invoices (1) ────< (M) document_corrections [CASCADE DELETE, via invoice_id]
-- 
-- Key Constraints:
-- • extracted_invoices.document_id: UNIQUE (one invoice per document)
-- • document_embeddings.document_id: UNIQUE (one embedding per document)
-- • document_pages_or_sheets: UNIQUE (document_id, page_number, sheet_name)
-- • processing_jobs.job_id: UNIQUE
-- • Full-text search: GIN indexes on tsvector columns
-- • Vector search: HNSW index on document_embeddings.embedding
--
-- ============================================================================
-- Document Intelligence Database Schema
-- PostgreSQL 16 + pgvector
-- This file is the source of truth - synced to docs/schema.sql
-- ============================================================================

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================================
-- Custom Enum Types
-- ============================================================================

CREATE TYPE document_status AS ENUM (
  'pending',
  'processing',
  'needs_review',
  'completed',
  'failed'
);

CREATE TYPE validation_severity AS ENUM (
  'info',
  'warning',
  'error'
);

CREATE TYPE job_status AS ENUM (
  'waiting',
  'active',
  'completed',
  'failed',
  'delayed'
);

-- ============================================================================
-- Core Tables
-- ============================================================================

-- 1. documents - File metadata and processing status
CREATE TABLE documents (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  filename VARCHAR(255) NOT NULL,
  original_filename VARCHAR(255) NOT NULL,
  mime_type VARCHAR(100) NOT NULL,
  file_size BIGINT NOT NULL,
  storage_path VARCHAR(500) NOT NULL,
  status document_status NOT NULL DEFAULT 'pending',
  error_reason TEXT,
  page_count INTEGER DEFAULT 0,
  sheet_count INTEGER DEFAULT 0,
  uploaded_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ
);

-- 2. document_pages_or_sheets - Per page/sheet extracted content
CREATE TABLE document_pages_or_sheets (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  page_number INTEGER NOT NULL,
  sheet_name VARCHAR(255), -- For Excel sheets
  page_type VARCHAR(10) NOT NULL DEFAULT 'page' CHECK (page_type IN ('page', 'sheet')),
  raw_text TEXT,
  parsed_rows JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (document_id, page_number, sheet_name)
);

-- 3. extracted_invoices - Structured invoice data
CREATE TABLE extracted_invoices (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  invoice_number VARCHAR(100),
  invoice_date DATE,
  due_date DATE,
  vendor_name VARCHAR(255),
  vendor_address TEXT,
  vendor_tax_id VARCHAR(100),
  customer_name VARCHAR(255),
  customer_address TEXT,
  customer_tax_id VARCHAR(100),
  currency CHAR(3) DEFAULT 'USD',
  subtotal NUMERIC(15, 2),
  tax_amount NUMERIC(15, 2),
  total_amount NUMERIC(15, 2),
  line_items JSONB NOT NULL DEFAULT '[]'::jsonb,
  raw_llm_json JSONB,
  needs_review BOOLEAN NOT NULL DEFAULT FALSE,
  confidence_score NUMERIC(3, 2) CHECK (confidence_score >= 0 AND confidence_score <= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (document_id)
);

-- 4. validation_issues - Rule-based validation results
CREATE TABLE validation_issues (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  invoice_id UUID REFERENCES extracted_invoices(id) ON DELETE CASCADE,
  rule_code VARCHAR(50) NOT NULL,
  severity validation_severity NOT NULL,
  message TEXT NOT NULL,
  field_name VARCHAR(100),
  resolved BOOLEAN NOT NULL DEFAULT FALSE,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. document_corrections - Audit log for human corrections
CREATE TABLE document_corrections (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  invoice_id UUID REFERENCES extracted_invoices(id) ON DELETE CASCADE,
  field_path VARCHAR(200) NOT NULL,
  old_value JSONB,
  new_value JSONB NOT NULL,
  corrected_by UUID,
  corrected_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. document_embeddings - Vector embeddings for semantic search
CREATE TABLE document_embeddings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  embedding VECTOR(768) NOT NULL,
  content_summary TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (document_id)
);

-- 7. processing_jobs - BullMQ job tracking
CREATE TABLE processing_jobs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  job_id VARCHAR(100) NOT NULL UNIQUE,
  queue_name VARCHAR(100) NOT NULL,
  document_id UUID REFERENCES documents(id) ON DELETE SET NULL,
  job_type VARCHAR(50) NOT NULL,
  status job_status NOT NULL DEFAULT 'waiting',
  progress INTEGER NOT NULL DEFAULT 0 CHECK (progress >= 0 AND progress <= 100),
  error_message TEXT,
  payload JSONB,
  result JSONB,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- Indexes for Foreign Keys and Common Query Patterns
-- ============================================================================

-- documents indexes
CREATE INDEX idx_documents_status ON documents(status);
CREATE INDEX idx_documents_created_at ON documents(created_at DESC);
CREATE INDEX idx_documents_uploaded_by ON documents(uploaded_by);

-- document_pages_or_sheets indexes
CREATE INDEX idx_document_pages_document_id ON document_pages_or_sheets(document_id);
CREATE INDEX idx_document_pages_page_number ON document_pages_or_sheets(document_id, page_number);

-- extracted_invoices indexes
CREATE INDEX idx_extracted_invoices_vendor_name ON extracted_invoices(vendor_name);
CREATE INDEX idx_extracted_invoices_invoice_date ON extracted_invoices(invoice_date);
CREATE INDEX idx_extracted_invoices_invoice_number ON extracted_invoices(invoice_number);
CREATE INDEX idx_extracted_invoices_needs_review ON extracted_invoices(needs_review);
CREATE INDEX idx_extracted_invoices_confidence_score ON extracted_invoices(confidence_score);

-- validation_issues indexes
CREATE INDEX idx_validation_issues_document_id ON validation_issues(document_id);
CREATE INDEX idx_validation_issues_invoice_id ON validation_issues(invoice_id);
CREATE INDEX idx_validation_issues_rule_code ON validation_issues(rule_code);
CREATE INDEX idx_validation_issues_severity ON validation_issues(severity);
CREATE INDEX idx_validation_issues_resolved ON validation_issues(resolved);

-- document_corrections indexes
CREATE INDEX idx_document_corrections_document_id ON document_corrections(document_id);
CREATE INDEX idx_document_corrections_invoice_id ON document_corrections(invoice_id);
CREATE INDEX idx_document_corrections_corrected_at ON document_corrections(corrected_at DESC);

-- document_embeddings indexes (HNSW vector index created separately)

-- processing_jobs indexes
CREATE INDEX idx_processing_jobs_document_id ON processing_jobs(document_id);
CREATE INDEX idx_processing_jobs_queue_name ON processing_jobs(queue_name);
CREATE INDEX idx_processing_jobs_status ON processing_jobs(status);
CREATE INDEX idx_processing_jobs_job_type ON processing_jobs(job_type);
CREATE INDEX idx_processing_jobs_created_at ON processing_jobs(created_at DESC);

-- ============================================================================
-- Full-Text Search (tsvector + GIN indexes)
-- ============================================================================

-- Add tsvector column to extracted_invoices
ALTER TABLE extracted_invoices
  ADD COLUMN search_vector TSVECTOR
  GENERATED ALWAYS AS (
    setweight(to_tsvector('english', COALESCE(vendor_name, '')), 'A') ||
    setweight(to_tsvector('english', COALESCE(customer_name, '')), 'A') ||
    setweight(to_tsvector('english', COALESCE(invoice_number, '')), 'B') ||
    setweight(to_tsvector('english', COALESCE(vendor_address, '')), 'C') ||
    setweight(to_tsvector('english', COALESCE(customer_address, '')), 'C') ||
    setweight(to_tsvector('english', COALESCE(line_items::text, '')), 'D')
  ) STORED;

CREATE INDEX idx_extracted_invoices_search ON extracted_invoices USING GIN (search_vector);

-- Add tsvector column to document_pages_or_sheets
ALTER TABLE document_pages_or_sheets
  ADD COLUMN search_vector TSVECTOR
  GENERATED ALWAYS AS (
    setweight(to_tsvector('english', COALESCE(raw_text, '')), 'A') ||
    setweight(to_tsvector('english', COALESCE(parsed_rows::text, '')), 'B')
  ) STORED;

CREATE INDEX idx_document_pages_search ON document_pages_or_sheets USING GIN (search_vector);

-- ============================================================================
-- Vector Search (HNSW Index)
-- ============================================================================

-- HNSW index for fast approximate nearest neighbor search on embeddings
-- m=16, ef_construction=64 are good defaults for 768-dimensional vectors
CREATE INDEX idx_document_embeddings_hnsw
  ON document_embeddings
  USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

-- ============================================================================
-- Triggers for updated_at Timestamps
-- ============================================================================

-- Trigger function for updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply trigger to documents table
CREATE TRIGGER update_documents_updated_at
  BEFORE UPDATE ON documents
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Apply trigger to extracted_invoices table
CREATE TRIGGER update_extracted_invoices_updated_at
  BEFORE UPDATE ON extracted_invoices
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Apply trigger to document_pages_or_sheets table
CREATE TRIGGER update_document_pages_updated_at
  BEFORE UPDATE ON document_pages_or_sheets
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Apply trigger to processing_jobs table
CREATE TRIGGER update_processing_jobs_updated_at
  BEFORE UPDATE ON processing_jobs
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- Helper Functions
-- ============================================================================

-- Function to get document with full invoice data
CREATE OR REPLACE FUNCTION get_document_with_invoice(doc_id UUID)
RETURNS TABLE (
  document_id UUID,
  filename VARCHAR,
  status document_status,
  invoice_id UUID,
  invoice_number VARCHAR,
  invoice_date DATE,
  vendor_name VARCHAR,
  total_amount NUMERIC,
  confidence_score NUMERIC,
  needs_review BOOLEAN
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    d.id,
    d.filename,
    d.status,
    ei.id,
    ei.invoice_number,
    ei.invoice_date,
    ei.vendor_name,
    ei.total_amount,
    ei.confidence_score,
    ei.needs_review
  FROM documents d
  LEFT JOIN extracted_invoices ei ON ei.document_id = d.id
  WHERE d.id = doc_id;
END;
$$ LANGUAGE plpgsql;

-- Function to search invoices using full-text search
CREATE OR REPLACE FUNCTION search_invoices(query TEXT, limit_count INTEGER DEFAULT 20)
RETURNS TABLE (
  invoice_id UUID,
  document_id UUID,
  vendor_name VARCHAR,
  invoice_number VARCHAR,
  invoice_date DATE,
  total_amount NUMERIC,
  rank REAL
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    ei.id,
    ei.document_id,
    ei.vendor_name,
    ei.invoice_number,
    ei.invoice_date,
    ei.total_amount,
    ts_rank_cd(ei.search_vector, plainto_tsquery('english', query)) AS rank
  FROM extracted_invoices ei
  WHERE ei.search_vector @@ plainto_tsquery('english', query)
  ORDER BY rank DESC
  LIMIT limit_count;
END;
$$ LANGUAGE plpgsql;

-- Function to find similar documents using vector search
CREATE OR REPLACE FUNCTION find_similar_documents(
  query_embedding VECTOR(768),
  similarity_threshold REAL DEFAULT 0.7,
  limit_count INTEGER DEFAULT 10
)
RETURNS TABLE (
  document_id UUID,
  filename VARCHAR,
  content_summary TEXT,
  similarity REAL
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    d.id,
    d.filename,
    de.content_summary,
    1 - (de.embedding <=> query_embedding) AS similarity
  FROM document_embeddings de
  JOIN documents d ON d.id = de.document_id
  WHERE 1 - (de.embedding <=> query_embedding) >= similarity_threshold
  ORDER BY de.embedding <=> query_embedding
  LIMIT limit_count;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- Grants (adjust as needed for production)
-- ============================================================================

GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO postgres;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO postgres;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO postgres;