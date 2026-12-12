/**
 * Tests for LLM Extraction Service (Gemini 1.5 Flash)
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { extractInvoiceData } from "./llm-extraction.js";
import type { ExtractedInvoice, LineItem } from "@document-intelligence/shared";
import { GoogleGenerativeAI } from "@google/generative-ai";

const { mockGenerateContent } = vi.hoisted(() => ({
  mockGenerateContent: vi.fn(),
}));
// Mock Google Generative AI
vi.mock("@google/generative-ai", () => ({
  GoogleGenerativeAI: vi.fn().mockImplementation(() => ({
    getGenerativeModel: vi.fn().mockReturnValue({
      generateContent: mockGenerateContent,
    }),
  })),
}));

describe("llm-extraction", () => {
  const mockFullText = `
INVOICE
Invoice Number: INV-001
Date: 2024-01-15
Due Date: 2024-02-15

Supplier: Test Supplier Inc.
123 Supplier Street
Tax ID: TAX123

Customer: Test Customer LLC
456 Customer Avenue
Tax ID: TAX456

Line Items:
1. Product A - Qty: 2 - Unit Price: $50.00 - Amount: $100.00
2. Product B - Qty: 1 - Unit Price: $20.00 - Amount: $20.00

Subtotal: $120.00
Tax: $24.00
Total: $144.00
Currency: USD
`;

  const mockPages = [
    { pageNumber: 1, text: mockFullText },
  ];

  const mockGeminiResponse = {
    invoice_number: "INV-001",
    invoice_date: "2024-01-15",
    due_date: "2024-02-15",
    supplier_name: "Test Supplier Inc.",
    supplier_address: "123 Supplier Street",
    supplier_tax_id: "TAX123",
    customer_name: "Test Customer LLC",
    customer_address: "456 Customer Avenue",
    customer_tax_id: "TAX456",
    subtotal: 120.00,
    tax: 24.00,
    total: 144.00,
    currency: "USD",
    line_items: [
      { description: "Product A", quantity: 2, unit_price: 50.00, amount: 100.00 },
      { description: "Product B", quantity: 1, unit_price: 20.00, amount: 20.00 },
    ],
    confidence_score: 0.95,
  };

  beforeEach(() => {
    mockGenerateContent.mockReset();
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  describe("extractInvoiceData", () => {
    it("should extract structured invoice data from full text", async () => {
      mockGenerateContent.mockResolvedValueOnce({
        response: {
          text: () => JSON.stringify(mockGeminiResponse),
        },
      });

      const result = await extractInvoiceData(mockFullText, mockPages);

      expect(result).not.toBeNull();
      expect(result!.invoice_number).toBe("INV-001");
      expect(result!.supplier_name).toBe("Test Supplier Inc.");
      expect(result!.customer_name).toBe("Test Customer LLC");
      expect(result!.total).toBe(144.00);
      expect(result!.currency).toBe("USD");
      expect(result!.line_items).toHaveLength(2);
      expect(result!.confidence_score).toBeGreaterThanOrEqual(0.95);
      expect(result!.needs_review).toBe(false);
    });

    it("should return null for missing/uncertain fields", async () => {
      const partialResponse = {
        invoice_number: "INV-001",
        invoice_date: "2024-01-15",
        // Missing supplier_name, customer_name, etc.
        supplier_name: null,
        supplier_address: null,
        supplier_tax_id: null,
        customer_name: null,
        customer_address: null,
        customer_tax_id: null,
        subtotal: null,
        tax: null,
        total: null,
        currency: "USD",
        line_items: [],
        confidence_score: 0.30,
      };

      mockGenerateContent.mockResolvedValueOnce({
        response: {
          text: () => JSON.stringify(partialResponse),
        },
      });

      const result = await extractInvoiceData(mockFullText, mockPages);

      expect(result).not.toBeNull();
      expect(result!.invoice_number).toBe("INV-001");
      expect(result!.supplier_name).toBeNull();
      expect(result!.customer_name).toBeNull();
      expect(result!.total).toBeNull();
      expect(result!.confidence_score).toBeLessThan(0.7);
      expect(result!.needs_review).toBe(true); // Low confidence should trigger review
    });

    it("should handle malformed JSON response with heuristic fallback", async () => {
      mockGenerateContent.mockResolvedValueOnce({
        response: {
          text: () => "Invalid JSON response",
        },
      });

      const result = await extractInvoiceData(mockFullText, mockPages);

      expect(result).not.toBeNull();
      expect(result!.needs_review).toBe(true);
      expect((result!.raw_llm_json as any)?._fallback).toBe("heuristic");
    });

    it("should handle API errors gracefully with heuristic fallback", async () => {
      mockGenerateContent.mockRejectedValueOnce(new Error("API rate limit exceeded"));

      const result = await extractInvoiceData(mockFullText, mockPages);

      expect(result).not.toBeNull();
      expect(result!.needs_review).toBe(true);
      expect((result!.raw_llm_json as any)?._fallback).toBe("heuristic");
    });

    it("should include few-shot examples in prompt", async () => {
      mockGenerateContent.mockResolvedValueOnce({
        response: {
          text: () => JSON.stringify(mockGeminiResponse),
        },
      });

      await extractInvoiceData(mockFullText, mockPages);

      const callArgs = mockGenerateContent.mock.calls[0][0];
      expect(callArgs).toContain("Example 1:");
      expect(callArgs).toContain("INV-001");
    });

    it("should calculate confidence based on field presence", async () => {
      const highConfidenceResponse = {
        ...mockGeminiResponse,
        confidence_score: 0.98,
      };

      mockGenerateContent.mockResolvedValueOnce({
        response: {
          text: () => JSON.stringify(highConfidenceResponse),
        },
      });

      const result = await extractInvoiceData(mockFullText, mockPages);

      expect(result!.confidence_score).toBeGreaterThan(0.9);
      expect(result!.needs_review).toBe(false);
    });

    it("should set needs_review to true for low confidence", async () => {
      const lowConfidenceResponse = {
        ...mockGeminiResponse,
        confidence_score: 0.50,
      };

      mockGenerateContent.mockResolvedValueOnce({
        response: {
          text: () => JSON.stringify(lowConfidenceResponse),
        },
      });

      const result = await extractInvoiceData(mockFullText, mockPages);

      expect(result!.confidence_score).toBeLessThan(0.7);
      expect(result!.needs_review).toBe(true);
    });

    it("should handle spreadsheet data with sheets", async () => {
      const spreadsheetText = `Sheet: Invoice Data
Invoice Number,Date,Supplier,Total
INV-002,2024-01-20,Another Supplier,200.00`;

      const spreadsheetPages = [
        { pageNumber: 0, text: spreadsheetText, sheetName: "Invoice Data" },
      ];

      mockGenerateContent.mockResolvedValueOnce({
        response: {
          text: () => JSON.stringify({
            ...mockGeminiResponse,
            invoice_number: "INV-002",
            supplier_name: "Another Supplier",
            total: 200.00,
          }),
        },
      });

      const result = await extractInvoiceData(spreadsheetText, spreadsheetPages);

      expect(result).not.toBeNull();
      expect(result!.invoice_number).toBe("INV-002");
    });
  });
});