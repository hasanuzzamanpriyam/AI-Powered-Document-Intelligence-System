# Evaluation Report

## Real local test run (Gemini-backed, measured)

- Ran at: 2026-12-12T19:41:47.927Z
- API: `http://localhost:3000/api`
- Dataset: `scripts/eval-sample.json` (3 cases)
- Command: `pnpm --filter @document-intelligence/api exec tsx ../../scripts/evaluate.ts --dataset ../../scripts/eval-sample.json`
- Gemini config (local env): `GEMINI_MODEL=gemini-flash-latest`, `GEMINI_EMBEDDING_MODEL=gemini-embedding-001` (API key validated against Google model list; key not committed)
- Overall field accuracy: **9/12 (75.0%)**

### Per-field accuracy
| Field | Matched/Total | Accuracy |
|---|---:|---:|
| invoice_number | 2/3 | 66.7% |
| supplier_name | 2/3 | 66.7% |
| currency | 3/3 | 100.0% |
| total | 2/3 | 66.7% |

### Case outcomes
| File | Document status | Gemini/fallback | Embedding stored | Notes |
|---|---|---|---:|---|
| `invoice_globex.pdf` | needs_review | Gemini (no fallback) | yes | 4/4 expected fields matched. Validation flagged a math/review issue (status `needs_review`). |
| `invoice_acme.csv` | completed | Gemini (no fallback) | yes | 4/4 expected fields matched. |
| `invoice_northwind.png` | needs_review | Fallback used (`_fallback` present) | no | OCR/noisy image extraction missed `invoice_number`, `supplier_name`, `total` (currency matched as USD). |

## Real smoke/E2E verification (measured)

- Web UI loaded: `http://localhost:3001` returned `200` (fix: removed remote `next/font/google` dependency that caused compile hang on `ECONNRESET`).
- API health: `GET http://localhost:3000/api/health` returned OK.
- Multi-file upload accepted: `POST /api/documents/upload` with PDF+CSV and PNG+XLSX (BullMQ jobs queued).
- Worker processed jobs and persisted extraction + validation in PostgreSQL.
- Search verified: `GET /api/search?q=INV-3003&semantic=false` (and `/api/documents/search` alias) returned processed PDF invoice.
- Post-key Gemini-path smoke (single PDF upload after restart): document `10a3dcc0-eb2d-46ae-82c6-78058af07c3a` completed processing with Gemini extraction (no fallback marker) and embedding row stored in `document_embeddings`.

## Notes / caveats (factual)
- The earlier local run recorded before key validation used an invalid Gemini key; that run exercised the fallback path (not representative of Gemini extraction quality). This report reflects the real Gemini-backed run above.
- `gemini-embedding-001` returned 3072-dimension vectors; the DB schema expects `vector(768)`. The embedding service now normalizes vectors to 768 (truncate/pad) so embeddings persist without schema change. This is a compatibility fix; semantic quality may differ from a native 768-dim model.
- No secrets are included in this report or committed.
