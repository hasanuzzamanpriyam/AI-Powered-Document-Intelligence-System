/**
 * Tests for Validation Service
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { saveValidationIssues, getValidationIssues, resolveValidationIssue } from "./validation-service.js";
import { query, closePool } from "../db/client.js";
import type { ValidationIssue } from "@document-intelligence/shared";
import { randomUUID } from "crypto";

// Mock the database
vi.mock("../db/client.js", () => ({
  query: vi.fn(),
  closePool: vi.fn(),
}));

describe("validation-service", () => {
  const mockDocumentId = randomUUID();
  const mockInvoiceId = randomUUID();
  const mockIssueId = randomUUID();

  const mockIssue: ValidationIssue = {
    id: mockIssueId,
    document_id: mockDocumentId,
    rule_code: "MISSING_REQUIRED_FIELD",
    severity: "error",
    message: "Invoice number is required",
    field_name: "invoice_number",
    resolved: false,
    created_at: new Date(),
    resolved_at: null,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  describe("saveValidationIssues", () => {
    it("should save multiple validation issues", async () => {
      const issues = [
        {
          rule_code: "MISSING_REQUIRED_FIELD",
          severity: "error" as const,
          message: "Invoice number is required",
          field_name: "invoice_number",
        },
        {
          rule_code: "FINANCIAL_INCONSISTENCY",
          severity: "warning" as const,
          message: "Subtotal + tax does not equal total",
          field_name: "total",
        },
      ];

      const savedIssues: ValidationIssue[] = issues.map((issue, i) => ({
        ...issue,
        id: randomUUID(),
        document_id: mockDocumentId,
        invoice_id: mockInvoiceId,
        resolved: false,
        created_at: new Date(),
        resolved_at: null,
      }));

      // Mock each call to query to return one issue
      savedIssues.forEach(issue => {
        (query as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ rows: [issue] });
      });

      const result = await saveValidationIssues(mockDocumentId, issues, mockInvoiceId);

      expect(result).toHaveLength(2);
      expect(result[0].rule_code).toBe("MISSING_REQUIRED_FIELD");
      expect(result[1].rule_code).toBe("FINANCIAL_INCONSISTENCY");
      expect(query).toHaveBeenCalledTimes(2);
      expect(query).toHaveBeenCalledWith(
        expect.stringContaining("INSERT INTO validation_issues"),
        expect.arrayContaining([
          mockDocumentId,
          mockInvoiceId,
          "MISSING_REQUIRED_FIELD",
          "error",
          "Invoice number is required",
          "invoice_number",
        ])
      );
    });

    it("should save issues without invoice_id", async () => {
      const issues = [
        {
          rule_code: "MISSING_REQUIRED_FIELD",
          severity: "error" as const,
          message: "Invoice number is required",
          field_name: "invoice_number",
        },
      ];

      const savedIssues: ValidationIssue[] = issues.map((issue) => ({
        ...issue,
        id: randomUUID(),
        document_id: mockDocumentId,
        invoice_id: null,
        resolved: false,
        created_at: new Date(),
        resolved_at: null,
      }));

      savedIssues.forEach(issue => {
        (query as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ rows: [issue] });
      });

      const result = await saveValidationIssues(mockDocumentId, issues);

      expect(result).toHaveLength(1);
      expect(query).toHaveBeenCalledTimes(1);
      expect(query).toHaveBeenCalledWith(
        expect.stringContaining("INSERT INTO validation_issues"),
        expect.arrayContaining([mockDocumentId, null, "MISSING_REQUIRED_FIELD"])
      );
    });
  });

  describe("getValidationIssues", () => {
    it("should return validation issues for document", async () => {
      const issues: ValidationIssue[] = [
        mockIssue,
        { ...mockIssue, id: randomUUID(), rule_code: "FINANCIAL_INCONSISTENCY", severity: "warning" },
      ];

      (query as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ rows: issues });

      const result = await getValidationIssues(mockDocumentId);

      expect(result).toEqual(issues);
      expect(query).toHaveBeenCalledWith(
        expect.stringContaining("SELECT * FROM validation_issues WHERE document_id = $1"),
        [mockDocumentId]
      );
    });

    it("should return empty array for document with no issues", async () => {
      (query as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ rows: [] });

      const result = await getValidationIssues(randomUUID());

      expect(result).toEqual([]);
    });
  });

  describe("resolveValidationIssue", () => {
    it("should mark issue as resolved", async () => {
      const resolvedIssue: ValidationIssue = {
        ...mockIssue,
        resolved: true,
        resolved_at: new Date(),
      };

      (query as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ rows: [resolvedIssue] });

      const result = await resolveValidationIssue(mockIssueId);

      expect(result).not.toBeNull();
      expect(result?.resolved).toBe(true);
      expect(result?.resolved_at).toBeInstanceOf(Date);
      expect(query).toHaveBeenCalled();
    });

    it("should return null if issue not found", async () => {
      (query as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ rows: [] });

      const result = await resolveValidationIssue(randomUUID());

      expect(result).toBeNull();
    });
  });
});