export const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000/api";

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      ...(init?.headers || {}),
    },
    cache: "no-store",
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = json?.error?.message || json?.message || `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return json as T;
}

export function formatDate(v?: string | Date | null) {
  if (!v) return "—";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return String(v);
  return d.toLocaleString();
}

export function statusClass(status?: string) {
  switch (status) {
    case "completed": return "border-green-200 bg-green-50 text-green-800";
    case "processing": return "border-blue-200 bg-blue-50 text-blue-800";
    case "failed": return "border-red-200 bg-red-50 text-red-800";
    case "needs_review": return "border-amber-200 bg-amber-50 text-amber-800";
    default: return "border-gray-200 bg-gray-50 text-gray-700";
  }
}
