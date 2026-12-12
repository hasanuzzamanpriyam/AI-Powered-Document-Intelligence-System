"use client";

import { useState, FormEvent } from "react";

interface SearchFilters {
  q: string;
  semantic: boolean;
  supplier_name: string;
  status: string;
  date_from: string;
  date_to: string;
}

interface SearchFormProps {
  onSearch: (filters: SearchFilters) => Promise<void>;
  loading?: boolean;
  resultsCount?: number;
  initialFilters?: Partial<SearchFilters>;
}

export function SearchForm({ 
  onSearch, 
  loading = false, 
  resultsCount,
  initialFilters = {}
}: SearchFormProps) {
  const [filters, setFilters] = useState<SearchFilters>({
    q: initialFilters.q || "",
    semantic: initialFilters.semantic ?? true,
    supplier_name: initialFilters.supplier_name || "",
    status: initialFilters.status || "",
    date_from: initialFilters.date_from || "",
    date_to: initialFilters.date_to || "",
  });

  const handleChange = (field: keyof SearchFilters, value: string | boolean) => {
    setFilters(prev => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await onSearch(filters);
  };

  const statusOptions = [
    { value: "", label: "Any" },
    { value: "pending", label: "pending" },
    { value: "processing", label: "processing" },
    { value: "completed", label: "completed" },
    { value: "failed", label: "failed" },
    { value: "needs_review", label: "needs_review" },
  ];

  return (
    <form onSubmit={handleSubmit} className="grid md:grid-cols-2 lg:grid-cols-6 gap-4 items-end">
      <div className="lg:col-span-2">
        <label className="block text-sm mb-1 text-muted">Query</label>
        <input
          className="input"
          value={filters.q}
          onChange={(e) => handleChange("q", e.target.value)}
          placeholder="e.g. Acme hosting invoice January"
        />
      </div>
      <div>
        <label className="block text-sm mb-1 text-muted">Supplier</label>
        <input
          className="input"
          value={filters.supplier_name}
          onChange={(e) => handleChange("supplier_name", e.target.value)}
          placeholder="Supplier name"
        />
      </div>
      <div>
        <label className="block text-sm mb-1 text-muted">Status</label>
        <select
          className="input"
          value={filters.status}
          onChange={(e) => handleChange("status", e.target.value)}
        >
          {statusOptions.map(opt => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
      </div>
      <div>
        <label className="block text-sm mb-1 text-muted">Date from</label>
        <input
          type="date"
          className="input"
          value={filters.date_from}
          onChange={(e) => handleChange("date_from", e.target.value)}
        />
      </div>
      <div>
        <label className="block text-sm mb-1 text-muted">Date to</label>
        <input
          type="date"
          className="input"
          value={filters.date_to}
          onChange={(e) => handleChange("date_to", e.target.value)}
        />
      </div>
      <div className="lg:col-span-6 flex items-center gap-4 pt-2">
        <label className="flex items-center gap-2 text-sm text-muted">
          <input
            type="checkbox"
            checked={filters.semantic}
            onChange={(e) => handleChange("semantic", e.target.checked)}
          />
          Use semantic ranking (pgvector)
        </label>
        <button className="btn" type="submit" disabled={loading}>
          {loading ? "Searching..." : "Search"}
        </button>
        {resultsCount !== undefined && (
          <span className="text-sm text-muted">{resultsCount} result(s)</span>
        )}
      </div>
    </form>
  );
}

interface SearchResultsProps {
  results: any[];
  loading?: boolean;
  onOpenDocument: (id: string) => void;
}

export function SearchResults({ results, loading = false, onOpenDocument }: SearchResultsProps) {
  if (loading) {
    return (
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
          <tr>
            <td colSpan={7} className="px-6 py-8 text-muted">Searching...</td>
          </tr>
        </tbody>
      </table>
    );
  }

  if (results.length === 0) {
    return (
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
          <tr>
            <td colSpan={7} className="px-6 py-10 text-muted">No results yet. Run a search.</td>
          </tr>
        </tbody>
      </table>
    );
  }

  return (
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
        {results.map((r: any) => (
          <tr key={r.document?.id} className="border-b border-line last:border-b-0 hover:bg-[#FCFAF7] align-top">
            <td className="px-6 py-4">
              <div className="font-medium text-ink">{r.document?.original_name || r.document?.filename}</div>
              <div className="text-xs text-muted mt-1">{r.document?.created_at ? new Date(r.document.created_at).toLocaleString() : ""}</div>
              {r.content_summary && (
                <div className="text-xs text-muted mt-2 line-clamp-2 max-w-md">{r.content_summary}</div>
              )}
            </td>
            <td className="px-4 py-4 text-muted">
              <div>{r.invoice?.supplier_name || "?"}</div>
              <div className="text-xs mt-1">{r.invoice?.customer_name || ""}</div>
            </td>
            <td className="px-4 py-4 text-muted">
              <div>{r.invoice?.invoice_number || "?"}</div>
              <div className="text-xs mt-1">{r.invoice?.invoice_date ? String(r.invoice.invoice_date).slice(0, 10) : ""}</div>
            </td>
            <td className="px-4 py-4 text-muted">
              {r.invoice ? `${r.invoice.total ?? "?"} ${r.invoice.currency || ""}` : "?"}
            </td>
            <td className="px-4 py-4">
              <span className={`status-pill ${r.document?.status === "completed" ? "border-green-200 bg-green-50 text-green-800" : r.document?.status === "processing" ? "border-blue-200 bg-blue-50 text-blue-800" : r.document?.status === "failed" ? "border-red-200 bg-red-50 text-red-800" : r.document?.status === "needs_review" ? "border-amber-200 bg-amber-50 text-amber-800" : "border-gray-200 bg-gray-50 text-gray-700"}`}>
                {r.document?.status}
              </span>
            </td>
            <td className="px-4 py-4 font-mono text-xs text-muted">
              {Number(r.score || 0).toFixed(3)}
            </td>
            <td className="px-6 py-4 text-right">
              <button
                className="text-accent hover:underline"
                onClick={() => onOpenDocument(r.document?.id)}
              >
                Open
              </button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}