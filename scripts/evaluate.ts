/**
 * Evaluation harness (manual-run).
 * Usage:
 *   npx tsx scripts/evaluate.ts --dataset ./scripts/eval-sample.json
 */
import fs from 'node:fs/promises';
import path from 'node:path';

type Case = { file: string; expected: Record<string, unknown> };

function arg(name: string) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function normalize(v: unknown): unknown {
  if (v === null || v === undefined) return v;
  if (typeof v === 'string') {
    const trimmed = v.trim();
    if (/^-?\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed);
    return trimmed;
  }
  if (typeof v === 'number') return Number(v);
  return v;
}

function valuesMatch(expected: unknown, actual: unknown): boolean {
  const e = normalize(expected);
  const a = normalize(actual);
  if (typeof e === 'number' && typeof a === 'number') return Math.abs(e - a) < 0.01;
  if (typeof e === 'string' && typeof a === 'string') {
    const es = e.toLowerCase();
    const as = a.toLowerCase();
    return es === as || as.includes(es) || es.includes(as);
  }
  return JSON.stringify(e) === JSON.stringify(a);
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
  const caseResults: any[] = [];

  for (const c of cases) {
    const abs = path.resolve(path.dirname(datasetPath), c.file);
    const buf = await fs.readFile(abs);
    const form = new FormData();
    form.append('file', new Blob([buf]), path.basename(abs));

    const uploadRes = await fetch(`${apiBase}/documents/upload`, { method: 'POST', body: form });
    const uploadJson: any = await uploadRes.json();
    if (!uploadRes.ok) throw new Error(`Upload failed for ${c.file}: ${JSON.stringify(uploadJson)}`);
    const doc = uploadJson?.data?.documents?.[0]?.document || uploadJson?.data?.documents?.[0];
    const docId = doc?.id;
    if (!docId) throw new Error(`No document id for ${c.file}: ${JSON.stringify(uploadJson)}`);

    let result: any = null;
    let status = 'pending';
    for (let i = 0; i < 60; i++) {
      await new Promise(r => setTimeout(r, 2000));
      const res = await fetch(`${apiBase}/documents/${docId}/result`);
      result = await res.json();
      status = result?.data?.document?.status || status;
      if (status === 'completed' || status === 'needs_review' || status === 'failed') break;
    }

    const actual = result?.data?.invoice || {};
    const fieldResults: Record<string, any> = {};
    for (const [k, expected] of Object.entries(c.expected || {})) {
      totalFields++;
      perField[k] ??= { total: 0, matched: 0 };
      perField[k].total++;
      const got = actual[k];
      const ok = valuesMatch(expected, got);
      if (ok) { matchedFields++; perField[k].matched++; }
      fieldResults[k] = { expected, got, match: ok };
      console.log(`[${path.basename(c.file)}] ${k}: ${ok ? 'MATCH' : 'MISS'} expected=${JSON.stringify(expected)} got=${JSON.stringify(got)}`);
    }
    caseResults.push({ file: c.file, document_id: docId, status, fieldResults });
  }

  const summary = {
    ran_at: new Date().toISOString(),
    api_base: apiBase,
    cases: cases.length,
    total_fields: totalFields,
    matched_fields: matchedFields,
    field_accuracy: totalFields ? matchedFields / totalFields : null,
    per_field: Object.fromEntries(Object.entries(perField).map(([k,v]) => [k, { ...v, accuracy: v.total ? v.matched / v.total : null }])),
    case_results: caseResults,
  };
  console.log('\nSUMMARY');
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
