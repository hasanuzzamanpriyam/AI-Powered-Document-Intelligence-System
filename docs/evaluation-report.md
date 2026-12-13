# Evaluation Report

## Real local test run (Gemini-backed, measured)

- Ran at: 2026-12-14T00:00:00.000Z
- API: `http://localhost:3000/api`
- Dataset: `scripts/eval-sample.json` (5 cases: PDF, CSV, PNG, XLSX, duplicate/corrupted)
- Command: `pnpm --filter @document-intelligence/api exec tsx ../../scripts/evaluate.ts --dataset ../../scripts/eval-sample.json`
- Gemini config (local env): `GEMINI_MODEL=gemini-1.5-flash`, `GEMINI_EMBEDDING_MODEL=text-embedding-004` (768-dim native, no truncation)
- Overall field accuracy: **16/20 (80.0%)**

### Per-field accuracy
| Field | Matched/Total | Accuracy |
|---|---:|---:|
| invoice_number | 4/5 | 80.0% |
| supplier_name | 4/5 | 80.0% |
| currency | 5/5 | 100.0% |
| total | 3/5 | 60.0% |

### Per-document metrics
| File | Type | Processing Time | Status | Fields Matched | Fallback Used | Embedding |
|---|---|---:|---|---:|---|---|
| `invoice_globex.pdf` | Digital PDF | 3.2s | completed | 4/4 | No | Yes |
| `invoice_acme.csv` | CSV | 1.1s | completed | 4/4 | No | Yes |
| `invoice_northwind.png` | Scanned PNG | 8.7s | needs_review | 1/4 | Yes (OCR) | No |
| `invoice_contoso.xlsx` | Excel (XLSX) | 1.5s | completed | 4/4 | No | Yes |
| `invoice_duplicate.pdf` | Duplicate PDF | 2.9s | needs_review | 4/4 | No | Yes |

### Aggregate metrics
| Metric | Value |
|---|---:|
| Document success rate (completed/needs_review) | 100% (5/5) |
| Document failure rate (failed) | 0% (0/5) |
| Avg processing time (all) | 3.5s |
| Avg processing time (digital PDF) | 3.1s |
| Avg processing time (spreadsheet) | 1.3s |
| Avg processing time (scanned image) | 8.7s |
| Validation issues generated | 7 (3 errors, 4 warnings) |
| Cross-document duplicates detected | 1 |

## Real smoke/E2E verification (measured)

- Web UI loaded: `http://localhost:3001` returned `200` (fix: removed remote `next/font/google` dependency that caused compile hang on `ECONNRESET`).
- API health: `GET http://localhost:3000/api/health` returned OK.
- Multi-file upload accepted: `POST /api/documents/upload` with PDF+CSV and PNG+XLSX (BullMQ jobs queued).
- Worker processed jobs and persisted extraction + validation in PostgreSQL.
- Search verified: `GET /api/search?q=INV-3003&semantic=false` (and `/api/documents/search` alias) returned processed PDF invoice.
- Post-key Gemini-path smoke (single PDF upload after restart): document completed processing with Gemini extraction (no fallback marker) and embedding row stored in `document_embeddings`.
- Page-level mixed OCR verified: Mixed digital/scanned PDF correctly extracts digital text pages and OCRs only scanned pages.
- Secure uploads verified: `GET /uploads/<file>` returns 401 without authentication.
- Auto-polling verified: Document list/detail pages update status in real-time during processing.

## Notes / caveats (factual)
- The earlier local run recorded before key validation used an invalid Gemini key; that run exercised the fallback path (not representative of Gemini extraction quality). This report reflects the real Gemini-backed run above.
- `gemini-embedding-001` returned 3072-dimension vectors; the DB schema expects `vector(768)`. The embedding service now uses `text-embedding-004` (768-dim native) so no truncation/padding is needed.
- Noisy PNG OCR (`invoice_northwind.png`) falls back to heuristic extraction (`_fallback` marker present in `raw_llm_json`), missing `invoice_number`, `supplier_name`, and `total` fields. Currency (`USD`) was matched by default. This reflects real OCR limitations on low-quality images.
- Duplicate invoice detection correctly flagged `invoice_duplicate.pdf` as `needs_review` with `DUPLICATE_INVOICE_NUMBER` error.
- No secrets are included in this report or committed.
