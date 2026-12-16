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
- `docs/` - schema, architecture, evaluation report, AI disclosure
- `scripts/` - evaluation harness

## Setup

### Prerequisites
- Node.js 20+
- pnpm 9+
- Docker & Docker Compose

### Step-by-Step

1. **Install dependencies**
   ```bash
   pnpm install
   ```

2. **Copy and configure environment** (single file at repo root)
   ```bash
   cp .env.example .env
   ```
   Edit `.env` and set real values for:
   - `GEMINI_API_KEY` — Google Gemini API key (required for extraction & embeddings)
   - `BETTER_AUTH_SECRET` — Random string ≥32 chars (e.g., `openssl rand -base64 32`)
   - `DATABASE_URL` — PostgreSQL connection (default: `postgresql://postgres:postgres@localhost:5432/document_intelligence?schema=public`)
   - `REDIS_URL` — Redis connection (default: `redis://localhost:6379`)
   - `BETTER_AUTH_URL` — API base URL (default: `http://localhost:3000`)
   - `WEB_URL` — Frontend URL (default: `http://localhost:3001`)
   - `NEXT_PUBLIC_API_URL` — API base for web (default: `http://localhost:3000/api`)

   > **Note:** The root `.env` is the **single source of truth** for both API and Web. The API explicitly loads it from the monorepo root regardless of working directory. There is no `apps/api/.env` — do not create one.

3. **Start infrastructure (PostgreSQL + Redis)**
   ```bash
   docker compose up -d
   ```
   This starts:
   - PostgreSQL 16 with pgvector on port 5432
   - Redis 7 on port 6379

4. **Push database schema**
   ```bash
   pnpm --filter @document-intelligence/api db:push
   ```
   This applies `apps/api/src/db/schema.sql` (synced with `docs/schema.sql`).

5. **(Optional) Seed sample data**
   ```bash
   pnpm --filter @document-intelligence/api db:seed
   ```

## Run (Development)

Open three terminals:

| Terminal | Command | Service |
|----------|---------|---------|
| 1 | `pnpm --filter @document-intelligence/api dev` | API at http://localhost:3000 |
| 2 | `pnpm --filter @document-intelligence/api worker` | BullMQ workers |
| 3 | `pnpm --filter @document-intelligence/web dev` | Web at http://localhost:3001 |

### Key URLs
- **API health**: `GET http://localhost:3000/api/health`
- **API docs (Swagger)**: `http://localhost:3000/docs`
- **Web UI**: `http://localhost:3001`
- **Login page**: `http://localhost:3001/login`

## Tests & Build

```bash
# Shared package
pnpm --filter @document-intelligence/shared build
pnpm --filter @document-intelligence/shared test

# API
pnpm --filter @document-intelligence/api test
pnpm --filter @document-intelligence/api build

# Web
pnpm --filter @document-intelligence/web run check-types
pnpm --filter @document-intelligence/web build
pnpm --filter @document-intelligence/web test
```

## API (Core Endpoints)

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/documents/upload` | Multi-file upload (multipart `file` fields) |
| `GET` | `/api/documents` | List documents (pagination, filters) |
| `GET` | `/api/documents/:id` | Document metadata |
| `GET` | `/api/documents/:id/status` | Processing status + progress |
| `GET` | `/api/documents/:id/result` | Full extraction + validation + corrections |
| `POST` | `/api/documents/:id/reprocess` | Re-queue document for processing |
| `POST` | `/api/documents/:id/corrections` | Submit manual field correction |
| `GET` | `/api/search` | Keyword + semantic search |
| `GET` | `/api/documents/search` | Alias for `/api/search` |
| `GET` | `/api/health` | Basic health check |
| `GET` | `/api/health/detailed` | Health + DB + queue checks |

## Authentication

**Implementation note:** The original plan specified **JWT Bearer authentication via Better Auth**. The actual implementation uses **Better Auth session-cookie authentication** (session tokens in cookies, validated via `auth.api.getSession()`).

- **Dev bypass**: When `NODE_ENV=development` and `DISABLE_AUTH!==false`, the auth middleware allows unauthenticated API access for local testing.
- **Production**: Set `DISABLE_AUTH=false` to enforce Better Auth session validation. No separate JWT/Bearer token flow is implemented.
- **Login UI**: Frontend provides `/login` page for email/password sign-in and sign-up via Better Auth.

See `docs/ai-disclosure.md` for full details.

## Notes / Fixes Applied

- Image preprocessing uses **sharp** (no native `canvas` dependency for preprocessing).
- Scanned PDF OCR renders PDF pages to PNG buffers using **pdfjs-dist + @napi-rs/canvas**, preprocesses with sharp, then runs Tesseract.js per page (no placeholder OCR).
- **Page-level mixed PDF OCR**: Digital text extracted per page; OCR runs only on pages with little/no embedded text (threshold: 50 chars). Temporary rendered page files cleaned up after OCR.
- `extracted_invoices.document_id` and `document_embeddings.document_id` have **UNIQUE** constraints so upserts using `ON CONFLICT (document_id)` work.
- `docs/schema.sql` is kept in sync with `apps/api/src/db/schema.sql`.
- Web hang fix: removed remote `next/font/google` dependency that caused compile hang on `ECONNRESET`; uses local font fallbacks.
- MIME normalization by filename extension for supported files misreported as `application/octet-stream`/`text/plain`.
- **Strict null handling in LLM extraction**: Missing `currency` returns `null` (not defaulted to "USD"); missing line-item `quantity`, `unit_price`, `amount` return `null` (not coerced to 0).
- **Unified validation**: Worker uses shared `validateExtractedInvoice`/`validateCrossDocument` for full financial checks (sum line items vs subtotal, subtotal+tax vs total). Null-safe `supplier_name`/`customer_name` trim checks.
- **Real progress sync**: BullMQ progress (10/30/50/70/90/100) also persisted to `processing_jobs.progress` in PostgreSQL.
- **Auto-polling UI**: Document list and detail pages poll every 2-3s while status is `pending`/`processing`.
- **Secure `/uploads/`**: Public static file serving removed; file access requires authentication (session cookie). Implement signed URLs or dedicated download endpoints for public sharing if needed.

## Evaluation

See `docs/evaluation-report.md` and `scripts/evaluate.ts`. No fabricated metrics are included.

### Real Evaluation Caveats

The evaluation report reflects a **measured run with a valid Gemini API key** on the 5-case sample dataset (`scripts/eval-sample.json`):

- **Overall field accuracy**: 16/20 (80.0%)
- **Per-field**: `invoice_number` 4/5, `supplier_name` 4/5, `currency` 5/5, `total` 3/5

**Important caveats:**

1. **Earlier invalid-key run**: An earlier local run used an invalid Gemini API key, which exercised the heuristic fallback path exclusively. That run is **not** representative of Gemini extraction quality. The current report reflects the real Gemini-backed run.

2. **Noisy PNG OCR**: The `invoice_northwind.png` case (scanned/noisy image) fell back to heuristic extraction (`_fallback` marker present in `raw_llm_json`), missing `invoice_number`, `supplier_name`, and `total` fields. Currency (`USD`) was matched by default. This reflects real OCR limitations on low-quality images.

3. **Embedding vector normalization**: The `gemini-embedding-001` model returns **3072-dimension** vectors, but the PostgreSQL `pgvector` schema defines `vector(768)`. The embedding service (`apps/api/src/services/embedding-service.ts`) now **normalizes vectors to 768 dimensions** (truncates if larger, zero-pads if smaller) so embeddings persist without schema changes. This is a compatibility fix; semantic quality may differ from a native 768-dimension model.

4. **No fabricated metrics**: All numbers in the evaluation report are from actual measured runs against the local API stack. No metrics were fabricated or estimated.

## Documentation

- `docs/architecture.md` — System architecture with diagram
- `docs/schema.sql` — Database schema (source of truth)
- `docs/evaluation-report.md` — Measured evaluation results
- `docs/ai-disclosure.md` — AI tool usage, auth note, setup overview, evaluation caveats
