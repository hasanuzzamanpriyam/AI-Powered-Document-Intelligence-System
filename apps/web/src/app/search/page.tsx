"use client";

import { useState } from "react";
import Link from "next/link";
import { apiFetch, formatDate, statusClass } from "@/lib/api";

export default function SearchPage() {
  const [q, setQ] = useState("");
  const [semantic, setSemantic] = useState(true);
  const [supplier, setSupplier] = useState("");
  const [status, setStatus] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<any[]>([]);
  const [meta, setMeta] = useState<{total:number; page:number; page_size:number; total_pages:number} | null>(null);

  async function runSearch(e?: React.FormEvent) {
    e?.preventDefault();
    setLoading(true); setError(null);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      params.set("semantic", String(semantic));
      if (supplier.trim()) params.set("supplier_name", supplier.trim());
      if (status) params.set("status", status);
      if (dateFrom) params.set("date_from", dateFrom);
      if (dateTo) params.set("date_to", dateTo);
      params.set("page", "1");
      params.set("page_size", "20");
      const res = await apiFetch<any>(`/search?${params.toString()}`);
      setResults(res.data?.items || []);
      setMeta({ total: res.data?.total || 0, page: res.data?.page || 1, page_size: res.data?.page_size || 20, total_pages: res.data?.total_pages || 0 });
    } catch (e: any) {
      setError(e.message || "Search failed");
    } finally { setLoading(false); }
  }

  return (
    <div className="space-y-6">
      <section className="panel p-8">
        <p className="label mb-3">Search</p>
        <h1 className="font-serif text-4xl tracking-tight">Find invoices by meaning or by field.</h1>
        <p className="mt-3 text-muted max-w-2xl">Use semantic search for natural queries, or narrow with exact filters like supplier, status, and date range.</p>
      </section>

      <section className="panel p-6">
        <form onSubmit={runSearch} className="grid md:grid-cols-2 lg:grid-cols-6 gap-4 items-end">
          <div className="lg:col-span-2">
            <label className="block text-sm mb-1 text-muted">Query</label>
            <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. Acme hosting invoice January" />
          </div>
          <div>
            <label className="block text-sm mb-1 text-muted">Supplier</label>
            <input className="input" value={supplier} onChange={(e) => setSupplier(e.target.value)} placeholder="Supplier name" />
          </div>
          <div>
            <label className="block text-sm mb-1 text-muted">Status</label>
            <select className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">Any</option>
              <option value="pending">pending</option>
              <option value="processing">processing</option>
              <option value="completed">completed</option>
              <option value="failed">failed</option>
              <option value="needs_review">needs_review</option>
            </select>
          </div>
          <div>
            <label className="block text-sm mb-1 text-muted">Date from</label>
            <input type="date" className="input" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
          </div>
          <div>
            <label className="block text-sm mb-1 text-muted">Date to</label>
            <input type="date" className="input" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          </div>
          <div className="lg:col-span-6 flex items-center gap-4 pt-2">
            <label className="flex items-center gap-2 text-sm text-muted">
              <input type="checkbox" checked={semantic} onChange={(e) => setSemantic(e.target.checked)} />
              Use semantic ranking (pgvector)
            </label>
            <button className="btn" type="submit" disabled={loading}>{loading ? "Searching..." : "Search"}</button>
            {meta && <span className="text-sm text-muted">{meta.total} result(s)</span>}
          </div>
        </form>
        {error && <p className="mt-4 text-sm text-red-800 bg-red-50 border border-red-200 px-3 py-2">{error}</p>}
      </section>

      <section className="panel">
        <div className="px-6 py-4 border-b border-line">
          <p className="label mb-1">Results</p>
          <h2 className="font-serif text-2xl">Matched documents</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#FBF9F5] text-muted">
              <tr className="border-b border-line">
                <th className="text-left px-6 py-3 font-medium">Document</th>
                <th className="text-left px-4 py-3 font-medium">Supplier / Customer</th>
                <th className="text-left px-4 py-3 font-medium">Invoice</th>
                <th className="text-left px-4 py-3 font-medium">Amount</th>
                <th className="text-left px-4 py-3 font-medium">Status</th>
                <th className="text-left px-4 py-3 font-medium">Score</th>
                <th className="text-right px-6 py-3 font-medium">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} className="px-6 py-8 text-muted">Searching...</td></tr>
              ) : results.length === 0 ? (
                <tr><td colSpan={7} className="px-6 py-10 text-muted">No results yet. Run a search.</td></tr>
              ) : results.map((r: any) => (
                <tr key={r.document?.id} className="border-b border-line last:border-b-0 hover:bg-[#FCFAF7] align-top">
                  <td className="px-6 py-4">
                    <div className="font-medium text-ink">{r.document?.original_name || r.document?.filename}</div>
                    <div className="text-xs text-muted mt-1">{formatDate(r.document?.created_at)}</div>
                    {r.content_summary && <div className="text-xs text-muted mt-2 line-clamp-2 max-w-md">{r.content_summary}</div>}
                  </td>
                  <td className="px-4 py-4 text-muted">
                    <div>{r.invoice?.supplier_name || "?"}</div>
                    <div className="text-xs mt-1">{r.invoice?.customer_name || ""}</div>
                  </td>
                  <td className="px-4 py-4 text-muted">
                    <div>{r.invoice?.invoice_number || "?"}</div>
                    <div className="text-xs mt-1">{r.invoice?.invoice_date ? String(r.invoice.invoice_date).slice(0,10) : ""}</div>
                  </td>
                  <td className="px-4 py-4 text-muted">{r.invoice ? `${r.invoice.total ?? "?"} ${r.invoice.currency || ""}` : "?"}</td>
                  <td className="px-4 py-4"><span className={`status-pill ${statusClass(r.document?.status)}`}>{r.document?.status}</span></td>
                  <td className="px-4 py-4 font-mono text-xs text-muted">{Number(r.score || 0).toFixed(3)}</td>
                  <td className="px-6 py-4 text-right"><Link href={`/documents/${r.document?.id}`} className="text-accent hover:underline">Open</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
