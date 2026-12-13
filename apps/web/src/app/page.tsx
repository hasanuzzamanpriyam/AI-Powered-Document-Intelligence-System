"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { apiFetch, formatDate, statusClass } from "@/lib/api";

type Doc = {
  id: string;
  original_name: string;
  filename: string;
  mime_type: string;
  file_size: number;
  status: string;
  created_at: string;
  processed_at?: string | null;
  error_reason?: string | null;
};

export default function HomePage() {
  const [docs, setDocs] = useState<Doc[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [files, setFiles] = useState<FileList | null>(null);
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ success: boolean; data: { items: Doc[] } }>("/documents?page=1&page_size=50");
      setDocs(res.data?.items || []);
    } catch (e: any) {
      setError(e.message || "Failed to load documents");
    } finally {
      setLoading(false);
    }
  }

  // Auto-poll for documents that are still processing.
  // Only poll while at least one doc is pending/processing; stop entirely once none remain.
  useEffect(() => {
    const pendingDocs = docs.filter(d => d.status === "pending" || d.status === "processing");
    if (pendingDocs.length === 0) return;
    let interval: NodeJS.Timeout;
    const checkPending = async () => {
      try {
        const res = await apiFetch<{ success: boolean; data: { items: Doc[] } }>("/documents?page=1&page_size=50");
        const newDocs = res.data?.items || [];
        // Only update if there are changes to avoid unnecessary re-renders
        const hasChanges = newDocs.some((newDoc: Doc) => {
          const oldDoc = docs.find(d => d.id === newDoc.id);
          return !oldDoc || oldDoc.status !== newDoc.status;
        });
        if (hasChanges) {
          setDocs(newDocs);
        }
      } catch {
        // Ignore polling errors
      }
    };
    interval = setInterval(checkPending, 3000);
    return () => clearInterval(interval);
  }, [docs]);

  useEffect(() => { load(); }, []);

  async function onUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!files || files.length === 0) return;
    setUploading(true);
    setNotice(null);
    setError(null);
    try {
      const fd = new FormData();
      Array.from(files).forEach((f) => fd.append("file", f));
      const res = await apiFetch<any>("/documents/upload", { method: "POST", body: fd });
      const count = res?.data?.documents?.length || 0;
      const errs = res?.data?.errors?.length || 0;
      setNotice(`Uploaded ${count} file(s)${errs ? `, ${errs} failed validation` : ""}. Processing started.`);
      setFiles(null);
      (document.getElementById("file-input") as HTMLInputElement | null)!.value = "";
      await load();
    } catch (e: any) {
      setError(e.message || "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  const stats = useMemo(() => {
    const total = docs.length;
    const completed = docs.filter(d => d.status === "completed").length;
    const review = docs.filter(d => d.status === "needs_review").length;
    const failed = docs.filter(d => d.status === "failed").length;
    return { total, completed, review, failed };
  }, [docs]);

  return (
    <div className="space-y-8">
      <section className="grid lg:grid-cols-[1.2fr_0.8fr] gap-6 items-start">
        <div className="panel p-8">
          <p className="label mb-3">Document intake</p>
          <h1 className="font-serif text-5xl leading-[0.95] tracking-tight max-w-3xl">
            Upload invoices. Extract fields. Catch inconsistencies before they spread.
          </h1>
          <p className="mt-5 text-muted max-w-2xl leading-7">
            LedgerDesk reads PDFs, scanned images, and spreadsheets, then stores structured invoice data with validation flags and searchable content.
          </p>
          <div className="mt-8 grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              ["Documents", stats.total],
              ["Completed", stats.completed],
              ["Needs review", stats.review],
              ["Failed", stats.failed],
            ].map(([label, value]) => (
              <div key={String(label)} className="border-t border-line pt-3">
                <div className="text-2xl font-semibold text-ink">{value}</div>
                <div className="text-sm text-muted mt-1">{label}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="panel p-6">
          <p className="label mb-3">Upload</p>
          <form onSubmit={onUpload} className="space-y-4">
            <div className="border border-dashed border-line bg-[#FCFAF6] p-5">
              <label htmlFor="file-input" className="block text-sm font-medium text-ink mb-2">Select one or more files</label>
              <input
                id="file-input"
                type="file"
                multiple
                accept=".pdf,.jpg,.jpeg,.png,.tiff,.tif,.xlsx,.xls,.csv"
                onChange={(e) => setFiles(e.target.files)}
                className="block w-full text-sm text-muted file:mr-4 file:border file:border-line file:bg-white file:px-3 file:py-2 file:text-sm file:text-ink"
              />
              <p className="mt-3 text-xs text-muted">Supported: PDF, JPG/PNG/TIFF, CSV/XLS/XLSX. Max 50MB per file.</p>
            </div>
            <div className="flex items-center gap-3">
              <button type="submit" className="btn" disabled={uploading || !files?.length}>
                {uploading ? "Uploading..." : "Upload and process"}
              </button>
              <button type="button" className="btn-secondary" onClick={load} disabled={loading}>Refresh</button>
            </div>
            {notice && <p className="text-sm text-green-800 bg-green-50 border border-green-200 px-3 py-2">{notice}</p>}
            {error && <p className="text-sm text-red-800 bg-red-50 border border-red-200 px-3 py-2">{error}</p>}
          </form>
        </div>
      </section>

      <section className="panel">
        <div className="px-6 py-4 border-b border-line flex items-center justify-between gap-4">
          <div>
            <p className="label mb-1">Registry</p>
            <h2 className="font-serif text-2xl">Documents</h2>
          </div>
          <Link href="/search" className="text-sm text-accent hover:underline">Search extracted invoices →</Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#FBF9F5] text-muted">
              <tr className="border-b border-line">
                <th className="text-left font-medium px-6 py-3">File</th>
                <th className="text-left font-medium px-4 py-3">Type</th>
                <th className="text-left font-medium px-4 py-3">Status</th>
                <th className="text-left font-medium px-4 py-3">Created</th>
                <th className="text-left font-medium px-4 py-3">Processed</th>
                <th className="text-right font-medium px-6 py-3">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td className="px-6 py-8 text-muted" colSpan={6}>Loading documents...</td></tr>
              ) : docs.length === 0 ? (
                <tr><td className="px-6 py-10 text-muted" colSpan={6}>No documents yet. Upload a PDF, image, or spreadsheet to start.</td></tr>
              ) : docs.map((d) => (
                <tr key={d.id} className="border-b border-line last:border-b-0 hover:bg-[#FCFAF7]">
                  <td className="px-6 py-4">
                    <div className="font-medium text-ink">{d.original_name || d.filename}</div>
                    <div className="text-xs text-muted mt-1 font-mono">{d.id}</div>
                    {d.error_reason && <div className="text-xs text-red-700 mt-1">{d.error_reason}</div>}
                  </td>
                  <td className="px-4 py-4 text-muted">{d.mime_type}</td>
                  <td className="px-4 py-4">
                    <span className={`status-pill ${statusClass(d.status)}`}>{d.status}</span>
                  </td>
                  <td className="px-4 py-4 text-muted">{formatDate(d.created_at)}</td>
                  <td className="px-4 py-4 text-muted">{formatDate(d.processed_at)}</td>
                  <td className="px-6 py-4 text-right">
                    <Link href={`/documents/${d.id}`} className="text-accent hover:underline">Open</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
