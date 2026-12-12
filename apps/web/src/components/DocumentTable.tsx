"use client";

import Link from "next/link";
import { formatDate, statusClass } from "@/lib/api";

interface Document {
  id: string;
  original_name: string;
  filename: string;
  mime_type: string;
  file_size: number;
  status: string;
  created_at: string;
  processed_at?: string | null;
  error_reason?: string | null;
}

interface DocumentTableProps {
  documents: Document[];
  loading?: boolean;
  onRefresh?: () => void;
}

export function DocumentTable({ documents, loading = false, onRefresh }: DocumentTableProps) {
  if (loading) {
    return (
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
            <tr>
              <td className="px-6 py-8 text-muted" colSpan={6}>Loading documents...</td>
            </tr>
          </tbody>
        </table>
      </div>
    );
  }

  if (documents.length === 0) {
    return (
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
            <tr>
              <td className="px-6 py-10 text-muted" colSpan={6}>
                No documents yet. Upload a PDF, image, or spreadsheet to start.
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    );
  }

  return (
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
          {documents.map((d) => (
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
  );
}

interface Stats {
  total: number;
  completed: number;
  review: number;
  failed: number;
}

export function DocumentStats({ total, completed, review, failed }: Stats) {
  return (
    <div className="mt-8 grid grid-cols-2 md:grid-cols-4 gap-4">
      {[
        ["Documents", total],
        ["Completed", completed],
        ["Needs review", review],
        ["Failed", failed],
      ].map(([label, value]) => (
        <div key={String(label)} className="border-t border-line pt-3">
          <div className="text-2xl font-semibold text-ink">{value}</div>
          <div className="text-sm text-muted mt-1">{label}</div>
        </div>
      ))}
    </div>
  );
}