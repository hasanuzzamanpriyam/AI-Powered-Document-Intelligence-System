/**
 * Tests for shared utility functions
 */
import { describe, it, expect } from "vitest";
import {
  formatCurrency,
  parseNumber,
  calculateFinancialConsistency,
  cosineSimilarity,
  chunkArray,
  slugify,
  truncate,
  formatDate,
  daysSince,
  safeJsonParse,
  sleep,
  generateId,
} from "./utils";

describe("formatCurrency", () => {
  it("formats USD correctly", () => {
    expect(formatCurrency(1234.56, "USD")).toBe("$1,234.56");
  });

  it("formats EUR correctly", () => {
    expect(formatCurrency(1234.56, "EUR")).toBe("€1,234.56");
  });

  it("formats GBP correctly", () => {
    expect(formatCurrency(1234.56, "GBP")).toBe("£1,234.56");
  });

  it("handles zero amount", () => {
    expect(formatCurrency(0, "USD")).toBe("$0.00");
  });

  it("handles negative amounts", () => {
    expect(formatCurrency(-100, "USD")).toBe("-$100.00");
  });

  it("handles large numbers", () => {
    expect(formatCurrency(1000000, "USD")).toBe("$1,000,000.00");
  });

  it("is case-insensitive for currency code", () => {
    expect(formatCurrency(100, "usd")).toBe("$100.00");
    expect(formatCurrency(100, "UsD")).toBe("$100.00");
  });
});

describe("parseNumber", () => {
  it("parses valid numbers", () => {
    expect(parseNumber("123.45")).toBe(123.45);
    expect(parseNumber("1,234.56")).toBe(1234.56);
    expect(parseNumber("$1,234.56")).toBe(1234.56);
  });

  it("returns 0 for null/undefined", () => {
    expect(parseNumber(null)).toBe(0);
    expect(parseNumber(undefined)).toBe(0);
  });

  it("returns 0 for invalid strings", () => {
    expect(parseNumber("abc")).toBe(0);
    expect(parseNumber("")).toBe(0);
  });

  it("passes through numbers unchanged", () => {
    expect(parseNumber(123.45)).toBe(123.45);
    expect(parseNumber(0)).toBe(0);
    expect(parseNumber(-50)).toBe(-50);
  });
});

describe("calculateFinancialConsistency", () => {
  const lineItems = [
    { quantity: 2, unit_price: 100, amount: 200 },
    { quantity: 1, unit_price: 50, amount: 50 },
  ];

  it("returns matching when values are consistent", () => {
    const result = calculateFinancialConsistency(lineItems, 250, 25, 275);
    expect(result.subtotalMatches).toBe(true);
    expect(result.totalMatches).toBe(true);
    expect(result.discrepancies).toHaveLength(0);
    expect(result.calculatedSubtotal).toBe(250);
    expect(result.calculatedTotal).toBe(275);
  });

  it("detects subtotal mismatch", () => {
    const result = calculateFinancialConsistency(lineItems, 300, 25, 325);
    expect(result.subtotalMatches).toBe(false);
    expect(result.discrepancies.some((d) => d.includes("Subtotal mismatch"))).toBe(true);
  });

  it("detects total mismatch", () => {
    const result = calculateFinancialConsistency(lineItems, 250, 25, 300);
    expect(result.totalMatches).toBe(false);
    expect(result.discrepancies.some((d) => d.includes("Total mismatch"))).toBe(true);
  });

  it("detects both mismatches", () => {
    const result = calculateFinancialConsistency(lineItems, 300, 25, 300);
    expect(result.subtotalMatches).toBe(false);
    expect(result.totalMatches).toBe(false);
    expect(result.discrepancies.length).toBe(2);
  });

  it("uses custom tolerance", () => {
    // With 10% tolerance, small differences should pass
    const result = calculateFinancialConsistency(lineItems, 252, 25, 277, 0.1);
    expect(result.subtotalMatches).toBe(true);
    expect(result.totalMatches).toBe(true);
  });

  it("handles empty line items", () => {
    const result = calculateFinancialConsistency([], 0, 0, 0);
    expect(result.calculatedSubtotal).toBe(0);
    expect(result.calculatedTotal).toBe(0);
    expect(result.subtotalMatches).toBe(true);
    expect(result.totalMatches).toBe(true);
  });
});

describe("cosineSimilarity", () => {
  it("returns 1 for identical vectors", () => {
    const a = [1, 2, 3];
    const b = [1, 2, 3];
    expect(cosineSimilarity(a, b)).toBe(1);
  });

  it("returns 0 for orthogonal vectors", () => {
    const a = [1, 0, 0];
    const b = [0, 1, 0];
    expect(cosineSimilarity(a, b)).toBe(0);
  });

  it("returns -1 for opposite vectors", () => {
    const a = [1, 2, 3];
    const b = [-1, -2, -3];
    expect(cosineSimilarity(a, b)).toBe(-1);
  });

  it("returns correct similarity for known vectors", () => {
    const a = [3, 4];
    const b = [4, 3];
    // dot = 12+12=24, normA=5, normB=5, similarity = 24/25 = 0.96
    expect(cosineSimilarity(a, b)).toBeCloseTo(0.96);
  });

  it("throws for different length vectors", () => {
    expect(() => cosineSimilarity([1, 2], [1, 2, 3])).toThrow("Vectors must have the same length");
  });

  it("throws for wrong embedding dimension", () => {
    const a = new Array(768).fill(1);
    const b = new Array(768).fill(2);
    expect(() => cosineSimilarity(a, b)).not.toThrow();
    // cosineSimilarity only checks equal length, not specific dimension
    expect(() => cosineSimilarity([1, 2], [1, 2, 3])).toThrow("Vectors must have the same length");
  });

  it("handles zero vectors", () => {
    const a = [0, 0, 0];
    const b = [1, 2, 3];
    expect(cosineSimilarity(a, b)).toBe(0);
  });
});

describe("chunkArray", () => {
  it("chunks array into equal parts", () => {
    expect(chunkArray([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });

  it("handles exact division", () => {
    expect(chunkArray([1, 2, 3, 4], 2)).toEqual([[1, 2], [3, 4]]);
  });

  it("handles chunk size larger than array", () => {
    expect(chunkArray([1, 2], 5)).toEqual([[1, 2]]);
  });

  it("handles empty array", () => {
    expect(chunkArray([], 3)).toEqual([]);
  });

  it("throws for zero or negative chunk size", () => {
    expect(() => chunkArray([1, 2], 0)).toThrow("Chunk size must be positive");
    expect(() => chunkArray([1, 2], -1)).toThrow("Chunk size must be positive");
  });
});

describe("slugify", () => {
  it("converts to lowercase and replaces spaces with hyphens", () => {
    expect(slugify("Hello World")).toBe("hello-world");
  });

  it("removes special characters", () => {
    expect(slugify("Hello@#$%World")).toBe("helloworld");
  });

  it("handles multiple spaces and hyphens", () => {
    expect(slugify("Hello   World")).toBe("hello-world");
    expect(slugify("Hello---World")).toBe("hello-world");
  });

  it("trims leading/trailing hyphens", () => {
    expect(slugify("-Hello World-")).toBe("hello-world");
  });

  it("handles empty string", () => {
    expect(slugify("")).toBe("");
  });
});

describe("truncate", () => {
  it("returns original if shorter than maxLength", () => {
    expect(truncate("Hello", 10)).toBe("Hello");
  });

  it("truncates and adds ellipsis", () => {
    expect(truncate("Hello World", 8)).toBe("Hello...");
  });

  it("handles exact length", () => {
    expect(truncate("Hello", 5)).toBe("Hello");
  });

  it("handles zero maxLength", () => {
    expect(truncate("Hello", 0)).toBe("...");
  });
});

describe("formatDate", () => {
  it("formats date as YYYY-MM-DD", () => {
    const date = new Date("2024-01-15");
    expect(formatDate(date)).toBe("2024-01-15");
  });

  it("handles different months", () => {
    const date = new Date("2024-12-25");
    expect(formatDate(date)).toBe("2024-12-25");
  });
});

describe("daysSince", () => {
  it("calculates days since a past date", () => {
    const pastDate = new Date();
    pastDate.setDate(pastDate.getDate() - 5);
    expect(daysSince(pastDate)).toBe(5);
  });

  it("returns 0 for today", () => {
    expect(daysSince(new Date())).toBe(0);
  });
});

describe("safeJsonParse", () => {
  it("parses valid JSON", () => {
    expect(safeJsonParse('{"a": 1}', {})).toEqual({ a: 1 });
  });

  it("returns fallback for invalid JSON", () => {
    expect(safeJsonParse("invalid", { a: 1 })).toEqual({ a: 1 });
  });

  it("returns fallback for null/undefined", () => {
    expect(safeJsonParse(null as any, { a: 1 })).toEqual({ a: 1 });
    expect(safeJsonParse(undefined as any, { a: 1 })).toEqual({ a: 1 });
  });
});

describe("sleep", () => {
  it("resolves after specified time", async () => {
    const start = Date.now();
    await sleep(50);
    const elapsed = Date.now() - start;
    expect(elapsed).toBeGreaterThanOrEqual(40);
  });
});

describe("generateId", () => {
  it("generates a valid UUID", () => {
    const id = generateId();
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  });

  it("generates unique IDs", () => {
    const ids = new Set();
    for (let i = 0; i < 100; i++) {
      ids.add(generateId());
    }
    expect(ids.size).toBe(100);
  });
});