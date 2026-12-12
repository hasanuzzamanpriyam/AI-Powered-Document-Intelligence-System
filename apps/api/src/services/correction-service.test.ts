/**
 * Tests for Correction Service
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { saveDocumentCorrection, getDocumentCorrections } from "./correction-service.js";
import { query, closePool } from "../db/client.js";
import type { DocumentCorrection } from "@document-intelligence/shared";
import { randomUUID } from "crypto";

// Mock the database
vi.mock("../db/client.js", () => ({
  query: vi.fn(),
  closePool: vi.fn(),
}));

describe("correction-service", () => {
  const mockDocumentId = randomUUID();
  const mockInvoiceId = randomUUID();
  const mockCorrectionId = randomUUID();

  const mockCorrection: DocumentCorrection = {
    id: mockCorrectionId,
    document_id: mockDocumentId,
    field_path: "invoice.total",
    old_value: 100.00,
    new_value: 120.00,
    corrected_at: new Date(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  describe("saveDocumentCorrection", () => {
    it("should save a document correction", async () => {
      (query as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ rows: [mockCorrection] });

      const result = await saveDocumentCorrection(
        mockDocumentId,
        "invoice.total",
        100.00,
        120.00,
        mockInvoiceId
      );

      expect(result).toEqual(mockCorrection);
      expect(query).toHaveBeenCalledWith(
        expect.stringContaining("INSERT INTO document_corrections"),
        expect.arrayContaining([
          mockDocumentId,
          mockInvoiceId,
          "invoice.total",
          JSON.stringify(100.00),
          JSON.stringify(120.00),
        ])
      );
    });

    it("should save correction without invoice_id", async () => {
      (query as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ rows: [mockCorrection] });

      const result = await saveDocumentCorrection(
        mockDocumentId,
        "invoice.total",
        100.00,
        120.00
      );

      expect(result).toEqual(mockCorrection);
      expect(query).toHaveBeenCalledWith(
        expect.stringContaining("INSERT INTO document_corrections"),
        expect.arrayContaining([mockDocumentId, null, "invoice.total"])
      );
    });

    it("should save correction with null old_value", async () => {
      const correctionWithNull: DocumentCorrection = {
        ...mockCorrection,
        old_value: null,
        new_value: "TAX123",
      };
      (query as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ rows: [correctionWithNull] });

      const result = await saveDocumentCorrection(
        mockDocumentId,
        "invoice.supplier_tax_id",
        null,
        "TAX123"
      );

      expect(result.old_value).toBeNull();
      expect(result.new_value).toBe("TAX123");
    });

    it("should throw on database error", async () => {
      (query as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error("DB error"));

      await expect(saveDocumentCorrection(
        mockDocumentId,
        "invoice.total",
        100.00,
        120.00
      )).rejects.toThrow("DB error");
    });
  });

  describe("getDocumentCorrections", () => {
    it("should return corrections for document", async () => {
      const corrections: DocumentCorrection[] = [
        mockCorrection,
        { ...mockCorrection, id: randomUUID(), field_path: "invoice.supplier_name", old_value: "Old Supplier", new_value: "New Supplier" },
      ];

      (query as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ rows: corrections });

      const result = await getDocumentCorrections(mockDocumentId);

      expect(result).toEqual(corrections);
      expect(query).toHaveBeenCalledWith(
        expect.stringContaining("SELECT * FROM document_corrections WHERE document_id = $1"),
        [mockDocumentId]
      );
    });

    it("should return empty array for document with no corrections", async () => {
      (query as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ rows: [] });

      const result = await getDocumentCorrections(randomUUID());

      expect(result).toEqual([]);
    });

    it("should order corrections by corrected_at descending", async () => {
      (query as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ rows: [] });

      await getDocumentCorrections(mockDocumentId);

      expect(query).toHaveBeenCalledWith(
        expect.stringContaining("ORDER BY corrected_at DESC"),
        [mockDocumentId]
      );
    });
  });
});