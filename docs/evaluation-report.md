# Evaluation Report

## Real local test run (measured)

- Ran at: 2026-12-12T18:55:40.887Z
- API: http://localhost:3000/api
- Dataset: `scripts/eval-sample.json` (3 cases)
- Command: `pnpm --filter @document-intelligence/api exec tsx ../../scripts/evaluate.ts --dataset ../../scripts/eval-sample.json`
- Overall field accuracy: **6/12 (50.0%)**

### Per-field accuracy
| Field | Matched/Total | Accuracy |
|---|---:|---:|
| invoice_number | 1/3 | 33.3% |
| supplier_name | 1/3 | 33.3% |
| currency | 3/3 | 100.0% |
| total | 1/3 | 33.3% |

### Case outcomes
| File | Document status | Notes |
|---|---|---|
| invoice_globex.pdf | needs_review | 4/4 expected fields matched (invoice_number/supplier_name/currency/total). |
| invoice_acme.csv | needs_review | CSV row was partially mis-mapped by fallback extraction (currency matched, other target fields missed). |
| invoice_northwind.png | needs_review | OCR text was noisy; fallback extraction could not reliably recover target fields. |

### Smoke test (manual API run, same local stack)
- Uploaded `invoice_globex.pdf` + `invoice_acme.csv` via `POST /api/documents/upload` (multi-file): both accepted and processed.
- Uploaded `invoice_northwind.png` + `invoice_contoso.xlsx`: both accepted and processed.
- Worker processed jobs asynchronously (BullMQ) and persisted results/validation in PostgreSQL.
- Search endpoint verified: `GET /api/search?q=INV-3003&semantic=false` (and `/api/documents/search` alias) returned the processed PDF invoice.
- Web UI loaded at `http://localhost:3001` after removing remote Google font fetch dependency; API health at `http://localhost:3000/api/health` returned OK.

## Environment / caveat
- This run used local Docker Postgres/Redis and local API+worker+web.
- The provided Gemini API key returned `API key not valid` from Google Generative Language API, so LLM extraction/embeddings fell back to heuristic extraction (semantic ranking may be unavailable). The pipeline still completed and stored validation/results.

## How to reproduce
1. `docker compose up -d`
2. Set `.env` (`GEMINI_API_KEY`, DB/Redis/auth vars)
3. `pnpm --filter @document-intelligence/api db:push`
4. Start: `pnpm --filter @document-intelligence/api dev`, `pnpm --filter @document-intelligence/api worker`, `pnpm --filter @document-intelligence/web dev`
5. Run: `pnpm --filter @document-intelligence/api exec tsx ../../scripts/evaluate.ts --dataset ../../scripts/eval-sample.json`
