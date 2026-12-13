import type { FastifyInstance } from "fastify";
import { query } from "../db/client.js";
import { generateEmbedding } from "../services/embedding-service.js";

function toNumber(v: unknown, fallback: number) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

export async function searchRoutes(fastify: FastifyInstance): Promise<void> {
  fastify.get("/search", {
    schema: {
      description: "Search documents with keyword and/or semantic search",
      tags: ["Search"],
      querystring: {
        type: "object",
        properties: {
          q: { type: "string" },
          semantic: { type: "boolean", default: true },
          keyword: { type: "string" },
          page: { type: "integer", minimum: 1, default: 1 },
          page_size: { type: "integer", minimum: 1, maximum: 100, default: 20 },
          supplier_name: { type: "string" },
          customer_name: { type: "string" },
          date_from: { type: "string" },
          date_to: { type: "string" },
          status: { type: "string" },
          needs_review: { type: "boolean" },
          min_amount: { type: "number" },
          max_amount: { type: "number" },
          currency: { type: "string" },
        },
      },
    },
  }, async (request, reply) => {
    const q = request.query as any;
    const page = Math.max(1, toNumber(q.page, 1));
    const pageSize = Math.min(100, Math.max(1, toNumber(q.page_size, 20)));
    const offset = (page - 1) * pageSize;
    const semantic = q.semantic !== false;
    const searchText = (q.q || q.keyword || "").trim();

    const where: string[] = [];
    const params: unknown[] = [];
    let i = 1;

    const add = (sql: string, val: unknown) => { where.push(sql.replace("$?", `$${i++}`)); params.push(val); };

    if (q.supplier_name) add("ei.vendor_name ILIKE $?", `%${q.supplier_name}%`);
    if (q.customer_name) add("ei.customer_name ILIKE $?", `%${q.customer_name}%`);
    if (q.date_from) add("ei.invoice_date >= $?", q.date_from);
    if (q.date_to) add("ei.invoice_date <= $?", q.date_to);
    if (q.status) add("d.status = $?", q.status);
    if (typeof q.needs_review === "boolean") add("ei.needs_review = $?", q.needs_review);
    if (q.min_amount !== undefined) add("ei.total_amount >= $?", q.min_amount);
    if (q.max_amount !== undefined) add("ei.total_amount <= $?", q.max_amount);
    if (q.currency) add("ei.currency = $?", q.currency);

    // Keyword search across common fields
    if (searchText) {
      where.push(`(
        ei.invoice_number ILIKE $${i} OR
        ei.vendor_name ILIKE $${i} OR
        ei.customer_name ILIKE $${i} OR
        COALESCE(ei.vendor_address,'') ILIKE $${i} OR
        COALESCE(ei.customer_address,'') ILIKE $${i} OR
        COALESCE(de.content_summary,'') ILIKE $${i}
      )`);
      params.push(`%${searchText}%`);
      i++;
    }

    let scoreSelect = "0::float AS score";
    let joinEmbedding = "LEFT JOIN document_embeddings de ON de.document_id = d.id";
    let orderBy = "ORDER BY d.created_at DESC";

    // Save filter params for count query (before adding embedding vector)
    const filterParams = [...params];
    const filterParamCount = i;

    // Semantic search (pgvector) when query text provided
    if (searchText && semantic) {
      try {
        const embedding = await generateEmbedding(searchText);
        const vecLiteral = `[${embedding.join(",")}]`;
        params.push(vecLiteral);
        const vecParam = `$${i++}`;
        scoreSelect = `CASE WHEN de.embedding IS NULL THEN 0 ELSE (1 - (de.embedding <=> ${vecParam}::vector)) END AS score`;
        // if semantic search requested, prioritize vector similarity but keep keyword filter as prefilter when present
        orderBy = "ORDER BY score DESC NULLS LAST, d.created_at DESC";
      } catch (err) {
        // Fallback to keyword-only ordering; do not fail whole search
        request.log.warn({ err }, "Semantic search embedding failed; falling back to keyword/date ordering");
      }
    }

    const whereClause = where.length ? `WHERE ${where.join(" AND ")}` : "";

    const fromClause = `
      FROM documents d
      LEFT JOIN extracted_invoices ei ON ei.document_id = d.id
      ${joinEmbedding}
    `;

    // Count query uses only filter params (no embedding vector)
    const countSql = `SELECT COUNT(*)::int AS count ${fromClause} ${whereClause}`;
    const countResult = await query<{ count: number }>(countSql, filterParams);
    const total = countResult.rows[0]?.count ?? 0;

    const dataSql = `
      SELECT
        d.id as document_id,
        d.filename, d.original_filename as original_name, d.mime_type, d.file_size, d.storage_path,
        d.status, d.error_reason, d.page_count, d.sheet_count, d.created_at, d.updated_at, d.processed_at,
        ei.id as invoice_id, ei.invoice_number, ei.invoice_date, ei.due_date,
        ei.vendor_name as supplier_name, ei.vendor_address as supplier_address, ei.vendor_tax_id as supplier_tax_id,
        ei.customer_name, ei.customer_address, ei.customer_tax_id,
        ei.subtotal, ei.tax_amount as tax, ei.total_amount as total, ei.currency,
        ei.line_items, ei.confidence_score, ei.needs_review, ei.raw_llm_json,
        de.content_summary,
        ${scoreSelect}
      ${fromClause}
      ${whereClause}
      ${orderBy}
      LIMIT $${i++} OFFSET $${i++}
    `;

    const dataResult = await query<any>(dataSql, [...params, pageSize, offset]);

    const items = dataResult.rows.map((r) => ({
      score: Number(r.score ?? 0),
      document: {
        id: r.document_id,
        filename: r.filename,
        original_name: r.original_name,
        mime_type: r.mime_type,
        file_size: Number(r.file_size),
        storage_path: r.storage_path,
        status: r.status,
        error_reason: r.error_reason ?? null,
        page_count: r.page_count ?? null,
        sheet_count: r.sheet_count ?? null,
        created_at: r.created_at,
        updated_at: r.updated_at,
        processed_at: r.processed_at ?? null,
      },
      invoice: r.invoice_id ? {
        id: r.invoice_id,
        document_id: r.document_id,
        invoice_number: r.invoice_number ?? "",
        invoice_date: r.invoice_date,
        due_date: r.due_date ?? null,
        supplier_name: r.supplier_name ?? "",
        supplier_address: r.supplier_address ?? null,
        supplier_tax_id: r.supplier_tax_id ?? null,
        customer_name: r.customer_name ?? "",
        customer_address: r.customer_address ?? null,
        customer_tax_id: r.customer_tax_id ?? null,
        subtotal: r.subtotal !== null ? Number(r.subtotal) : null,
        tax: r.tax !== null ? Number(r.tax) : null,
        total: r.total !== null ? Number(r.total) : null,
        currency: r.currency ?? null,
        line_items: r.line_items ?? [],
        raw_llm_json: r.raw_llm_json ?? null,
        needs_review: !!r.needs_review,
        confidence_score: r.confidence_score !== null ? Number(r.confidence_score) : 0,
        created_at: r.created_at,
        updated_at: r.updated_at,
      } : null,
      content_summary: r.content_summary ?? null,
    }));

    return reply.send({
      success: true,
      data: {
        items,
        total,
        page,
        page_size: pageSize,
        total_pages: Math.ceil(total / pageSize),
      },
    });
  });
}
