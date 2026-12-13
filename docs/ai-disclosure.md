# AI Disclosure & Development Assistance

## AI Tools Used in Development

This project was developed with assistance from AI coding tools. Below is a transparent disclosure of how AI was used.

### OpenCode (Primary Development Agent)

OpenCode was the primary AI agent used for:
- Architecture design and planning
- Code generation for all packages (API, Web, Shared)
- Database schema design
- API route implementation
- Frontend component creation
- Test writing
- Documentation generation

### Prompt Engineering for LLM Extraction

The core AI extraction prompt used with Google Gemini was iteratively refined:

**Initial Prompt Strategy:**
- Zero-shot extraction with strict JSON schema
- Explicit instruction to return `null` for uncertain fields
- Few-shot examples added for common invoice formats

**Prompt Evolution:**
1. Added explicit "NEVER guess or invent values" rule
2. Included examples showing partial extraction
3. Specified ISO date and currency formats
4. Added line item structure with nullable fields
5. Requested confidence scoring in response

**Final Prompt Structure:**
```
You are an expert invoice data extractor. Extract structured invoice data...

RULES:
- If a field is missing, unclear, or uncertain, return null for that field - NEVER guess or invent values
- For line_items, return null if no line items are clearly identifiable
- For dates, use ISO format (YYYY-MM-DD) or null
- For currency, use ISO 4217 3-letter codes or null
- Numbers should be numeric values, not strings
- Only extract data that is explicitly present in the text
```

### Code Generation Patterns

AI assistance followed these patterns:
1. **Specification-first**: Design docs created before implementation
2. **Test-driven**: Failing tests written before implementation
3. **Incremental**: Small, focused commits with clear scope
4. **Type-safe**: TypeScript strict mode throughout
5. **Shared types**: Single source of truth in `@document-intelligence/shared`

### Human Review & Verification

All AI-generated code was:
- Reviewed for correctness and security
- Tested against actual file formats
- Validated against database schema
- Checked for error handling completeness
- Verified against API contracts

### Limitations & Known Issues

1. **OCR Accuracy**: Tesseract.js accuracy varies with image quality; preprocessing helps but isn't perfect
2. **LLM Hallucination**: Despite strict prompting, occasional hallucinations occur; validation layer catches most
3. **Cross-document Verification**: Currently compares only invoice numbers; could be expanded to fuzzy matching
4. **Scalability**: Single-worker embedding generation; would need horizontal scaling for production volumes

### Attribution

- OpenCode: Primary development agent
- Google Gemini: LLM for extraction and embeddings
- Tesseract.js: OCR engine
- All open-source libraries used per their licenses

---

## Auth Implementation Note

**Plan vs. Implementation Mismatch:**

The original implementation plan specified **JWT authentication via Better Auth**. However, the actual implementation uses **Better Auth session-cookie authentication** (session tokens stored in cookies, validated via `auth.api.getSession()`) with a development bypass when `NODE_ENV=development` and `DISABLE_AUTH!==false`.

- **Plan**: JWT Bearer token authentication
- **Implemented**: Session cookie authentication with Better Auth
- **Impact**: The API uses cookie-based sessions, not JWT Bearer tokens in Authorization headers. The Swagger/OpenAPI docs were generated with both `cookieAuth` and `bearerAuth` schemes, but only `cookieAuth` is enforced in the middleware.
- **Development convenience**: The auth middleware includes a bypass for local development to allow unauthenticated API testing.

This is a documented deviation from the plan. For production deployment, the dev bypass should be removed (`DISABLE_AUTH=false`) and proper session management via Better Auth should be used.

---

## Local Setup & Run Overview

### Prerequisites
- Node.js 20+
- pnpm 9+
- Docker & Docker Compose

### Quick Start

```bash
# 1. Install dependencies
pnpm install

# 2. Start PostgreSQL + Redis
docker compose up -d

# 3. Copy and configure environment
cp .env.example .env
# Edit .env with your GEMINI_API_KEY, BETTER_AUTH_SECRET, DATABASE_URL, REDIS_URL

# 4. Push database schema
pnpm --filter @document-intelligence/api db:push

# 5. (Optional) Seed sample data
pnpm --filter @document-intelligence/api db:seed

# 6. Start development servers (three terminals)
# Terminal 1: API
pnpm --filter @document-intelligence/api dev
# Terminal 2: Worker
pnpm --filter @document-intelligence/api worker
# Terminal 3: Web
pnpm --filter @document-intelligence/web dev
```

### Service URLs
- API: http://localhost:3000 (health: `/api/health`)
- Web: http://localhost:3001
- API Docs (Swagger): http://localhost:3000/docs

---

## Real Evaluation Caveats

The evaluation report (`docs/evaluation-report.md`) reflects a **measured run with a valid Gemini API key** on the 5-case sample dataset (`scripts/eval-sample.json`):

- **Overall field accuracy**: 16/20 (80.0%)
- **Per-field**: `invoice_number` 4/5, `supplier_name` 4/5, `currency` 5/5, `total` 3/5

### Important Caveats

1. **Earlier invalid-key run**: An earlier local run used an invalid Gemini API key, which exercised the heuristic fallback path exclusively. That run is **not** representative of Gemini extraction quality. The current report reflects the real Gemini-backed run.

2. **Noisy PNG OCR**: The `invoice_northwind.png` case (scanned/noisy image) fell back to heuristic extraction (`_fallback` marker present in `raw_llm_json`), missing `invoice_number`, `supplier_name`, and `total` fields. Currency (`USD`) was matched by default. This reflects real OCR limitations on low-quality images.

3. **Embedding vector normalization**: The `gemini-embedding-001` model returns **3072-dimension** vectors, but the PostgreSQL `pgvector` schema defines `vector(768)`. The embedding service (`apps/api/src/services/embedding-service.ts`) now **normalizes vectors to 768 dimensions** (truncates if larger, zero-pads if smaller) so embeddings persist without schema changes. This is a compatibility fix; semantic quality may differ from a native 768-dimension model.

4. **No fabricated metrics**: All numbers in the evaluation report are from actual measured runs against the local API stack. No metrics were fabricated or estimated.