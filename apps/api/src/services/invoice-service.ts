/**
 * Invoice Service - Database operations for extracted invoices
 */
import { query } from "../db/client.js";
import { randomUUID } from "crypto";
import type { ExtractedInvoice, LineItem } from "@document-intelligence/shared";

interface SaveInvoiceData {
  invoice_number: string | null;
  invoice_date: Date | null;
  due_date: Date | null;
  supplier_name: string | null;
  supplier_address: string | null;
  supplier_tax_id: string | null;
  customer_name: string | null;
  customer_address: string | null;
  customer_tax_id: string | null;
  subtotal: number | null;
  tax: number | null;
  total: number | null;
  currency: string | null;
  line_items: LineItem[];
  raw_llm_json: Record<string, unknown>;
  needs_review: boolean;
  confidence_score: number;
}

/**
 * Save or update extracted invoice (upsert by document_id)
 */
export async function saveExtractedInvoice(
  documentId: string,
  data: SaveInvoiceData
): Promise<ExtractedInvoice> {
  const id = randomUUID();
  const now = new Date();

  const result = await query<ExtractedInvoice>(
    `INSERT INTO extracted_invoices (
       id, document_id, invoice_number, invoice_date, due_date,
       vendor_name, vendor_address, vendor_tax_id,
       customer_name, customer_address, customer_tax_id,
       currency, subtotal, tax_amount, total_amount,
       line_items, raw_llm_json, needs_review, confidence_score,
       created_at, updated_at
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $20)
     ON CONFLICT (document_id) DO UPDATE SET
       invoice_number = EXCLUDED.invoice_number,
       invoice_date = EXCLUDED.invoice_date,
       due_date = EXCLUDED.due_date,
       vendor_name = EXCLUDED.vendor_name,
       vendor_address = EXCLUDED.vendor_address,
       vendor_tax_id = EXCLUDED.vendor_tax_id,
       customer_name = EXCLUDED.customer_name,
       customer_address = EXCLUDED.customer_address,
       customer_tax_id = EXCLUDED.customer_tax_id,
       currency = EXCLUDED.currency,
       subtotal = EXCLUDED.subtotal,
       tax_amount = EXCLUDED.tax_amount,
       total_amount = EXCLUDED.total_amount,
       line_items = EXCLUDED.line_items,
       raw_llm_json = EXCLUDED.raw_llm_json,
       needs_review = EXCLUDED.needs_review,
       confidence_score = EXCLUDED.confidence_score,
       updated_at = NOW()
     RETURNING *`,
    [
      id,
      documentId,
      data.invoice_number,
      data.invoice_date,
      data.due_date,
      data.supplier_name,
      data.supplier_address,
      data.supplier_tax_id,
      data.customer_name,
      data.customer_address,
      data.customer_tax_id,
      data.currency,
      data.subtotal,
      data.tax,
      data.total,
      JSON.stringify(data.line_items),
      JSON.stringify(data.raw_llm_json),
      data.needs_review,
      data.confidence_score,
      now,
    ]
  );

  return result.rows[0];
}

/**
 * Get extracted invoice for a document
 */
export async function getExtractedInvoice(documentId: string): Promise<ExtractedInvoice | null> {
  const result = await query<ExtractedInvoice>(
    `SELECT 
      id, document_id, invoice_number, invoice_date, due_date,
      vendor_name as supplier_name, vendor_address as supplier_address, vendor_tax_id as supplier_tax_id,
      customer_name, customer_address, customer_tax_id,
      currency, subtotal, tax_amount as tax, total_amount as total,
      line_items, raw_llm_json, needs_review, confidence_score,
      created_at, updated_at
    FROM extracted_invoices WHERE document_id = $1`,
    [documentId]
  );

  const row = result.rows[0];
  if (!row) return null;
  // Coerce numeric fields from strings (pg returns numeric as string)
  return {
    ...row,
    subtotal: row.subtotal !== null ? Number(row.subtotal) : null,
    tax: row.tax !== null ? Number(row.tax) : null,
    total: row.total !== null ? Number(row.total) : null,
    confidence_score: row.confidence_score !== null ? Number(row.confidence_score) : null,
  };
}

/**
 * Get all extracted invoices for cross-document validation
 */
export async function getAllExtractedInvoices(): Promise<ExtractedInvoice[]> {
  const result = await query<ExtractedInvoice>(
    `SELECT 
      id, document_id, invoice_number, invoice_date, due_date,
      vendor_name as supplier_name, vendor_address as supplier_address, vendor_tax_id as supplier_tax_id,
      customer_name, customer_address, customer_tax_id,
      currency, subtotal, tax_amount as tax, total_amount as total,
      line_items, raw_llm_json, needs_review, confidence_score,
      created_at, updated_at
    FROM extracted_invoices ORDER BY created_at DESC`
  );

  return result.rows.map(row => ({
    ...row,
    subtotal: row.subtotal !== null ? Number(row.subtotal) : null,
    tax: row.tax !== null ? Number(row.tax) : null,
    total: row.total !== null ? Number(row.total) : null,
    confidence_score: row.confidence_score !== null ? Number(row.confidence_score) : null,
  }));
}