# Evaluation Report

## Status
No end-to-end evaluation metrics were executed in this environment because required runtime services/credentials (PostgreSQL, Redis, Gemini API key) were not started here.

## What is verified
- Shared and API packages build/typecheck in this workspace state.
- Targeted API service/worker tests pass (file processing, validation, document service, LLM/embedding mocks, worker flow).
- Core endpoints and frontend pages are implemented.

## How to produce real metrics (required for submission evidence)
1. Start infra: `docker compose up -d`
2. Configure `.env` with real `GEMINI_API_KEY` and auth secrets.
3. Push schema: `pnpm --filter @document-intelligence/api db:push`
4. Seed (optional): `pnpm --filter @document-intelligence/api db:seed`
5. Start API: `pnpm --filter @document-intelligence/api dev`
6. Start worker: `pnpm --filter @document-intelligence/api worker`
7. Start web: `pnpm --filter @document-intelligence/web dev`
8. Run evaluation script on a labeled dataset:
   `pnpm --filter @document-intelligence/api exec tsx ../../scripts/evaluate.ts --dataset ./scripts/eval-sample.json`

## Metrics to capture
- Field-level extraction accuracy (precision/recall/F1 per field)
- Document-level exact-match rate
- Validation precision/recall (on labeled invalid cases)
- Processing latency (p50/p95)
- Search relevance (manual judging or labeled queries: Recall@k / nDCG)

## Notes
- This report intentionally contains no fabricated numbers.
