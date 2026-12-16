# Architecture

## System Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────────────────────────────────────┐
│                                    DOCUMENT INTELLIGENCE SYSTEM                                      │
│                                            (Turborepo Monorepo)                                       │
└─────────────────────────────────────────────────────────────────────────────────────────────────────┘

┌──────────────────┐         HTTPS/REST         ┌──────────────────┐         Internal          ┌──────────────────┐
│                  │ ◄────────────────────────► │                  │ ◄─────────────────────► │                  │
│   apps/web       │                            │   apps/api       │                         │  Worker Process  │
│   (Next.js 14)   │                            │   (Fastify)      │                         │  (BullMQ)        │
│                  │                            │                  │                         │                  │
│  • Upload UI     │                            │  • POST /upload  │                         │  ┌────────────┐  │
│  • Dashboard     │                            │  • GET /status   │                         │  │ Document   │  │
│  • Detail/Corr   │                            │  • GET /result   │                         │  │ Processor  │  │
│  • Search        │                            │  • POST /corr    │                         │  │  • PDF     │  │
│  • Login         │                            │  • POST /reproc  │                         │  │  • Image   │  │
│                  │                            │  • GET /search   │                         │  │  • XLSX    │  │
└────────┬─────────┘                            └────────┬─────────┘                         │  │  • CSV     │  │
         │                                               │                                   │  │  • OCR     │  │
         │                    ┌──────────────────────────┼───────────────────────────────────┤  │  • Extract │  │
         │                    │                          │                                   │  │  • Validate│  │
         ▼                    ▼                          ▼                                   │  └─────┬──────┘  │
┌─────────────────┐  ┌─────────────────┐      ┌─────────────────┐                          │        │          │
│  Local FS       │  │   Redis 7       │      │  PostgreSQL 16  │                          │        ▼          │
│  (uploads/)     │  │   (BullMQ)      │      │   + pgvector    │                          │  ┌────────────┐   │
│                 │  │                 │      │                 │                          │  │ Embedding  │   │
│  • PDF          │  │  • document     │      │  ┌───────────┐  │                          │  │ Generator  │   │
│  • Images       │  │    Processing   │      │  │documents  │  │                          │  │  • Gemini  │   │
│  • XLSX/CSV     │  │  • embedding    │      │  │pages/sheets│ │                          │  │    Embed   │   │
│                 │  │    Generation   │      │  │invoices   │  │                          │  │  • pgvector│   │
└─────────────────┘  └─────────────────┘      │  │issues     │  │                          │  └────────────┘   │
         │                     │              │  │corrections│  │                          │        │          │
         │                     │              │  │embeddings │  │                          │        ▼          │
         │                     │              │  │jobs       │  │                          │  ┌────────────┐   │
         │                     │              │  └───────────┘  │                          │  │  External  │   │
         │                     │              │        │        │                          │  │  Services  │   │
         │                     │              │        ▼        │                          │  │            │   │
         │                     │              │  ┌───────────┐  │                          │  │ • Gemini   │   │
         │                     │              │  │  Indexes  │  │                          │  │   1.5 Flash│   │
         │                     │              │  │  • GIN    │  │                          │  │   Embedding│   │
         │                     │              │  │  • HNSW   │  │                          │  └────────────┘   │
         │                     │              │  └───────────┘  │                          └──────────────────┘
         │                     │              └─────────────────┘
         ▼                     ▼
┌─────────────────────────────────────────────────────────────────────────────────────────────────────┐
│                                          packages/shared                                              │
│                    (Types, Zod Schemas, Constants, Validation, Utilities)                           │
│                    Single source of truth for: types, schemas, validation rules                     │
└─────────────────────────────────────────────────────────────────────────────────────────────────────┘
```

## Overview
The system is a Turborepo monorepo with a Next.js frontend, Fastify API, BullMQ workers, PostgreSQL + pgvector, Redis, and local filesystem storage.

## Components
- **apps/web**: Next.js UI for upload, document status/detail, validation issues, corrections, and search.
- **apps/api**: Fastify REST API, auth middleware (Better Auth JWT verification), DB access, and queue producers.
- **packages/shared**: shared TS types, Zod schemas, constants, and validation helpers.
- **Worker process** (`apps/api/src/worker.ts`): BullMQ workers for document processing and embedding generation.

## Data flow
1. User uploads file(s) to `POST /api/documents/upload`.
2. API validates type/size, stores file in local `uploads/`, creates `documents` + `processing_jobs` rows, enqueues BullMQ job.
3. Document worker:
   - Parses PDF/images/spreadsheets.
   - Uses Tesseract.js OCR; for scanned PDFs renders pages to PNG via pdfjs-dist + @napi-rs/canvas and preprocesses with sharp.
   - Calls Gemini 1.5 Flash for structured extraction.
   - Validates math/required fields/cross-document duplicates.
   - Persists `extracted_invoices`, `document_pages_or_sheets`, `validation_issues`.
   - Queues embedding generation.
4. Embedding worker generates Gemini embedding and upserts `document_embeddings` (pgvector).
5. Frontend polls/list-fetches API for status/results and uses search endpoint.

## Storage
- Files: local filesystem (`UPLOAD_DIR`, default ./uploads)
- Metadata/extractions/validation/corrections: PostgreSQL
- Vectors: PostgreSQL pgvector (`document_embeddings.embedding vector(768)`)
- Queue state/jobs: Redis (BullMQ)

## Search
- `GET /api/search` supports keyword filters and semantic ranking.
- Semantic ranking uses Gemini embedding for query text and pgvector cosine distance (`<=>`) with score `1 - distance`.

## Security/ops notes
- API key auth supported via `x-api-key`; Bearer JWT verification path included.
- Env vars validated via Zod on startup.
- No fake secrets in repo; use `.env.example`.

## Environment Configuration

**Single source of truth:** The root `.env` file (copied from `.env.example`) is the only environment file. Both API and Web consume it.

- **Root `.env`** → loaded by API explicitly via `dotenv.config({ path: join(rootDir, '.env') })` in `apps/api/src/config/env.ts`
- **Web** → uses `NEXT_PUBLIC_*` variables from root `.env` (Next.js loads it automatically from project root)

### Required Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `GEMINI_API_KEY` | Google Gemini API key (extraction + embeddings) | — |
| `DATABASE_URL` | PostgreSQL + pgvector connection | `postgresql://postgres:postgres@localhost:5432/document_intelligence?schema=public` |
| `REDIS_URL` | Redis connection for BullMQ | `redis://localhost:6379` |
| `BETTER_AUTH_SECRET` | Session secret (≥32 chars) | — |
| `BETTER_AUTH_URL` | API base URL | `http://localhost:3000` |
| `WEB_URL` | Frontend URL (CORS) | `http://localhost:3001` |
| `NEXT_PUBLIC_API_URL` | API base for web client | `http://localhost:3000/api` |
| `NODE_ENV` | Environment | `development` |
| `PORT` | API port | `3000` |
| `UPLOAD_DIR` | Local file storage | `./uploads` |

> **Do not create** `apps/api/.env` or `apps/web/.env` — they are ignored and cause drift.
