/**
 * Tests for Invoice Service
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { saveExtractedInvoice, getExtractedInvoice, getAllExtractedInvoices } from "./invoice-service.js";
import { query, closePool } from "../db/client.js";
import type { ExtractedInvoice, LineItem } from "@document-intelligence/shared";
import { randomUUID } from "crypto";

// Mock the database
vi.mock("../db/client.js", () => ({
  query: vi.fn(),
  closePool: vi.fn(),
}));

describe("invoice-service", () => {
  const mockDocumentId = randomUUID();
  const mockInvoiceId = randomUUID();

  const mockInvoice: ExtractedInvoice = {
    id: mockInvoiceId,
    document_id: mockDocumentId,
    invoice_number: "INV-001",
    invoice_date: new Date("2024-01-15"),
    due_date: new Date("2024-02-15"),
    supplier_name: "Test Supplier",
    supplier_address: "123 Supplier St",
    supplier_tax_id: "TAX123",
    customer_name: "Test Customer",
    customer_address: "456 Customer Ave",
    customer_tax_id: "TAX456",
    subtotal: 100.00,
    tax: 20.00,
    total: 120.00,
    currency: "USD",
    line_items: [
      { description: "Item 1", quantity: 2, unit_price: 50.00, amount: 100.00 },
    ],
    raw_llm_json: { test: "data" },
    needs_review: false,
    confidence_score: 0.95,
    created_at: new Date(),
    updated_at: new Date(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  describe("saveExtractedInvoice", () => {
    it("should insert new invoice when document has no existing invoice", async () => {
      (query as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ rows: [mockInvoice] });

      const result = await saveExtractedInvoice(mockDocumentId, {
        invoice_number: "INV-001",
        invoice_date: new Date("2024-01-15"),
        due_date: new Date("2024-02-15"),
        supplier_name: "Test Supplier",
        supplier_address: "123 Supplier St",
        supplier_tax_id: "TAX123",
        customer_name: "Test Customer",
        customer_address: "456 Customer Ave",
        customer_tax_id: "TAX456",
        subtotal: 100.00,
        tax: 20.00,
        total: 120.00,
        currency: "USD",
        line_items: [
          { description: "Item 1", quantity: 2, unit_price: 50.00, amount: 100.00 },
        ],
        raw_llm_json: { test: "data" },
        needs_review: false,
        confidence_score: 0.95,
      });

      expect(result).toEqual(mockInvoice);
      expect(query).toHaveBeenCalled();
    });

    it("should update existing invoice when document already has one", async () => {
      (query as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ rows: [mockInvoice] });

      const result = await saveExtractedInvoice(mockDocumentId, {
        invoice_number: "INV-002",
        invoice_date: new Date("2024-01-20"),
        due_date: null,
        supplier_name: "Updated Supplier",
        supplier_address: null,
        supplier_tax_id: null,
        customer_name: "Updated Customer",
        customer_address: null,
        customer_tax_id: null,
        subtotal: 200.00,
        tax: 40.00,
        total: 240.00,
        currency: "EUR",
        line_items: [],
        raw_llm_json: {},
        needs_review: true,
        confidence_score: 0.80,
      });

      expect(result).toEqual(mockInvoice);
      expect(query).toHaveBeenCalled();
    });

    it("should throw on database error", async () => {
      (query as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error("DB error"));

      await expect(saveExtractedInvoice(mockDocumentId, {
        invoice_number: "INV-001",
        invoice_date: new Date("2024-01-15"),
        due_date: null,
        supplier_name: "Test Supplier",
        supplier_address: null,
        supplier_tax_id: null,
        customer_name: "Test Customer",
        customer_address: null,
        customer_tax_id: null,
        subtotal: 100.00,
        tax: 20.00,
        total: 120.00,
        currency: "USD",
        line_items: [],
        raw_llm_json: {},
        needs_review: false,
        confidence_score: 0.95,
      })).rejects.toThrow("DB error");
    });
  });

  describe("getExtractedInvoice", () => {
    it("should return invoice for document", async () => {
      (query as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ rows: [mockInvoice] });

      const result = await getExtractedInvoice(mockDocumentId);

      expect(result).toEqual(mockInvoice);
      expect(query).toHaveBeenCalled();
    });

    it("should return null for document without invoice", async () => {
      (query as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ rows: [] });

      const result = await getExtractedInvoice(randomUUID());

      expect(result).toBeNull();
    });
  });

  describe("getAllExtractedInvoices", () => {
    it("should return all invoices for cross-document validation", async () => {
      const invoices = [mockInvoice, { ...mockInvoice, id: randomUUID(), invoice_number: "INV-002" }];
      (query as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ rows: invoices });

      const result = await getAllExtractedInvoices();

      expect(result).toEqual(invoices);
      expect(query).toHaveBeenCalled();
    });
  });
});