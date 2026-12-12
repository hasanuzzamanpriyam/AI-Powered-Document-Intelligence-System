-- ============================================================================
-- Migration 001: Initial Schema
-- ============================================================================
-- This migration applies the complete initial schema from schema.sql
-- Run this migration to create all tables, indexes, triggers, and functions
-- ============================================================================

-- The actual schema is defined in ../schema.sql
-- This migration file exists for version tracking and can reference the main schema
-- In practice, you would run: psql -d document_intelligence -f src/db/schema.sql

-- For programmatic migrations, the schema.sql content would be embedded here
-- or you would use a migration tool like node-pg-migrate

-- This file serves as a placeholder for the migration system
-- The real schema application happens via the db:push script

SELECT 'Migration 001: Initial schema - see ../schema.sql for full schema' AS migration_note;