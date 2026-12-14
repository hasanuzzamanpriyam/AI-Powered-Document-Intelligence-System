/**
 * Validation rules and functions for the Document Intelligence System
 */
import type { ExtractedInvoice, ValidationIssue, LineItem } from "./types.js";
import { generateId } from "./utils.js";
import { FINANCIAL_TOLERANCE } from "./constants.js";

/**
 * Validation rule codes
 */
export const VALIDATION_RULES = {
  MISSING_REQUIRED_FIELD: "MISSING_REQUIRED_FIELD",
  INVALID_NUMERIC_VALUE: "INVALID_NUMERIC_VALUE",
  DUPLICATE_INVOICE: "DUPLICATE_INVOICE",
  DUPLICATE_INVOICE_NUMBER: "DUPLICATE_INVOICE_NUMBER",
  FINANCIAL_INCONSISTENCY: "FINANCIAL_INCONSISTENCY",
  CROSS_DOC_MISMATCH: "CROSS_DOC_MISMATCH",
  INVALID_DATE_FORMAT: "INVALID_DATE_FORMAT",
  INVALID_CURRENCY: "INVALID_CURRENCY",
  MISSING_LINE_ITEMS: "MISSING_LINE_ITEMS",
  INVALID_LINE_ITEM_QUANTITY: "INVALID_LINE_ITEM_QUANTITY",
  INVALID_LINE_ITEM_PRICE: "INVALID_LINE_ITEM_PRICE",
  DATE_IN_FUTURE: "DATE_IN_FUTURE",
  DATE_TOO_OLD: "DATE_TOO_OLD",
  SUPPLIER_CUSTOMER_SAME: "SUPPLIER_CUSTOMER_SAME",
  TOTAL_LESS_THAN_SUBTOTAL: "TOTAL_LESS_THAN_SUBTOTAL",
  NEGATIVE_AMOUNTS: "NEGATIVE_AMOUNTS",
} as const;

export type ValidationRuleCode = (typeof VALIDATION_RULES)[keyof typeof VALIDATION_RULES];

const REQUIRED_INVOICE_FIELDS = [
  "invoice_number",
  "invoice_date",
  "supplier_name",
  "customer_name",
  "total",
  "currency",
] as const;

const VALID_CURRENCIES = [
  "USD",
  "EUR",
  "GBP",
  "CAD",
  "AUD",
  "JPY",
  "CHF",
  "CNY",
  "INR",
  "BRL",
] as const;

const MAX_INVOICE_AGE_YEARS = 10;

/**
 * Create a validation issue
 */
function createIssue(
  documentId: string,
  ruleCode: ValidationRuleCode,
  severity: "info" | "warning" | "error",
  message: string,
  fieldName: string | null = null
): ValidationIssue {
  return {
    id: generateId(),
    document_id: documentId,
    rule_code: ruleCode,
    severity,
    message,
    field_name: fieldName,
    resolved: false,
    created_at: new Date(),
    resolved_at: null,
  };
}

/**
 * Normalize field-name variations so validation works regardless of whether
 * the invoice object uses the API-facing names (supplier_name, total, tax)
 * or the raw DB column names (vendor_name, total_amount, tax_amount) that
 * are returned by `saveExtractedInvoice`'s `RETURNING *`.
 */
function normalizeInvoice(
  invoice: ExtractedInvoice & {
    vendor_name?: string | null;
    total_amount?: number | null;
    tax_amount?: number | null;
  },
): ExtractedInvoice {
  return {
    ...invoice,
    supplier_name: invoice.supplier_name ?? invoice.vendor_name ?? null,
    customer_name: invoice.customer_name ?? null,
    invoice_number: invoice.invoice_number ?? null,
    invoice_date: invoice.invoice_date ?? null,
    currency: invoice.currency ?? null,
    subtotal: invoice.subtotal ?? null,
    tax: invoice.tax ?? invoice.tax_amount ?? null,
    total: invoice.total ?? invoice.total_amount ?? null,
    line_items: invoice.line_items ?? [],
  };
}

/**
 * Validate an extracted invoice
 */
export function validateExtractedInvoice(
  invoice: ExtractedInvoice,
  existingInvoices: ExtractedInvoice[] = []
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  // Normalize field names so DB column aliases (vendor_name, total_amount, ...) are handled.
  const norm = normalizeInvoice(invoice as any);
  const docId = norm.document_id;

  // Check required fields
  for (const field of REQUIRED_INVOICE_FIELDS) {
    const value = norm[field as keyof ExtractedInvoice];
    if (value === null || value === undefined || value === "") {
      issues.push(
        createIssue(
          docId,
          VALIDATION_RULES.MISSING_REQUIRED_FIELD,
          "error",
          `Required field '${field}' is missing`,
          field
        )
      );
    }
  }

  // Validate numeric fields (only if present)
  if ((norm.subtotal !== null && norm.subtotal < 0) ||
      (norm.tax !== null && norm.tax < 0) ||
      (norm.total !== null && norm.total < 0)) {
    issues.push(
      createIssue(
        docId,
        VALIDATION_RULES.NEGATIVE_AMOUNTS,
        "error",
        "Financial amounts cannot be negative",
        "subtotal/tax/total"
      )
    );
  }

  // Validate currency
  if (!VALID_CURRENCIES.includes(norm.currency as (typeof VALID_CURRENCIES)[number])) {
    issues.push(
      createIssue(
        docId,
        VALIDATION_RULES.INVALID_CURRENCY,
        "warning",
        `Currency '${norm.currency}' is not in the standard list`,
        "currency"
      )
    );
  }

  // Validate line items
  if (!norm.line_items || norm.line_items.length === 0) {
    issues.push(
      createIssue(
        docId,
        VALIDATION_RULES.MISSING_LINE_ITEMS,
        "warning",
        "Invoice has no line items",
        "line_items"
      )
    );
  } else {
    for (let i = 0; i < norm.line_items.length; i++) {
      const item = norm.line_items[i];
      if (item.quantity !== null && item.quantity <= 0) {
        issues.push(
          createIssue(
            docId,
            VALIDATION_RULES.INVALID_LINE_ITEM_QUANTITY,
            "error",
            `Line item ${i + 1}: quantity must be positive`,
            `line_items[${i}].quantity`
          )
        );
      }
      if (item.unit_price !== null && item.unit_price < 0) {
        issues.push(
          createIssue(
            docId,
            VALIDATION_RULES.INVALID_LINE_ITEM_PRICE,
            "error",
            `Line item ${i + 1}: unit price cannot be negative`,
            `line_items[${i}].unit_price`
          )
        );
      }
      if (item.amount !== null && item.amount < 0) {
        issues.push(
          createIssue(
            docId,
            VALIDATION_RULES.INVALID_LINE_ITEM_PRICE,
            "error",
            `Line item ${i + 1}: amount cannot be negative`,
            `line_items[${i}].amount`
          )
        );
      }
      // Check line item amount consistency (only if all values present)
      if (item.quantity !== null && item.unit_price !== null && item.amount !== null) {
        const expectedAmount = item.quantity * item.unit_price;
        if (Math.abs(item.amount - expectedAmount) > Math.abs(expectedAmount * FINANCIAL_TOLERANCE)) {
          issues.push(
            createIssue(
              docId,
              VALIDATION_RULES.FINANCIAL_INCONSISTENCY,
              "warning",
              `Line item ${i + 1}: amount (${item.amount}) doesn't match quantity × unit_price (${expectedAmount})`,
              `line_items[${i}].amount`
            )
          );
        }
      }
    }
  }

  // Financial consistency check
  const { subtotalMatches, totalMatches, discrepancies } = calculateFinancialConsistencyInternal(
    norm.line_items,
    norm.subtotal ?? null,
    norm.tax,
    norm.total ?? null
  );

  if (!subtotalMatches || !totalMatches) {
    issues.push(
      createIssue(
        docId,
        VALIDATION_RULES.FINANCIAL_INCONSISTENCY,
        "error",
        discrepancies.join("; "),
        "subtotal/tax/total"
      )
    );
  }

  // Check total >= subtotal (only if both present)
  if (norm.total !== null && norm.subtotal !== null && norm.total < norm.subtotal) {
    issues.push(
      createIssue(
        docId,
        VALIDATION_RULES.TOTAL_LESS_THAN_SUBTOTAL,
        "error",
        "Total amount is less than subtotal",
        "total"
      )
    );
  }

  // Check supplier and customer are not the same (null-safe)
  const supplierName = norm.supplier_name?.trim().toLowerCase() ?? "";
  const customerName = norm.customer_name?.trim().toLowerCase() ?? "";
  if (
    supplierName &&
    customerName &&
    supplierName === customerName
  ) {
    issues.push(
      createIssue(
        docId,
        VALIDATION_RULES.SUPPLIER_CUSTOMER_SAME,
        "warning",
        "Supplier and customer names are identical",
        "supplier_name/customer_name"
      )
    );
  }

  // Check invoice date is not in future
  const now = new Date();
  if (norm.invoice_date > now) {
    issues.push(
      createIssue(
        docId,
        VALIDATION_RULES.DATE_IN_FUTURE,
        "warning",
        "Invoice date is in the future",
        "invoice_date"
      )
    );
  }

  // Check invoice date is not too old
  const maxAgeDate = new Date();
  maxAgeDate.setFullYear(maxAgeDate.getFullYear() - MAX_INVOICE_AGE_YEARS);
  if (norm.invoice_date < maxAgeDate) {
    issues.push(
      createIssue(
        docId,
        VALIDATION_RULES.DATE_TOO_OLD,
        "info",
        `Invoice date is more than ${MAX_INVOICE_AGE_YEARS} years old`,
        "invoice_date"
      )
    );
  }

  // Check for duplicate invoice numbers
  const duplicates = existingInvoices.filter(
    (existing) =>
      existing.invoice_number === norm.invoice_number &&
      existing.supplier_name === norm.supplier_name &&
      existing.id !== norm.id
  );
  if (duplicates.length > 0) {
    issues.push(
      createIssue(
        docId,
        VALIDATION_RULES.DUPLICATE_INVOICE,
        "warning",
        `Duplicate invoice number '${norm.invoice_number}' for supplier '${norm.supplier_name}' found in ${duplicates.length} other document(s)`,
        "invoice_number"
      )
    );
  }

  return issues;
}

/**
 * Cross-document validation: compare invoice against other invoices
 */
export function validateCrossDocument(
  invoice: ExtractedInvoice,
  otherInvoices: ExtractedInvoice[] = []
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  // Normalize field names so DB column aliases (vendor_name, total_amount, ...) are handled.
  const norm = normalizeInvoice(invoice as any);
  const docId = norm.document_id;

  for (const other of otherInvoices) {
    const otherNorm = normalizeInvoice(other as any);
    // Check for total amount mismatch for same supplier/customer (only if both totals present)
    if (
      otherNorm.supplier_name === norm.supplier_name &&
      otherNorm.customer_name === norm.customer_name &&
      otherNorm.invoice_number !== norm.invoice_number &&
      otherNorm.total !== null &&
      norm.total !== null
    ) {
      const totalDiff = Math.abs(otherNorm.total - norm.total);
      const tolerance = Math.abs(norm.total * FINANCIAL_TOLERANCE);
      if (totalDiff > tolerance) {
        issues.push(
          createIssue(
            docId,
            VALIDATION_RULES.CROSS_DOC_MISMATCH,
            "warning",
            `Total amount differs from invoice ${otherNorm.invoice_number} (${otherNorm.supplier_name} → ${otherNorm.customer_name}): ${otherNorm.total} vs ${norm.total}`,
            "total"
          )
        );
      }
    }

    // Check for supplier name mismatch with same tax ID
    if (
      otherNorm.supplier_tax_id &&
      norm.supplier_tax_id &&
      otherNorm.supplier_tax_id === norm.supplier_tax_id &&
      otherNorm.supplier_name !== norm.supplier_name
    ) {
      issues.push(
        createIssue(
          docId,
          VALIDATION_RULES.CROSS_DOC_MISMATCH,
          "warning",
          `Supplier name differs for same tax ID: '${otherNorm.supplier_name}' vs '${norm.supplier_name}'`,
          "supplier_name"
        )
      );
    }

    // Check for customer name mismatch with same tax ID
    if (
      otherNorm.customer_tax_id &&
      norm.customer_tax_id &&
      otherNorm.customer_tax_id === norm.customer_tax_id &&
      otherNorm.customer_name !== norm.customer_name
    ) {
      issues.push(
        createIssue(
          docId,
          VALIDATION_RULES.CROSS_DOC_MISMATCH,
          "warning",
          `Customer name differs for same tax ID: '${otherNorm.customer_name}' vs '${norm.customer_name}'`,
          "customer_name"
        )
      );
    }
  }

  return issues;
}

/**
 * Internal financial consistency calculation (without creating issues)
 */
function calculateFinancialConsistencyInternal(
  lineItems: LineItem[],
  subtotal: number | null,
  tax: number | null,
  total: number | null,
  tolerance: number = FINANCIAL_TOLERANCE
): {
  subtotalMatches: boolean;
  totalMatches: boolean;
  discrepancies: string[];
} {
  const discrepancies: string[] = [];

  // Calculate subtotal only from line items with both quantity and unit_price present
  const calculatedSubtotal = lineItems.reduce(
    (sum, item) => {
      if (item.quantity !== null && item.unit_price !== null) {
        return sum + item.quantity * item.unit_price;
      }
      return sum;
    },
    0
  );

  // Handle null subtotal
  if (subtotal === null) {
    discrepancies.push("Subtotal is missing");
  } else if (lineItems.length > 0) {
    const subtotalNum = Number(subtotal);
    if (Number.isNaN(subtotalNum)) {
      discrepancies.push("Subtotal is not a valid number");
    } else {
      const subtotalDiff = Math.abs(calculatedSubtotal - subtotalNum);
      const subtotalMatches = subtotalDiff <= Math.abs(subtotalNum * tolerance);

      if (!subtotalMatches) {
        discrepancies.push(
          `Subtotal mismatch: calculated ${calculatedSubtotal.toFixed(2)}, declared ${subtotalNum.toFixed(2)}`
        );
      }
    }
  }

  // Handle null total
  if (total === null) {
    discrepancies.push("Total is missing");
  } else {
    const totalNum = Number(total);
    const taxNum = tax !== null ? Number(tax) : 0;
    if (Number.isNaN(totalNum) || (tax !== null && Number.isNaN(taxNum))) {
      discrepancies.push("Total is not a valid number");
    } else if (lineItems.length > 0) {
      const calculatedTotal = calculatedSubtotal + taxNum;
      const totalDiff = Math.abs(calculatedTotal - totalNum);
      const totalMatches = totalDiff <= Math.abs(totalNum * tolerance);

      if (!totalMatches) {
        discrepancies.push(
          `Total mismatch: calculated ${calculatedTotal.toFixed(2)}, declared ${totalNum.toFixed(2)}`
        );
      }
    }
  }

  return {
    subtotalMatches: subtotal !== null && discrepancies.every(d => !d.includes("Subtotal")),
    totalMatches: total !== null && discrepancies.every(d => !d.includes("Total")),
    discrepancies,
  };
}