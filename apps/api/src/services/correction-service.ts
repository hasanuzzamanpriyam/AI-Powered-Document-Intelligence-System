/**
 * Correction Service - Database operations for document corrections audit log
 */
import { query } from "../db/client.js";
import { randomUUID } from "crypto";
import type { DocumentCorrection } from "@document-intelligence/shared";

interface SaveCorrectionData {
  documentId: string;
  fieldPath: string;
  oldValue: string | number | null;
  newValue: string | number;
  invoiceId?: string;
}

/**
 * Save a document correction to audit log
 */
export async function saveDocumentCorrection(
  documentId: string,
  fieldPath: string,
  oldValue: string | number | null,
  newValue: string | number,
  invoiceId?: string
): Promise<DocumentCorrection> {
  const id = randomUUID();
  const now = new Date();

  const result = await query<DocumentCorrection>(
    `INSERT INTO document_corrections (id, document_id, invoice_id, field_path, old_value, new_value, corrected_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [
      id,
      documentId,
      invoiceId || null,
      fieldPath,
      oldValue ? JSON.stringify(oldValue) : null,
      JSON.stringify(newValue),
      now,
    ]
  );

  return result.rows[0];
}

/**
 * Get correction history for a document
 */
export async function getDocumentCorrections(documentId: string): Promise<DocumentCorrection[]> {
  const result = await query<DocumentCorrection>(
    "SELECT * FROM document_corrections WHERE document_id = $1 ORDER BY corrected_at DESC",
    [documentId]
  );

  return result.rows;
}