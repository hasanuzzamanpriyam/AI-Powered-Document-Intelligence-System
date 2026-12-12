import { randomUUID } from "crypto";
import { mkdir, writeFile } from "fs/promises";
import { extname, join } from "path";
import type { FastifyInstance } from "fastify";
import { SUPPORTED_MIME_TYPES, MAX_FILE_SIZE } from "@document-intelligence/shared";
import { env } from "../config/env.js";
import { query } from "../db/client.js";
import {
  createDocumentRecord,
  getDocument,
  getDocumentPages,
  getDocuments,
  saveProcessingJob,
  updateDocumentStatus,
} from "../services/document-service.js";
import { getExtractedInvoice } from "../services/invoice-service.js";
import { getValidationIssues, saveValidationIssues } from "../services/validation-service.js";
import { getDocumentCorrections, saveDocumentCorrection } from "../services/correction-service.js";
import { addDocumentProcessingJob } from "../services/queue.js";
import { validateExtractedInvoice, validateCrossDocument } from "@document-intelligence/shared";

const MIME_TO_EXT: Record<string, string> = {
  "application/pdf": ".pdf",
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/tiff": ".tiff",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ".xlsx",
  "application/vnd.ms-excel": ".xls",
  "text/csv": ".csv",
};

const EXT_TO_MIME: Record<string, string> = {
  ".pdf": "application/pdf",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".tif": "image/tiff",
  ".tiff": "image/tiff",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".xls": "application/vnd.ms-excel",
  ".csv": "text/csv",
};

function normalizeMimeType(mimeType: string, filename?: string): string {
  const lower = (mimeType || "").toLowerCase();
  const ext = extname(filename || "").toLowerCase();
  if (SUPPORTED_MIME_TYPES.includes(lower as any)) return lower;
  if ((lower === "application/octet-stream" || lower === "text/plain" || lower === "application/vnd.ms-excel" || lower === "") && ext && EXT_TO_MIME[ext]) {
    return EXT_TO_MIME[ext];
  }
  return lower;
}

const documentParamsSchema = {
  type: "object",
  properties: { id: { type: "string", format: "uuid" } },
  required: ["id"],
} as const;

const errorResponseSchema = {
  type: "object",
  properties: {
    success: { type: "boolean" },
    error: {
      type: "object",
      properties: {
        code: { type: "string" },
        message: { type: "string" },
        details: {},
      },
    },
  },
} as const;

export async function documentRoutes(fastify: FastifyInstance): Promise<void> {
  // POST /api/documents/upload - supports multi-file uploads via request.files()
  fastify.post("/upload", {
    schema: {
      description: "Upload one or more documents for processing",
      tags: ["Documents"],
      consumes: ["multipart/form-data"],
    },
  }, async (request, reply) => {
    const parts = request.files();
    const uploaded: any[] = [];
    const errors: any[] = [];

    await mkdir(env.UPLOAD_DIR, { recursive: true });

    for await (const part of parts) {
      try {
        const mimeType = normalizeMimeType(part.mimetype, part.filename);
        if (!SUPPORTED_MIME_TYPES.includes(mimeType as any)) {
          errors.push({ filename: part.filename, code: "UNSUPPORTED_TYPE", message: `Unsupported file type: ${part.mimetype}` });
          // drain stream
          await part.toBuffer().catch(() => undefined);
          continue;
        }

        const buffer = await part.toBuffer();
        if (buffer.length === 0) {
          errors.push({ filename: part.filename, code: "EMPTY_FILE", message: "File is empty" });
          continue;
        }
        if (buffer.length > env.MAX_FILE_SIZE || buffer.length > MAX_FILE_SIZE) {
          errors.push({ filename: part.filename, code: "FILE_TOO_LARGE", message: `File exceeds max size (${Math.min(env.MAX_FILE_SIZE, MAX_FILE_SIZE)} bytes)` });
          continue;
        }

        const ext = MIME_TO_EXT[mimeType] || extname(part.filename || "") || "";
        const filename = `${randomUUID()}${ext}`;
        const storagePath = join(env.UPLOAD_DIR, filename);
        await writeFile(storagePath, buffer);

        const document = await createDocumentRecord({
          filename,
          original_name: part.filename || filename,
          mime_type: mimeType,
          file_size: buffer.length,
          storage_path: storagePath,
        });

        const job = await addDocumentProcessingJob({
          documentId: document.id,
          filePath: storagePath,
          mimeType: mimeType as any,
        });
        await saveProcessingJob(document.id, String(job.id ?? randomUUID()), "documentProcessing").catch(() => undefined);

        uploaded.push({
          id: document.id,
          filename: document.filename,
          original_name: (document as any).original_name,
          status: document.status,
          mime_type: document.mime_type,
          file_size: document.file_size,
          job_id: job.id ?? null,
        });
      } catch (err) {
        errors.push({
          filename: (part as any)?.filename,
          code: "UPLOAD_FAILED",
          message: err instanceof Error ? err.message : "Upload failed",
        });
      }
    }

    if (uploaded.length === 0) {
      return reply.status(400).send({
        success: false,
        error: { code: "NO_VALID_FILES", message: "No valid files were uploaded", details: { errors } },
      });
    }

    return reply.status(201).send({
      success: true,
      data: {
        documents: uploaded,
        errors,
      },
    });
  });

  // GET /api/documents/:id
  fastify.get("/:id", { schema: { params: documentParamsSchema } }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const document = await getDocument(id);
    if (!document) return reply.status(404).send({ success: false, error: { code: "NOT_FOUND", message: "Document not found" } });
    return { success: true, data: document };
  });

  // GET /api/documents/:id/status
  fastify.get("/:id/status", { schema: { params: documentParamsSchema } }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const document = await getDocument(id);
    if (!document) return reply.status(404).send({ success: false, error: { code: "NOT_FOUND", message: "Document not found" } });

    const jobRow = await query<{ status: string; progress: number; error_message: string | null }>(
      `SELECT status, progress, error_message FROM processing_jobs WHERE document_id = $1 ORDER BY created_at DESC LIMIT 1`,
      [id]
    );

    const job = jobRow.rows[0];
    return {
      success: true,
      data: {
        documentId: document.id,
        status: document.status,
        progress: job?.progress ?? (document.status === "completed" ? 100 : 0),
        current_step: job?.status ?? null,
        error_reason: (document as any).error_reason ?? job?.error_message ?? null,
        processed_at: (document as any).processed_at ?? null,
      },
    };
  });

  // GET /api/documents/:id/result
  fastify.get("/:id/result", { schema: { params: documentParamsSchema } }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const document = await getDocument(id);
    if (!document) return reply.status(404).send({ success: false, error: { code: "NOT_FOUND", message: "Document not found" } });

    const [invoice, pages, issues, corrections] = await Promise.all([
      getExtractedInvoice(id),
      getDocumentPages(id),
      getValidationIssues(id),
      getDocumentCorrections(id),
    ]);

    return {
      success: true,
      data: {
        document,
        invoice,
        pages,
        validation_issues: issues,
        corrections,
      },
    };
  });

  // POST /api/documents/:id/reprocess
  fastify.post("/:id/reprocess", { schema: { params: documentParamsSchema } }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const document = await getDocument(id);
    if (!document) return reply.status(404).send({ success: false, error: { code: "NOT_FOUND", message: "Document not found" } });
    if (document.status === "processing") {
      return reply.status(409).send({ success: false, error: { code: "ALREADY_PROCESSING", message: "Document is currently processing" } });
    }

    await query("DELETE FROM extracted_invoices WHERE document_id = $1", [id]);
    await query("DELETE FROM validation_issues WHERE document_id = $1", [id]);
    await query("DELETE FROM document_embeddings WHERE document_id = $1", [id]);
    await query("DELETE FROM document_pages_or_sheets WHERE document_id = $1", [id]);
    await updateDocumentStatus(id, "pending", { error_reason: null, page_count: null, sheet_count: null, processed_at: null });

    const job = await addDocumentProcessingJob({
      documentId: id,
      filePath: document.storage_path,
      mimeType: document.mime_type as any,
    });
    await saveProcessingJob(id, String(job.id ?? randomUUID()), "documentProcessing").catch(() => undefined);

    return { success: true, data: { message: "Reprocessing started", documentId: id, job_id: job.id ?? null } };
  });

  // POST /api/documents/:id/corrections
  fastify.post("/:id/corrections", {
    schema: {
      params: documentParamsSchema,
      body: {
        type: "object",
        properties: {
          field_path: { type: "string", minLength: 1 },
          old_value: { type: ["string", "number", "null"] },
          new_value: { type: ["string", "number"] },
        },
        required: ["field_path", "new_value"],
      },
    },
  }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = request.body as { field_path: string; old_value?: string | number | null; new_value: string | number };
    const document = await getDocument(id);
    if (!document) return reply.status(404).send({ success: false, error: { code: "NOT_FOUND", message: "Document not found" } });

    const invoice = await getExtractedInvoice(id);
    if (!invoice) {
      return reply.status(409).send({ success: false, error: { code: "NO_INVOICE", message: "No extracted invoice to correct yet" } });
    }

    // Coerce new_value based on field type
    const numericFields = new Set(["subtotal", "tax", "total"]);
    const dateFields = new Set(["invoice_date", "due_date"]);
    let coercedNewValue: string | number | Date = body.new_value;
    if (numericFields.has(body.field_path)) {
      const num = Number(body.new_value);
      if (!Number.isFinite(num)) {
        return reply.status(400).send({ success: false, error: { code: "INVALID_VALUE", message: `Field '${body.field_path}' must be a valid number` } });
      }
      coercedNewValue = num;
    } else if (dateFields.has(body.field_path)) {
      const date = new Date(body.new_value as string);
      if (Number.isNaN(date.getTime())) {
        return reply.status(400).send({ success: false, error: { code: "INVALID_VALUE", message: `Field '${body.field_path}' must be a valid date (YYYY-MM-DD)` } });
      }
      coercedNewValue = date.toISOString();
    }

    const correction = await saveDocumentCorrection(id, body.field_path, body.old_value ?? null, coercedNewValue, invoice.id);

    // Apply correction to invoice in-memory-ish via DB update for simple top-level numeric/string fields.
    const allowed = new Set([
      "invoice_number","invoice_date","due_date","supplier_name","supplier_address","supplier_tax_id",
      "customer_name","customer_address","customer_tax_id","subtotal","tax","total","currency"
    ]);
    if (allowed.has(body.field_path)) {
      const colMap: Record<string, string> = {
        supplier_name: "vendor_name",
        supplier_address: "vendor_address",
        supplier_tax_id: "vendor_tax_id",
        tax: "tax_amount",
        total: "total_amount",
      };
      const col = colMap[body.field_path] || body.field_path;
      await query(`UPDATE extracted_invoices SET ${col} = $2, updated_at = NOW() WHERE document_id = $1`, [id, coercedNewValue]);
    }

    // Re-run validation after correction
    const updatedInvoice = await getExtractedInvoice(id);
    if (updatedInvoice) {
      await query("DELETE FROM validation_issues WHERE document_id = $1", [id]);
      const issues = validateExtractedInvoice(updatedInvoice as any, []);
      const cross = validateCrossDocument(updatedInvoice as any, (await query<any>("SELECT * FROM extracted_invoices WHERE document_id <> $1", [id])).rows as any);
      const allIssues = [...issues, ...cross].map((i: any) => ({
        rule_code: i.rule_code,
        severity: i.severity,
        message: i.message,
        field_name: i.field_name ?? null,
      }));
      if (allIssues.length > 0) await saveValidationIssues(id, allIssues as any, updatedInvoice.id);
      const hasErrors = allIssues.some((i: any) => i.severity === "error");
      await updateDocumentStatus(id, hasErrors ? "needs_review" : "completed", { error_reason: hasErrors ? "Validation errors found" : null, processed_at: new Date() });
    }

    return { success: true, data: { correction, invoice: updatedInvoice } };
  });

  // GET /api/documents
  fastify.get("/", {
    schema: {
      querystring: {
        type: "object",
        properties: {
          page: { type: "integer", minimum: 1, default: 1 },
          page_size: { type: "integer", minimum: 1, maximum: 100, default: 20 },
          status: { type: "string" },
          mime_type: { type: "string" },
          date_from: { type: "string" },
          date_to: { type: "string" },
        },
      },
    },
  }, async (request) => {
    const q = request.query as any;
    const page = Number(q.page || 1);
    const pageSize = Number(q.page_size || 20);
    const filters = {
      status: q.status,
      mime_type: q.mime_type,
      date_from: q.date_from ? new Date(q.date_from) : undefined,
      date_to: q.date_to ? new Date(q.date_to) : undefined,
    };
    const result = await getDocuments(filters as any, page, pageSize);
    return {
      success: true,
      data: {
        items: result.data,
        total: result.total,
        page: result.page,
        page_size: result.page_size,
        total_pages: result.total_pages,
      },
    };
  });
}
