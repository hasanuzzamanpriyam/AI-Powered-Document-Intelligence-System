"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { apiFetch, formatDate, statusClass } from "@/lib/api";

export default function DocumentDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id;
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [fieldPath, setFieldPath] = useState("invoice_number");
  const [newValue, setNewValue] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  async function fetchResult() {
    if (!id) return;
    const res = await apiFetch<any>(`/documents/${id}/result`);
    setData(res.data);
  }

  async function load() {
    if (!id) return;
    setLoading(true); setError(null);
    try {
      await fetchResult();
    } catch (e: any) {
      setError(e.message || "Failed to load document");
    } finally { setLoading(false); }
  }

  // Auto-poll while document is pending or processing.
  // Stop polling entirely once status is completed/needs_review/failed.
  // During background ticks, never toggle setLoading; only fetch when status actually changed.
  useEffect(() => {
    if (!id) return;
    let interval: NodeJS.Timeout;
    let lastStatus: string | null = null;
    const checkStatus = async () => {
      try {
        const res = await apiFetch<any>(`/documents/${id}/status`);
        const status = res.data?.status;
        // Stop polling once processing finishes.
        if (status !== "pending" && status !== "processing") {
          clearInterval(interval);
          // Only reload if status actually changed since we started tracking.
          if (lastStatus !== null && lastStatus !== status) {
            await fetchResult();
          }
          return;
        }
        // Still processing - only reload if status actually changed.
        if (lastStatus !== null && lastStatus !== status) {
          await fetchResult();
        }
        lastStatus = status;
      } catch {
        // Ignore polling errors
      }
    };
    // Initial check
    checkStatus();
    // Poll every 2 seconds
    interval = setInterval(checkStatus, 2000);
    return () => clearInterval(interval);
  }, [id]);

  useEffect(() => { load(); }, [id]);

  async function reprocess() {
    if (!id) return;
    setSaving(true); setError(null); setNotice(null);
    try {
      await apiFetch<any>(`/documents/${id}/reprocess`, { method: "POST" });
      setNotice("Reprocessing queued.");
      await load();
    } catch (e: any) { setError(e.message); } finally { setSaving(false); }
  }

  async function submitCorrection(e: React.FormEvent) {
    e.preventDefault();
    if (!id || !newValue.trim()) return;
    setSaving(true); setError(null); setNotice(null);
    try {
      const current = data?.invoice?.[fieldPath];
      // Coerce value based on field type
      const numericFields = new Set(["subtotal", "tax", "total"]);
      const dateFields = new Set(["invoice_date", "due_date"]);
      let coercedNewValue: string | number = newValue;
      if (numericFields.has(fieldPath)) {
        const num = Number(newValue);
        if (!Number.isFinite(num)) { setError(`Field '${fieldPath}' must be a valid number`); setSaving(false); return; }
        coercedNewValue = num;
      } else if (dateFields.has(fieldPath)) {
        const date = new Date(newValue);
        if (Number.isNaN(date.getTime())) { setError(`Field '${fieldPath}' must be a valid date (YYYY-MM-DD)`); setSaving(false); return; }
        coercedNewValue = newValue; // send ISO string for dates
      }
      await apiFetch<any>(`/documents/${id}/corrections`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ field_path: fieldPath, old_value: current ?? null, new_value: coercedNewValue }),
      });
      setNotice("Correction saved and validation re-ran.");
      setNewValue("");
      await load();
    } catch (e: any) { setError(e.message); } finally { setSaving(false); }
  }

  if (loading) return <div className="panel p-6 text-muted">Loading document...</div>;
  if (error && !data) return <div className="panel p-6 text-red-700">{error}</div>;
  if (!data) return null;

  const { document, invoice, validation_issues = [], corrections = [], pages = [] } = data;

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="label mb-2"><Link href="/" className="hover:text-ink">Documents</Link> / Detail</p>
          <h1 className="font-serif text-4xl tracking-tight">{document.original_name || document.filename}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-muted">
            <span className={`status-pill ${statusClass(document.status)}`}>{document.status}</span>
            <span className="font-mono text-xs">{document.id}</span>
            <span>Created {formatDate(document.created_at)}</span>
          </div>
        </div>
        <div className="flex gap-3">
          <button className="btn-secondary" onClick={load} disabled={saving}>Refresh</button>
          <button className="btn" onClick={reprocess} disabled={saving || document.status === "processing"}>
            {saving ? "Working..." : "Reprocess"}
          </button>
        </div>
      </div>

      {notice && <p className="text-sm text-green-800 bg-green-50 border border-green-200 px-3 py-2">{notice}</p>}
      {error && <p className="text-sm text-red-800 bg-red-50 border border-red-200 px-3 py-2">{error}</p>}

      <div className="grid lg:grid-cols-[1.1fr_0.9fr] gap-6">
        <section className="panel p-6">
          <p className="label mb-2">Extracted invoice</p>
          <h2 className="font-serif text-2xl mb-5">Structured fields</h2>
          {invoice ? (
            <div className="grid md:grid-cols-2 gap-x-8 gap-y-4 text-sm">
              {[
                ["Invoice number", invoice.invoice_number],
                ["Invoice date", invoice.invoice_date ? String(invoice.invoice_date).slice(0,10) : "?"],
                ["Due date", invoice.due_date ? String(invoice.due_date).slice(0,10) : "?"],
                ["Supplier", invoice.supplier_name],
                ["Supplier tax ID", invoice.supplier_tax_id],
                ["Customer", invoice.customer_name],
                ["Customer tax ID", invoice.customer_tax_id],
                ["Subtotal", invoice.subtotal],
                ["Tax", invoice.tax],
                ["Total", invoice.total],
                ["Currency", invoice.currency],
                ["Confidence", invoice.confidence_score],
              ].map(([k, v]) => (
                <div key={String(k)} className="border-b border-line pb-3">
                  <div className="text-muted text-xs uppercase tracking-[0.08em] mb-1">{k}</div>
                  <div className="text-ink break-words">{v === null || v === undefined || v === "" ? "?" : String(v)}</div>
                </div>
              ))}
            </div>
          ) : <p className="text-muted">No extracted invoice yet. The document may still be processing or extraction failed.</p>}

          {invoice?.line_items?.length > 0 && (
            <div className="mt-8">
              <h3 className="text-sm font-medium mb-3">Line items</h3>
              <div className="overflow-x-auto border border-line">
                <table className="w-full text-sm">
                  <thead className="bg-[#FBF9F5] text-muted"><tr>
                    <th className="text-left px-3 py-2 font-medium">Description</th>
                    <th className="text-right px-3 py-2 font-medium">Qty</th>
                    <th className="text-right px-3 py-2 font-medium">Unit</th>
                    <th className="text-right px-3 py-2 font-medium">Amount</th>
                  </tr></thead>
                  <tbody>
                    {invoice.line_items.map((li: any, i: number) => (
                      <tr key={i} className="border-t border-line">
                        <td className="px-3 py-2">{li.description}</td>
                        <td className="px-3 py-2 text-right">{li.quantity}</td>
                        <td className="px-3 py-2 text-right">{li.unit_price}</td>
                        <td className="px-3 py-2 text-right">{li.amount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>

        <section className="space-y-6">
          <div className="panel p-6">
            <p className="label mb-2">Manual correction</p>
            <h2 className="font-serif text-2xl mb-4">Fix a field</h2>
            <form onSubmit={submitCorrection} className="space-y-3">
              <div>
                <label className="block text-sm mb-1 text-muted">Field</label>
                <select className="input" value={fieldPath} onChange={(e) => setFieldPath(e.target.value)}>
                  {["invoice_number","invoice_date","due_date","supplier_name","supplier_tax_id","customer_name","customer_tax_id","subtotal","tax","total","currency"].map(f => <option key={f} value={f}>{f}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm mb-1 text-muted">New value</label>
                <input className="input" value={newValue} onChange={(e) => setNewValue(e.target.value)} placeholder="Enter corrected value" />
              </div>
              <button className="btn" disabled={saving || !invoice}>{saving ? "Saving..." : "Save correction"}</button>
              {!invoice && <p className="text-xs text-muted">Corrections are available after an invoice record exists.</p>}
            </form>
          </div>

          <div className="panel p-6">
            <p className="label mb-2">Validation</p>
            <h2 className="font-serif text-2xl mb-4">Issues</h2>
            {validation_issues.length === 0 ? <p className="text-sm text-muted">No validation issues.</p> : (
              <ul className="space-y-3">
                {validation_issues.map((v: any) => (
                  <li key={v.id} className="border border-line p-3 bg-[#FCFAF7]">
                    <div className="flex items-center gap-2 mb-1">
                      <span className={`status-pill ${v.severity === "error" ? "border-red-200 bg-red-50 text-red-800" : v.severity === "warning" ? "border-amber-200 bg-amber-50 text-amber-800" : "border-slate-200 bg-slate-50 text-slate-700"}`}>{v.severity}</span>
                      <span className="text-xs font-mono text-muted">{v.rule_code}</span>
                    </div>
                    <div className="text-sm text-ink">{v.message}</div>
                    {v.field_name && <div className="text-xs text-muted mt-1">Field: {v.field_name}</div>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <section className="panel p-6">
          <p className="label mb-2">Audit trail</p>
          <h2 className="font-serif text-2xl mb-4">Corrections</h2>
          {corrections.length === 0 ? <p className="text-sm text-muted">No manual corrections yet.</p> : (
            <ul className="space-y-3">
              {corrections.map((c: any) => (
                <li key={c.id} className="border-b border-line pb-3 text-sm">
                  <div className="font-medium text-ink">{c.field_path}</div>
                  <div className="text-muted mt-1">"{String(c.old_value ?? "?")}" ? "{String(c.new_value ?? "?")}"</div>
                  <div className="text-xs text-muted mt-1">{formatDate(c.corrected_at)}</div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="panel p-6">
          <p className="label mb-2">Extraction trace</p>
          <h2 className="font-serif text-2xl mb-4">Pages / sheets</h2>
          {pages.length === 0 ? <p className="text-sm text-muted">No page/sheet records saved.</p> : (
            <ul className="space-y-3 max-h-80 overflow-auto pr-2">
              {pages.map((p: any) => (
                <li key={p.id} className="border-b border-line pb-3">
                  <div className="text-sm font-medium">{p.type === "sheet" ? `Sheet: ${p.name || p.index}` : `Page ${p.index}`}</div>
                  <div className="text-xs text-muted mt-1 line-clamp-3 whitespace-pre-wrap">{p.raw_text || "(no text)"}</div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
