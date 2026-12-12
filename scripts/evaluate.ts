/**
 * Basic evaluation harness (manual-run).
 * Usage:
 *   pnpm --filter @document-intelligence/api exec tsx ../../scripts/evaluate.ts --dataset ./scripts/eval-sample.json
 *
 * Dataset format (JSON array):
 * [{ "file": "path/to/invoice.pdf", "expected": { "invoice_number": "...", "total": 123.45, ... } }]
 *
 * This script prints per-field matches and aggregate accuracy. It does NOT fabricate results.
 */
import fs from 'node:fs/promises';
import path from 'node:path';

type Case = { file: string; expected: Record<string, unknown> };

function arg(name: string) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const datasetPath = arg('--dataset');
  if (!datasetPath) throw new Error('Missing --dataset <path>');
  const raw = await fs.readFile(datasetPath, 'utf8');
  const cases = JSON.parse(raw) as Case[];
  if (!Array.isArray(cases)) throw new Error('Dataset must be a JSON array');

  const apiBase = process.env.API_BASE_URL || 'http://localhost:3000/api';
  let totalFields = 0;
  let matchedFields = 0;
  const perField: Record<string, { total: number; matched: number }> = {};

  for (const c of cases) {
    const abs = path.resolve(path.dirname(datasetPath), c.file);
    const buf = await fs.readFile(abs);
    const form = new FormData();
    form.append('file', new Blob([buf]), path.basename(abs));

    const uploadRes = await fetch(`${apiBase}/documents/upload`, { method: 'POST', body: form });
    const uploadJson: any = await uploadRes.json();
    if (!uploadRes.ok) throw new Error(`Upload failed for ${c.file}: ${JSON.stringify(uploadJson)}`);
    const docId = uploadJson?.data?.documents?.[0]?.document?.id;
    if (!docId) throw new Error(`No document id for ${c.file}`);

    // poll for completion
    let result: any = null;
    for (let i = 0; i < 60; i++) {
      await new Promise(r => setTimeout(r, 2000));
      const res = await fetch(`${apiBase}/documents/${docId}/result`);
      result = await res.json();
      const status = result?.data?.document?.status;
      if (status === 'completed' || status === 'needs_review' || status === 'failed') break;
    }

    const actual = result?.data?.invoice || {};
    for (const [k, expected] of Object.entries(c.expected || {})) {
      totalFields++;
      perField[k] ??= { total: 0, matched: 0 };
      perField[k].total++;
      const got = actual[k];
      const ok = JSON.stringify(got) === JSON.stringify(expected);
      if (ok) { matchedFields++; perField[k].matched++; }
      console.log(`[${path.basename(c.file)}] ${k}: ${ok ? 'MATCH' : 'MISS'} expected=${JSON.stringify(expected)} got=${JSON.stringify(got)}`);
    }
  }

  const summary = {
    cases: cases.length,
    total_fields: totalFields,
    matched_fields: matchedFields,
    field_accuracy: totalFields ? matchedFields / totalFields : null,
    per_field: Object.fromEntries(Object.entries(perField).map(([k,v]) => [k, { ...v, accuracy: v.total ? v.matched / v.total : null }]))
  };
  console.log('\nSUMMARY');
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
