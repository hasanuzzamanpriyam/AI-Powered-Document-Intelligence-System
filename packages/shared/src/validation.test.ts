/**
 * Tests for shared validation functions
 */
import { describe, it, expect } from "vitest";
import { validateExtractedInvoice, validateCrossDocument, VALIDATION_RULES } from "./validation";
import type { ExtractedInvoice, LineItem } from "./types";
import { generateId } from "./utils";

function createValidInvoice(overrides: Partial<ExtractedInvoice> = {}): ExtractedInvoice {
  const now = new Date();
  return {
    id: generateId(),
    document_id: generateId(),
    invoice_number: "INV-001",
    invoice_date: new Date("2024-01-15"),
    due_date: new Date("2024-02-15"),
    supplier_name: "Acme Corp",
    supplier_address: "123 Main St",
    supplier_tax_id: "TAX123",
    customer_name: "Client Inc",
    customer_address: "456 Oak Ave",
    customer_tax_id: "TAX456",
    subtotal: 1000,
    tax: 100,
    total: 1100,
    currency: "USD",
    line_items: [
      { description: "Service A", quantity: 10, unit_price: 100, amount: 1000 },
    ],
    raw_llm_json: {},
    needs_review: false,
    confidence_score: 0.95,
    created_at: now,
    updated_at: now,
    ...overrides,
  };
}

describe("validateExtractedInvoice", () => {
  describe("required fields", () => {
    it("returns no issues for valid invoice", () => {
      const invoice = createValidInvoice();
      const issues = validateExtractedInvoice(invoice);
      expect(issues).toHaveLength(0);
    });

    it("detects missing invoice_number", () => {
      const invoice = createValidInvoice({ invoice_number: "" });
      const issues = validateExtractedInvoice(invoice);
      expect(issues.some((i) => i.rule_code === VALIDATION_RULES.MISSING_REQUIRED_FIELD && i.field_name === "invoice_number")).toBe(true);
    });

    it("detects missing invoice_date", () => {
      const invoice = createValidInvoice({ invoice_date: null as any });
      const issues = validateExtractedInvoice(invoice);
      expect(issues.some((i) => i.rule_code === VALIDATION_RULES.MISSING_REQUIRED_FIELD && i.field_name === "invoice_date")).toBe(true);
    });

    it("detects missing supplier_name", () => {
      const invoice = createValidInvoice({ supplier_name: "" });
      const issues = validateExtractedInvoice(invoice);
      expect(issues.some((i) => i.rule_code === VALIDATION_RULES.MISSING_REQUIRED_FIELD && i.field_name === "supplier_name")).toBe(true);
    });

    it("detects missing customer_name", () => {
      const invoice = createValidInvoice({ customer_name: "" });
      const issues = validateExtractedInvoice(invoice);
      expect(issues.some((i) => i.rule_code === VALIDATION_RULES.MISSING_REQUIRED_FIELD && i.field_name === "customer_name")).toBe(true);
    });

    it("detects missing total", () => {
      const invoice = createValidInvoice({ total: null as any });
      const issues = validateExtractedInvoice(invoice);
      expect(issues.some((i) => i.rule_code === VALIDATION_RULES.MISSING_REQUIRED_FIELD && i.field_name === "total")).toBe(true);
    });

    it("detects missing currency", () => {
      const invoice = createValidInvoice({ currency: "" });
      const issues = validateExtractedInvoice(invoice);
      expect(issues.some((i) => i.rule_code === VALIDATION_RULES.MISSING_REQUIRED_FIELD && i.field_name === "currency")).toBe(true);
    });
  });

  describe("numeric validation", () => {
    it("detects negative subtotal", () => {
      const invoice = createValidInvoice({ subtotal: -100 });
      const issues = validateExtractedInvoice(invoice);
      expect(issues.some((i) => i.rule_code === VALIDATION_RULES.NEGATIVE_AMOUNTS)).toBe(true);
    });

    it("detects negative tax", () => {
      const invoice = createValidInvoice({ tax: -50 });
      const issues = validateExtractedInvoice(invoice);
      expect(issues.some((i) => i.rule_code === VALIDATION_RULES.NEGATIVE_AMOUNTS)).toBe(true);
    });

    it("detects negative total", () => {
      const invoice = createValidInvoice({ total: -200 });
      const issues = validateExtractedInvoice(invoice);
      expect(issues.some((i) => i.rule_code === VALIDATION_RULES.NEGATIVE_AMOUNTS)).toBe(true);
    });
  });

  describe("currency validation", () => {
    it("warns for non-standard currency", () => {
      const invoice = createValidInvoice({ currency: "XYZ" });
      const issues = validateExtractedInvoice(invoice);
      expect(issues.some((i) => i.rule_code === VALIDATION_RULES.INVALID_CURRENCY)).toBe(true);
    });

    it("accepts standard currencies", () => {
      for (const currency of ["USD", "EUR", "GBP", "CAD", "AUD", "JPY", "CHF", "CNY", "INR", "BRL"]) {
        const invoice = createValidInvoice({ currency });
        const issues = validateExtractedInvoice(invoice);
        expect(issues.some((i) => i.rule_code === VALIDATION_RULES.INVALID_CURRENCY)).toBe(false);
      }
    });
  });

  describe("line items validation", () => {
    it("warns when line items are missing", () => {
      const invoice = createValidInvoice({ line_items: [] });
      const issues = validateExtractedInvoice(invoice);
      expect(issues.some((i) => i.rule_code === VALIDATION_RULES.MISSING_LINE_ITEMS)).toBe(true);
    });

    it("detects invalid quantity (<= 0)", () => {
      const invoice = createValidInvoice({
        line_items: [{ description: "Item", quantity: 0, unit_price: 100, amount: 1000 }],
      });
      const issues = validateExtractedInvoice(invoice);
      expect(issues.some((i) => i.rule_code === VALIDATION_RULES.INVALID_LINE_ITEM_QUANTITY)).toBe(true);
    });

    it("detects negative unit_price", () => {
      const invoice = createValidInvoice({
        line_items: [{ description: "Item", quantity: 1, unit_price: -10, amount: 100 }],
      });
      const issues = validateExtractedInvoice(invoice);
      expect(issues.some((i) => i.rule_code === VALIDATION_RULES.INVALID_LINE_ITEM_PRICE)).toBe(true);
    });

    it("detects negative amount", () => {
      const invoice = createValidInvoice({
        line_items: [{ description: "Item", quantity: 1, unit_price: 100, amount: -100 }],
      });
      const issues = validateExtractedInvoice(invoice);
      expect(issues.some((i) => i.rule_code === VALIDATION_RULES.INVALID_LINE_ITEM_PRICE)).toBe(true);
    });

    it("detects line item amount inconsistency", () => {
      const invoice = createValidInvoice({
        line_items: [{ description: "Item", quantity: 10, unit_price: 100, amount: 500 }], // Should be 1000
      });
      const issues = validateExtractedInvoice(invoice);
      expect(issues.some((i) => i.rule_code === VALIDATION_RULES.FINANCIAL_INCONSISTENCY && i.field_name === "line_items[0].amount")).toBe(true);
    });
  });

  describe("financial consistency", () => {
    it("detects subtotal mismatch", () => {
      const invoice = createValidInvoice({
        subtotal: 2000, // Line items sum to 1000
        line_items: [{ description: "Item", quantity: 10, unit_price: 100, amount: 1000 }],
      });
      const issues = validateExtractedInvoice(invoice);
      expect(issues.some((i) => i.rule_code === VALIDATION_RULES.FINANCIAL_INCONSISTENCY && i.message.includes("Subtotal mismatch"))).toBe(true);
    });

    it("detects total mismatch", () => {
      const invoice = createValidInvoice({
        total: 2000, // Subtotal 1000 + tax 100 = 1100
      });
      const issues = validateExtractedInvoice(invoice);
      expect(issues.some((i) => i.rule_code === VALIDATION_RULES.FINANCIAL_INCONSISTENCY && i.message.includes("Total mismatch"))).toBe(true);
    });

    it("detects total less than subtotal", () => {
      const invoice = createValidInvoice({
        subtotal: 1000,
        total: 500,
      });
      const issues = validateExtractedInvoice(invoice);
      expect(issues.some((i) => i.rule_code === VALIDATION_RULES.TOTAL_LESS_THAN_SUBTOTAL)).toBe(true);
    });

    it("allows tolerance for minor differences", () => {
      // 2% tolerance: 1000 * 0.02 = 20, so 1015 should pass
      const invoice = createValidInvoice({
        subtotal: 1015,
        line_items: [{ description: "Item", quantity: 10, unit_price: 100, amount: 1000 }],
      });
      const issues = validateExtractedInvoice(invoice);
      expect(issues.some((i) => i.rule_code === VALIDATION_RULES.FINANCIAL_INCONSISTENCY && i.message.includes("Subtotal mismatch"))).toBe(false);
    });
  });

  describe("supplier/customer validation", () => {
    it("warns when supplier and customer are the same", () => {
      const invoice = createValidInvoice({
        supplier_name: "Acme Corp",
        customer_name: "Acme Corp",
      });
      const issues = validateExtractedInvoice(invoice);
      expect(issues.some((i) => i.rule_code === VALIDATION_RULES.SUPPLIER_CUSTOMER_SAME)).toBe(true);
    });

    it("is case-insensitive for supplier/customer comparison", () => {
      const invoice = createValidInvoice({
        supplier_name: "ACME CORP",
        customer_name: "acme corp",
      });
      const issues = validateExtractedInvoice(invoice);
      expect(issues.some((i) => i.rule_code === VALIDATION_RULES.SUPPLIER_CUSTOMER_SAME)).toBe(true);
    });
  });

  describe("date validation", () => {
    it("warns for future invoice date", () => {
      const futureDate = new Date();
      futureDate.setFullYear(futureDate.getFullYear() + 1);
      const invoice = createValidInvoice({ invoice_date: futureDate });
      const issues = validateExtractedInvoice(invoice);
      expect(issues.some((i) => i.rule_code === VALIDATION_RULES.DATE_IN_FUTURE)).toBe(true);
    });

    it("warns for very old invoice date", () => {
      const oldDate = new Date();
      oldDate.setFullYear(oldDate.getFullYear() - 15);
      const invoice = createValidInvoice({ invoice_date: oldDate });
      const issues = validateExtractedInvoice(invoice);
      expect(issues.some((i) => i.rule_code === VALIDATION_RULES.DATE_TOO_OLD)).toBe(true);
    });
  });

  describe("duplicate detection", () => {
    it("warns for duplicate invoice number and supplier", () => {
      const existing = createValidInvoice({ id: generateId(), invoice_number: "INV-001", supplier_name: "Acme Corp" });
      const invoice = createValidInvoice({ invoice_number: "INV-001", supplier_name: "Acme Corp" });
      const issues = validateExtractedInvoice(invoice, [existing]);
      expect(issues.some((i) => i.rule_code === VALIDATION_RULES.DUPLICATE_INVOICE)).toBe(true);
    });

    it("does not warn for same invoice number different supplier", () => {
      const existing = createValidInvoice({ id: generateId(), invoice_number: "INV-001", supplier_name: "Acme Corp" });
      const invoice = createValidInvoice({ invoice_number: "INV-001", supplier_name: "Other Corp" });
      const issues = validateExtractedInvoice(invoice, [existing]);
      expect(issues.some((i) => i.rule_code === VALIDATION_RULES.DUPLICATE_INVOICE)).toBe(false);
    });

    it("does not warn for same invoice (same id)", () => {
      const invoice = createValidInvoice({ invoice_number: "INV-001", supplier_name: "Acme Corp" });
      const issues = validateExtractedInvoice(invoice, [invoice]);
      expect(issues.some((i) => i.rule_code === VALIDATION_RULES.DUPLICATE_INVOICE)).toBe(false);
    });
  });
});

describe("validateCrossDocument", () => {
  it("returns no issues for empty other invoices", () => {
    const invoice = createValidInvoice();
    const issues = validateCrossDocument(invoice, []);
    expect(issues).toHaveLength(0);
  });

  it("detects total mismatch for same supplier/customer", () => {
    const other = createValidInvoice({
      id: generateId(),
      invoice_number: "INV-002",
      supplier_name: "Acme Corp",
      customer_name: "Client Inc",
      total: 2000,
    });
    const invoice = createValidInvoice({
      invoice_number: "INV-001",
      supplier_name: "Acme Corp",
      customer_name: "Client Inc",
      total: 1100, // Different from 2000
    });
    const issues = validateCrossDocument(invoice, [other]);
    expect(issues.some((i) => i.rule_code === VALIDATION_RULES.CROSS_DOC_MISMATCH && i.message.includes("Total amount differs"))).toBe(true);
  });

  it("allows tolerance for total mismatch", () => {
    const other = createValidInvoice({
      id: generateId(),
      invoice_number: "INV-002",
      supplier_name: "Acme Corp",
      customer_name: "Client Inc",
      total: 1120, // Within 2% of 1100
    });
    const invoice = createValidInvoice({
      invoice_number: "INV-001",
      supplier_name: "Acme Corp",
      customer_name: "Client Inc",
      total: 1100,
    });
    const issues = validateCrossDocument(invoice, [other]);
    expect(issues.some((i) => i.rule_code === VALIDATION_RULES.CROSS_DOC_MISMATCH && i.message.includes("Total amount differs"))).toBe(false);
  });

  it("detects supplier name mismatch for same tax ID", () => {
    const other = createValidInvoice({
      id: generateId(),
      invoice_number: "INV-002",
      supplier_name: "Acme Corp",
      supplier_tax_id: "TAX123",
    });
    const invoice = createValidInvoice({
      invoice_number: "INV-001",
      supplier_name: "Acme Inc", // Different name
      supplier_tax_id: "TAX123", // Same tax ID
    });
    const issues = validateCrossDocument(invoice, [other]);
    expect(issues.some((i) => i.rule_code === VALIDATION_RULES.CROSS_DOC_MISMATCH && i.message.includes("Supplier name differs"))).toBe(true);
  });

  it("detects customer name mismatch for same tax ID", () => {
    const other = createValidInvoice({
      id: generateId(),
      invoice_number: "INV-002",
      customer_name: "Client Inc",
      customer_tax_id: "TAX456",
    });
    const invoice = createValidInvoice({
      invoice_number: "INV-001",
      customer_name: "Client LLC", // Different name
      customer_tax_id: "TAX456", // Same tax ID
    });
    const issues = validateCrossDocument(invoice, [other]);
    expect(issues.some((i) => i.rule_code === VALIDATION_RULES.CROSS_DOC_MISMATCH && i.message.includes("Customer name differs"))).toBe(true);
  });

  it("does not flag when tax IDs are different", () => {
    const other = createValidInvoice({
      id: generateId(),
      invoice_number: "INV-002",
      supplier_name: "Acme Corp",
      supplier_tax_id: "TAX123",
    });
    const invoice = createValidInvoice({
      invoice_number: "INV-001",
      supplier_name: "Acme Inc",
      supplier_tax_id: "TAX999", // Different tax ID
    });
    const issues = validateCrossDocument(invoice, [other]);
    expect(issues.some((i) => i.rule_code === VALIDATION_RULES.CROSS_DOC_MISMATCH && i.message.includes("Supplier name differs"))).toBe(false);
  });
});