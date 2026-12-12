/**
 * Validation Service - Database operations for validation issues
 */
import { query } from "../db/client.js";
import { randomUUID } from "crypto";
import type { ValidationIssue, ValidationSeverity } from "@document-intelligence/shared";

interface CreateValidationIssueData {
  rule_code: string;
  severity: ValidationSeverity;
  message: string;
  field_name: string | null;
}

/**
 * Save validation issues for a document
 */
export async function saveValidationIssues(
  documentId: string,
  issues: CreateValidationIssueData[],
  invoiceId?: string
): Promise<ValidationIssue[]> {
  if (issues.length === 0) {
    return [];
  }

  const now = new Date();
  const savedIssues: ValidationIssue[] = [];

  for (const issue of issues) {
    const id = randomUUID();

    const result = await query<ValidationIssue>(
      `INSERT INTO validation_issues (id, document_id, invoice_id, rule_code, severity, message, field_name, resolved, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, false, $8)
       RETURNING *`,
      [id, documentId, invoiceId || null, issue.rule_code, issue.severity, issue.message, issue.field_name, now]
    );

    savedIssues.push(result.rows[0]);
  }

  return savedIssues;
}

/**
 * Get validation issues for a document
 */
export async function getValidationIssues(documentId: string): Promise<ValidationIssue[]> {
  const result = await query<ValidationIssue>(
    "SELECT * FROM validation_issues WHERE document_id = $1 ORDER BY created_at DESC",
    [documentId]
  );

  return result.rows;
}

/**
 * Resolve a validation issue
 */
export async function resolveValidationIssue(issueId: string, resolved = true): Promise<ValidationIssue | null> {
  const resolvedAt = resolved ? new Date() : null;

  const result = await query<ValidationIssue>(
    `UPDATE validation_issues 
     SET resolved = $2, resolved_at = $3 
     WHERE id = $1 
     RETURNING *`,
    [issueId, resolved, resolvedAt]
  );

  return result.rows[0] || null;
}