# AI-Powered Document Intelligence System

Monorepo for uploading invoices/documents (PDF, images, spreadsheets), extracting structured invoice data with Gemini, validating/cross-verifying results, and searching documents with keyword + semantic (pgvector) search.

## Stack
- **Monorepo:** Turborepo + pnpm workspaces
- **API:** Node.js + TypeScript + Fastify
- **Queue:** BullMQ + Redis
- **DB:** PostgreSQL 16 + pgvector
- **Frontend:** Next.js + React + Tailwind
- **AI:** Gemini 1.5 Flash (extraction) + Gemini embedding model (768-dim vectors)
- **Storage:** Local filesystem (`uploads/`)
- **OCR:** Tesseract.js + sharp preprocessing (scanned PDFs rendered via pdfjs-dist + @napi-rs/canvas)

## Repo Layout
- `apps/api` - Fastify API + workers
- `apps/web` - Next.js frontend
- `packages/shared` - shared types/schemas/constants/validation
- `docs/` - schema, architecture, evaluation report
- `scripts/` - evaluation harness

## Setup
1. Install deps
   ```bash
   pnpm install
   ```
2. Copy env
   ```bash
   cp .env.example .env
   ```
   Set real values for `GEMINI_API_KEY`, `BETTER_AUTH_SECRET`, DB/Redis URLs as needed.
3. Start infra
   ```bash
   docker compose up -d
   ```
4. Push schema
   ```bash
   pnpm --filter @document-intelligence/api db:push
   ```
5. (Optional) seed
   ```bash
   pnpm --filter @document-intelligence/api db:seed
   ```

## Run
- API: `pnpm --filter @document-intelligence/api dev` (http://localhost:3000)
- Worker: `pnpm --filter @document-intelligence/api worker`
- Web: `pnpm --filter @document-intelligence/web dev` (http://localhost:3001)

## Tests / Build
- `pnpm --filter @document-intelligence/shared build`
- `pnpm --filter @document-intelligence/api test`
- `pnpm --filter @document-intelligence/api build`
- `pnpm --filter @document-intelligence/web build`

## API (core)
- `POST /api/documents/upload` (multipart, supports multiple files via `file` fields)
- `GET /api/documents`
- `GET /api/documents/:id/status`
- `GET /api/documents/:id/result`
- `POST /api/documents/:id/corrections`
- `POST /api/documents/:id/reprocess`
- `GET /api/search?q=...&semantic=true&supplier_name=...&status=...`

## Notes / Fixes Applied
- Image preprocessing uses **sharp** (no native `canvas` dependency for preprocessing).
- Scanned PDF OCR renders PDF pages to PNG buffers using **pdfjs-dist + @napi-rs/canvas**, preprocesses with sharp, then runs Tesseract.js per page (no placeholder OCR).
- `extracted_invoices.document_id` and `document_embeddings.document_id` have **UNIQUE** constraints so upserts using `ON CONFLICT (document_id)` work.
- `docs/schema.sql` is kept in sync with `apps/api/src/db/schema.sql`.

## Evaluation
See `docs/evaluation-report.md` and `scripts/evaluate.ts`. No fabricated metrics are included.
