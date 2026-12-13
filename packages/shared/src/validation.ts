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
 * Validate an extracted invoice
 */
export function validateExtractedInvoice(
  invoice: ExtractedInvoice,
  existingInvoices: ExtractedInvoice[] = []
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const docId = invoice.document_id;

  // Check required fields
  for (const field of REQUIRED_INVOICE_FIELDS) {
    const value = invoice[field as keyof ExtractedInvoice];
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
  if ((invoice.subtotal !== null && invoice.subtotal < 0) ||
      (invoice.tax !== null && invoice.tax < 0) ||
      (invoice.total !== null && invoice.total < 0)) {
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
  if (!VALID_CURRENCIES.includes(invoice.currency as (typeof VALID_CURRENCIES)[number])) {
    issues.push(
      createIssue(
        docId,
        VALIDATION_RULES.INVALID_CURRENCY,
        "warning",
        `Currency '${invoice.currency}' is not in the standard list`,
        "currency"
      )
    );
  }

  // Validate line items
  if (!invoice.line_items || invoice.line_items.length === 0) {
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
    for (let i = 0; i < invoice.line_items.length; i++) {
      const item = invoice.line_items[i];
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
    invoice.line_items,
    invoice.subtotal ?? null,
    invoice.tax,
    invoice.total ?? null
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
  if (invoice.total !== null && invoice.subtotal !== null && invoice.total < invoice.subtotal) {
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
  const supplierName = invoice.supplier_name?.trim().toLowerCase() ?? "";
  const customerName = invoice.customer_name?.trim().toLowerCase() ?? "";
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
  if (invoice.invoice_date > now) {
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
  if (invoice.invoice_date < maxAgeDate) {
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
      existing.invoice_number === invoice.invoice_number &&
      existing.supplier_name === invoice.supplier_name &&
      existing.id !== invoice.id
  );
  if (duplicates.length > 0) {
    issues.push(
      createIssue(
        docId,
        VALIDATION_RULES.DUPLICATE_INVOICE,
        "warning",
        `Duplicate invoice number '${invoice.invoice_number}' for supplier '${invoice.supplier_name}' found in ${duplicates.length} other document(s)`,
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
  const docId = invoice.document_id;

  for (const other of otherInvoices) {
    // Check for total amount mismatch for same supplier/customer (only if both totals present)
    if (
      other.supplier_name === invoice.supplier_name &&
      other.customer_name === invoice.customer_name &&
      other.invoice_number !== invoice.invoice_number &&
      other.total !== null &&
      invoice.total !== null
    ) {
      const totalDiff = Math.abs(other.total - invoice.total);
      const tolerance = Math.abs(invoice.total * FINANCIAL_TOLERANCE);
      if (totalDiff > tolerance) {
        issues.push(
          createIssue(
            docId,
            VALIDATION_RULES.CROSS_DOC_MISMATCH,
            "warning",
            `Total amount differs from invoice ${other.invoice_number} (${other.supplier_name} → ${other.customer_name}): ${other.total} vs ${invoice.total}`,
            "total"
          )
        );
      }
    }

    // Check for supplier name mismatch with same tax ID
    if (
      other.supplier_tax_id &&
      invoice.supplier_tax_id &&
      other.supplier_tax_id === invoice.supplier_tax_id &&
      other.supplier_name !== invoice.supplier_name
    ) {
      issues.push(
        createIssue(
          docId,
          VALIDATION_RULES.CROSS_DOC_MISMATCH,
          "warning",
          `Supplier name differs for same tax ID: '${other.supplier_name}' vs '${invoice.supplier_name}'`,
          "supplier_name"
        )
      );
    }

    // Check for customer name mismatch with same tax ID
    if (
      other.customer_tax_id &&
      invoice.customer_tax_id &&
      other.customer_tax_id === invoice.customer_tax_id &&
      other.customer_name !== invoice.customer_name
    ) {
      issues.push(
        createIssue(
          docId,
          VALIDATION_RULES.CROSS_DOC_MISMATCH,
          "warning",
          `Customer name differs for same tax ID: '${other.customer_name}' vs '${invoice.customer_name}'`,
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
  } else {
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
    } else {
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