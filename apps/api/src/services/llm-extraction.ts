/**
 * LLM Extraction Service - Extract structured invoice data using Google Gemini 1.5 Flash
 */
import { GoogleGenerativeAI } from "@google/generative-ai";
import { env } from "../config/env.js";
import type { ExtractedInvoice, LineItem } from "@document-intelligence/shared";

// Initialize Gemini client
const genAI = new GoogleGenerativeAI(env.GEMINI_API_KEY);
const model = genAI.getGenerativeModel({ model: env.GEMINI_MODEL || "gemini-1.5-flash" });

function pick(text: string, patterns: RegExp[]): string | null {
  for (const p of patterns) {
    const m = text.match(p);
    if (m?.[1]) return m[1].trim();
  }
  return null;
}

function parseAmount(v: string | null): number | null {
  if (!v) return null;
  const n = Number(String(v).replace(/[^0-9.-]/g, ""));
  return Number.isFinite(n) ? n : null;
}

function parseDateValue(v: string | null): Date | null {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

function heuristicExtract(fullText: string): {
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
} {
  const text = fullText.replace(/\r/g, "");
  const invoice_number = pick(text, [/invoice\s*(?:number|no\.?|#)\s*[:\-]?\s*([A-Z0-9-]+)/i, /\b(INV[- ]?\d+)\b/i]);
  const invoice_date = parseDateValue(pick(text, [/invoice\s*date\s*[:\-]?\s*([0-9]{4}-[0-9]{2}-[0-9]{2}|[0-9]{1,2}[\/\-][0-9]{1,2}[\/\-][0-9]{2,4})/i, /\bdate\s*[:\-]?\s*([0-9]{4}-[0-9]{2}-[0-9]{2})/i]));
  const due_date = parseDateValue(pick(text, [/due\s*date\s*[:\-]?\s*([0-9]{4}-[0-9]{2}-[0-9]{2}|[0-9]{1,2}[\/\-][0-9]{1,2}[\/\-][0-9]{2,4})/i]));
  const supplier_name = pick(text, [/supplier(?:\s*name)?\s*[:\-]?\s*([^\n,]+)/i, /from\s*[:\-]?\s*([^\n]+)/i]);
  const customer_name = pick(text, [/customer(?:\s*name)?\s*[:\-]?\s*([^\n,]+)/i, /bill\s*to\s*[:\-]?\s*([^\n]+)/i, /to\s*[:\-]?\s*([^\n]+)/i]);
  const supplier_tax_id = pick(text, [/supplier\s*tax\s*id\s*[:\-]?\s*([A-Z0-9-]+)/i, /tax\s*id\s*[:\-]?\s*([A-Z0-9-]+)/i]);
  const customer_tax_id = pick(text, [/customer\s*tax\s*id\s*[:\-]?\s*([A-Z0-9-]+)/i]);
  const currency = pick(text, [/\bcurrency\s*[:\-]?\s*([A-Z]{3})\b/i]);
  const subtotal = parseAmount(pick(text, [/\bsubtotal\s*[:\-]?\s*([0-9,]+(?:\.[0-9]{2})?)/i]));
  const tax = parseAmount(pick(text, [/\btax\s*[:\-]?\s*([0-9,]+(?:\.[0-9]{2})?)/i]));
  const total = parseAmount(pick(text, [/\btotal\s*[:\-]?\s*([0-9,]+(?:\.[0-9]{2})?)/i]));

  const line_items: LineItem[] = [];
  const lineRegex = /([A-Za-z][A-Za-z0-9 ()/-]{2,}?)[\s|,]+(?:qty\s*[:\-]?\s*)?(\d+(?:\.\d+)?)\s*(?:x|@|,|\s)\s*(?:unit(?: price)?\s*[:\-]?\s*)?([0-9]+(?:\.[0-9]{2})?)\s*(?:=|,|\s)\s*(?:amount\s*[:\-]?\s*)?([0-9]+(?:\.[0-9]{2})?)/gi;
  for (const m of text.matchAll(lineRegex)) {
    line_items.push({ description: m[1].trim(), quantity: Number(m[2]), unit_price: Number(m[3]), amount: Number(m[4]) });
  }

  const parsed = {
    invoice_number, invoice_date: invoice_date?.toISOString() ?? null, due_date: due_date?.toISOString() ?? null,
    supplier_name, supplier_address: null, supplier_tax_id, customer_name, customer_address: null, customer_tax_id,
    subtotal, tax, total, currency, line_items,
  };
  const confidence = calculateConfidence(parsed, 0.45);
  return {
    invoice_number,
    invoice_date,
    due_date,
    supplier_name,
    supplier_address: null,
    supplier_tax_id,
    customer_name,
    customer_address: null,
    customer_tax_id,
    subtotal,
    tax,
    total,
    currency,
    line_items,
    raw_llm_json: { ...parsed, _fallback: "heuristic" },
    needs_review: true,
    confidence_score: Math.min(confidence, 0.65),
  };
}

// Few-shot examples for better extraction accuracy
const FEW_SHOT_EXAMPLES = `
Example 1:
Input:
INVOICE
Invoice Number: INV-2024-001
Date: 2024-01-15
Due Date: 2024-02-15

From: Acme Corp
123 Main St, New York, NY 10001
Tax ID: 12-3456789

To: Beta LLC
456 Oak Ave, Los Angeles, CA 90001
Tax ID: 98-7654321

Items:
1. Consulting Services - Qty: 10 - Unit: $150.00 - Total: $1,500.00
2. Software License - Qty: 5 - Unit: $200.00 - Total: $1,000.00

Subtotal: $2,500.00
Tax (8%): $200.00
Total: $2,700.00
Currency: USD

Output:
{
  "invoice_number": "INV-2024-001",
  "invoice_date": "2024-01-15",
  "due_date": "2024-02-15",
  "supplier_name": "Acme Corp",
  "supplier_address": "123 Main St, New York, NY 10001",
  "supplier_tax_id": "12-3456789",
  "customer_name": "Beta LLC",
  "customer_address": "456 Oak Ave, Los Angeles, CA 90001",
  "customer_tax_id": "98-7654321",
  "subtotal": 2500.00,
  "tax": 200.00,
  "total": 2700.00,
  "currency": "USD",
  "line_items": [
    {"description": "Consulting Services", "quantity": 10, "unit_price": 150.00, "amount": 1500.00},
    {"description": "Software License", "quantity": 5, "unit_price": 200.00, "amount": 1000.00}
  ],
  "confidence_score": 0.98
}

Example 2:
Input:
Receipt #R-555
Date: 03/22/2024

Store: QuickMart
789 Pine Rd, Chicago, IL 60601

Customer: John Doe

Product A x2 @ $25.00 = $50.00
Product B x1 @ $15.00 = $15.00

Subtotal: $65.00
Tax: $5.20
Total: $70.20

Output:
{
  "invoice_number": "R-555",
  "invoice_date": "2024-03-22",
  "due_date": null,
  "supplier_name": "QuickMart",
  "supplier_address": "789 Pine Rd, Chicago, IL 60601",
  "supplier_tax_id": null,
  "customer_name": "John Doe",
  "customer_address": null,
  "customer_tax_id": null,
  "subtotal": 65.00,
  "tax": 5.20,
  "total": 70.20,
  "currency": "USD",
  "line_items": [
    {"description": "Product A", "quantity": 2, "unit_price": 25.00, "amount": 50.00},
    {"description": "Product B", "quantity": 1, "unit_price": 15.00, "amount": 15.00}
  ],
  "confidence_score": 0.92
}
`;

/**
 * Build the extraction prompt
 */
function buildExtractionPrompt(fullText: string, pages: Array<{ pageNumber: number; text: string; sheetName?: string }>): string {
  const pageInfo = pages.map(p => 
    p.sheetName 
      ? `Sheet: ${p.sheetName}\n${p.text}`
      : `Page ${p.pageNumber}:\n${p.text}`
  ).join("\n\n---\n\n");

  return `You are an expert invoice data extraction system. Extract structured invoice data from the provided text.

CRITICAL RULES:
1. Return ONLY valid JSON - no markdown, no explanations, no extra text
2. If a field is missing, uncertain, or cannot be determined, return null for that field
3. NEVER guess or hallucinate values
4. Confidence score should reflect how certain you are (0.0 to 1.0)
5. All monetary values as numbers (not strings)
6. Dates in YYYY-MM-DD format
7. Currency as 3-letter ISO code (USD, EUR, etc.) or null if not found
8. Line item quantity, unit_price, and amount can be null if not clearly identifiable

${FEW_SHOT_EXAMPLES}

Now extract from this document:

${pageInfo}

Return JSON with these exact fields:
{
  "invoice_number": string | null,
  "invoice_date": string | null (YYYY-MM-DD),
  "due_date": string | null (YYYY-MM-DD),
  "supplier_name": string | null,
  "supplier_address": string | null,
  "supplier_tax_id": string | null,
  "customer_name": string | null,
  "customer_address": string | null,
  "customer_tax_id": string | null,
  "subtotal": number | null,
  "tax": number | null,
  "total": number | null,
  "currency": string | null (3-letter code or null),
  "line_items": [{"description": string, "quantity": number | null, "unit_price": number | null, "amount": number | null}],
  "confidence_score": number (0.0 to 1.0)
}`;
}

/**
 * Parse and validate the LLM response
 */
function parseLLMResponse(responseText: string): any {
  try {
    // Clean up response - remove markdown code fences if present
    const cleaned = responseText
      .replace(/```json\n?/g, "")
      .replace(/```\n?/g, "")
      .trim();
    
    return JSON.parse(cleaned);
  } catch (error) {
    console.error("Failed to parse LLM response:", error);
    console.error("Raw response:", responseText);
    return null;
  }
}

/**
 * Calculate confidence based on field completeness
 */
function calculateConfidence(data: any, llmConfidence: number): number {
  const requiredFields = [
    "invoice_number",
    "invoice_date",
    "supplier_name",
    "customer_name",
    "total",
    "currency",
  ];

  const presentFields = requiredFields.filter(f => data[f] !== null && data[f] !== undefined && data[f] !== "").length;
  const fieldCompleteness = presentFields / requiredFields.length;

  // Weight: 70% LLM confidence, 30% field completeness
  return Math.round((0.7 * llmConfidence + 0.3 * fieldCompleteness) * 100) / 100;
}

/**
 * Determine if review is needed based on confidence and missing fields
 */
function needsReview(data: any, confidence: number): boolean {
  if (confidence < 0.7) return true;
  
  const requiredFields = [
    "invoice_number",
    "invoice_date",
    "supplier_name",
    "customer_name",
    "total",
    "currency",
  ];

  const missingRequired = requiredFields.some(f => 
    data[f] === null || data[f] === undefined || data[f] === ""
  );

  return missingRequired;
}

/**
 * Extract structured invoice data from document text using Gemini 1.5 Flash
 * Returns null for missing/uncertain fields - NEVER guess
 */
export async function extractInvoiceData(
  fullText: string,
  pages: Array<{ pageNumber: number; text: string; sheetName?: string }>
): Promise<{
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
} | null> {
  try {
    const prompt = buildExtractionPrompt(fullText, pages);
    
    const result = await model.generateContent(prompt);
    const responseText = result.response.text();
    
    const parsed = parseLLMResponse(responseText);
    if (!parsed) {
      return heuristicExtract(fullText);
    }

    // Validate and normalize the response
    const llmConfidence = typeof parsed.confidence_score === "number" ? parsed.confidence_score : 0.5;
    const confidence = calculateConfidence(parsed, llmConfidence);

    return {
      invoice_number: parsed.invoice_number || null,
      invoice_date: parsed.invoice_date ? new Date(parsed.invoice_date) : null,
      due_date: parsed.due_date ? new Date(parsed.due_date) : null,
      supplier_name: parsed.supplier_name || null,
      supplier_address: parsed.supplier_address || null,
      supplier_tax_id: parsed.supplier_tax_id || null,
      customer_name: parsed.customer_name || null,
      customer_address: parsed.customer_address || null,
      customer_tax_id: parsed.customer_tax_id || null,
      subtotal: typeof parsed.subtotal === "number" ? parsed.subtotal : null,
      tax: typeof parsed.tax === "number" ? parsed.tax : null,
      total: typeof parsed.total === "number" ? parsed.total : null,
      currency: parsed.currency || null,
      line_items: Array.isArray(parsed.line_items) 
        ? parsed.line_items.map((item: any) => ({
            description: item.description || "",
            quantity: typeof item.quantity === "number" ? item.quantity : null,
            unit_price: typeof item.unit_price === "number" ? item.unit_price : null,
            amount: typeof item.amount === "number" ? item.amount : null,
          }))
        : [],
      raw_llm_json: parsed,
      needs_review: needsReview(parsed, confidence),
      confidence_score: confidence,
    };
  } catch (error) {
    console.error("LLM extraction error:", error);
    return heuristicExtract(fullText);
  }
}