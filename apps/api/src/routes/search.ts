/**
 * Search routes - Keyword and semantic search
 */
import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  paginationSchema,
  searchFiltersSchema,
  semanticSearchQuerySchema,
  paginatedResponseSchema,
  extractedInvoiceSchema,
  documentSchema,
} from '@document-intelligence/shared';

const searchQuerySchema = z.object({
  q: z.string().min(1).optional().describe('Semantic search query'),
  semantic: z.boolean().default(true).describe('Enable semantic search'),
  keyword: z.string().optional().describe('Keyword search query'),
  page: z.number().int().positive().default(1),
  page_size: z.number().int().positive().max(100).default(20),
  supplier_name: z.string().optional(),
  customer_name: z.string().optional(),
  date_from: z.string().datetime().optional(),
  date_to: z.string().datetime().optional(),
  status: z.enum(['pending', 'processing', 'completed', 'failed', 'needs_review']).optional(),
  needs_review: z.boolean().optional(),
  min_amount: z.number().optional(),
  max_amount: z.number().optional(),
  currency: z.string().min(3).max(3).optional(),
});

const searchResultSchema = z.object({
  invoice: extractedInvoiceSchema,
  document: documentSchema,
  score: z.number().min(0).max(1),
});

const searchResponseSchema = paginatedResponseSchema(searchResultSchema);

const errorResponseSchema = z.object({
  success: z.boolean(),
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.record(z.unknown()).optional(),
  }).optional(),
});

export async function searchRoutes(fastify: FastifyInstance): Promise<void> {
  // GET /api/documents/search - Keyword + semantic search
  fastify.get('/search', {
    schema: {
      description: 'Search documents with keyword and/or semantic search',
      tags: ['Search'],
      querystring: searchQuerySchema,
      response: {
        200: searchResponseSchema,
        400: errorResponseSchema,
        500: errorResponseSchema,
      },
    },
  }, async (request, reply) => {
    const query = request.query as {
      q?: string;
      semantic?: boolean;
      keyword?: string;
      page?: number;
      page_size?: number;
      supplier_name?: string;
      customer_name?: string;
      date_from?: string;
      date_to?: string;
      status?: string;
      needs_review?: boolean;
      min_amount?: number;
      max_amount?: number;
      currency?: string;
    };

    // TODO: Implement search
    // 1. If semantic=true and q provided, use pgvector similarity search
    // 2. If keyword provided, use full-text search on invoice fields
    // 3. Combine results with relevance scoring
    // 4. Apply filters
    // 5. Return paginated results with scores

    return reply.status(501).send({
      success: false,
      error: {
        code: 'NOT_IMPLEMENTED',
        message: 'Search endpoint not yet implemented',
      },
    });
  });
}