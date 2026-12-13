/**
 * Shared utility functions for the Document Intelligence System
 */
import { format } from "date-fns";
import { FINANCIAL_TOLERANCE, EMBEDDING_DIMENSION } from "./constants.js";

/**
 * Generate a random UUID v4
 */
export function generateId(): string {
  return crypto.randomUUID();
}

/**
 * Format a currency amount with the given currency code
 */
export function formatCurrency(amount: number, currency: string): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency.toUpperCase(),
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

/**
 * Format a date as YYYY-MM-DD
 */
export function formatDate(date: Date): string {
  return format(date, "yyyy-MM-dd");
}

/**
 * Calculate days since a given date
 */
export function daysSince(date: Date): number {
  const now = new Date();
  const diffTime = Math.abs(now.getTime() - date.getTime());
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
}

/**
 * Convert text to a URL-friendly slug
 */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Truncate text to a maximum length with ellipsis
 */
export function truncate(text: string, maxLength: number): string {
  if (maxLength <= 0) return "...";
  if (text.length <= maxLength) return text;
  if (maxLength <= 3) return "...";
  return text.slice(0, maxLength - 3) + "...";
}

/**
 * Safely parse a string to a number
 */
export function parseNumber(value: string | number | null | undefined): number {
  if (typeof value === "number") return value;
  if (value === null || value === undefined) return 0;
  const parsed = Number(value.replace(/[^0-9.-]/g, ""));
  return isNaN(parsed) ? 0 : parsed;
}

/**
 * Safely parse JSON with a fallback
 */
export function safeJsonParse<T>(json: string | null | undefined, fallback: T): T {
  if (json === null || json === undefined) return fallback;
  try {
    return JSON.parse(json) as T;
  } catch {
    return fallback;
  }
}

/**
 * Calculate financial consistency between line items and totals
 * Returns an object with the calculated values and whether they match within tolerance
 */
export function calculateFinancialConsistency(
  lineItems: Array<{ quantity: number; unit_price: number; amount: number }>,
  subtotal: number,
  tax: number,
  total: number,
  tolerance: number = FINANCIAL_TOLERANCE
): {
  calculatedSubtotal: number;
  calculatedTotal: number;
  subtotalMatches: boolean;
  totalMatches: boolean;
  discrepancies: string[];
} {
  const discrepancies: string[] = [];

  // Calculate subtotal from line items
  const calculatedSubtotal = lineItems.reduce(
    (sum, item) => sum + item.quantity * item.unit_price,
    0
  );

  const subtotalDiff = Math.abs(calculatedSubtotal - subtotal);
  const subtotalMatches = subtotalDiff <= Math.abs(subtotal * tolerance);

  if (!subtotalMatches) {
    discrepancies.push(
      `Subtotal mismatch: calculated ${calculatedSubtotal.toFixed(2)}, declared ${Number(subtotal).toFixed(2)}`
    );
  }

  // Calculate total from subtotal + tax
  const calculatedTotal = calculatedSubtotal + tax;
  const totalDiff = Math.abs(calculatedTotal - total);
  const totalMatches = totalDiff <= Math.abs(total * tolerance);

  if (!totalMatches) {
    discrepancies.push(
      `Total mismatch: calculated ${calculatedTotal.toFixed(2)}, declared ${Number(total).toFixed(2)}`
    );
  }

  return {
    calculatedSubtotal,
    calculatedTotal,
    subtotalMatches,
    totalMatches,
    discrepancies,
  };
}

/**
 * Calculate cosine similarity between two vectors
 */
export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length) {
    throw new Error("Vectors must have the same length");
  }

  let dotProduct = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }

  normA = Math.sqrt(normA);
  normB = Math.sqrt(normB);

  if (normA === 0 || normB === 0) {
    return 0;
  }

  return dotProduct / (normA * normB);
}

/**
 * Split an array into chunks of a given size
 */
export function chunkArray<T>(array: T[], size: number): T[][] {
  if (size <= 0) throw new Error("Chunk size must be positive");
  const chunks: T[][] = [];
  for (let i = 0; i < array.length; i += size) {
    chunks.push(array.slice(i, i + size));
  }
  return chunks;
}

/**
 * Sleep for a specified number of milliseconds
 */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}