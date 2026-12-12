/**
 * Document routes - API stubs with proper Fastify schemas
 */
import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  uuidSchema,
  paginationSchema,
  searchFiltersSchema,
  documentSchema,
  extractedInvoiceSchema,
  validationIssueSchema,
  createDocumentCorrectionSchema,
  updateDocumentStatusSchema,
  paginatedResponseSchema,
} from '@document-intelligence/shared';

// Request schemas
const uploadFileSchema = {
  type: 'object',
  properties: {
    file: { type: 'string', format: 'binary' },
  },
  required: ['file'],
};

const documentParamsSchema = {
  type: 'object',
  properties: {
    id: { type: 'string', format: 'uuid' },
  },
  required: ['id'],
};

const reprocessSchema = {
  type: 'object',
  properties: {},
};

const correctionSchema = {
  type: 'object',
  properties: {
    field_path: { type: 'string', minLength: 1 },
    old_value: { type: ['string', 'number'], nullable: true },
    new_value: { type: ['string', 'number'], nullable: true },
  },
  required: ['field_path', 'new_value'],
};

const listDocumentsQuerySchema = {
  type: 'object',
  properties: {
    page: { type: 'integer', minimum: 1, default: 1 },
    page_size: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
    status: { type: 'string', enum: ['pending', 'processing', 'completed', 'failed', 'needs_review'] },
    needs_review: { type: 'boolean' },
    date_from: { type: 'string', format: 'date-time' },
    date_to: { type: 'string', format: 'date-time' },
    min_amount: { type: 'number' },
    max_amount: { type: 'number' },
    currency: { type: 'string', minLength: 3, maxLength: 3 },
    supplier_name: { type: 'string' },
    customer_name: { type: 'string' },
    invoice_number: { type: 'string' },
  },
};

// Response schemas
const documentResponseSchema = {
  type: 'object',
  properties: {
    success: { type: 'boolean' },
    data: documentSchema,
  },
};

const documentListResponseSchema = paginatedResponseSchema(documentSchema);

const invoiceResponseSchema = {
  type: 'object',
  properties: {
    success: { type: 'boolean' },
    data: extractedInvoiceSchema,
  },
};

const validationIssuesResponseSchema = {
  type: 'object',
  properties: {
    success: { type: 'boolean' },
    data: { type: 'array', items: validationIssueSchema },
  },
};

const statusResponseSchema = {
  type: 'object',
  properties: {
    success: { type: 'boolean' },
    data: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: ['pending', 'processing', 'completed', 'failed', 'needs_review'] },
        progress: { type: 'number', minimum: 0, maximum: 100 },
        current_step: { type: 'string', nullable: true },
        error_reason: { type: 'string', nullable: true },
      },
    },
  },
};

const resultResponseSchema = {
  type: 'object',
  properties: {
    success: { type: 'boolean' },
    data: {
      type: 'object',
      properties: {
        invoice: extractedInvoiceSchema,
        pages: { type: 'array', items: { type: 'object' } },
        validation_issues: { type: 'array', items: validationIssueSchema },
      },
    },
  },
};

const errorResponseSchema = {
  type: 'object',
  properties: {
    success: { type: 'boolean', enum: [false] },
    error: {
      type: 'object',
      properties: {
        code: { type: 'string' },
        message: { type: 'string' },
        details: { type: 'object' },
      },
    },
  },
};

export async function documentRoutes(fastify: FastifyInstance): Promise<void> {
  // POST /api/documents/upload - Upload a document
  fastify.post('/upload', {
    schema: {
      description: 'Upload a document for processing',
      tags: ['Documents'],
      consumes: ['multipart/form-data'],
      response: {
        201: documentResponseSchema,
        400: errorResponseSchema,
        413: errorResponseSchema,
        500: errorResponseSchema,
      },
    },
    // 50MB limit
  }, async (request, reply) => {
    // TODO: Implement multipart file upload
    // 1. Validate mime type against SUPPORTED_MIME_TYPES
    // 2. Save file to UPLOAD_DIR with unique filename
    // 3. Create document record in database with status 'pending'
    // 4. Enqueue document processing job
    // 5. Return document record

    return reply.status(501).send({
      success: false,
      error: {
        code: 'NOT_IMPLEMENTED',
        message: 'Upload endpoint not yet implemented',
      },
    });
  });

  // GET /api/documents/:id - Get document details
  fastify.get('/:id', {
    schema: {
      description: 'Get document details by ID',
      tags: ['Documents'],
      params: documentParamsSchema,
      response: {
        200: documentResponseSchema,
        404: errorResponseSchema,
        500: errorResponseSchema,
      },
    },
  }, async (request, reply) => {
    const { id } = request.params as { id: string };

    // TODO: Implement - fetch document from database
    return reply.status(501).send({
      success: false,
      error: {
        code: 'NOT_IMPLEMENTED',
        message: 'Get document endpoint not yet implemented',
      },
    });
  });

  // GET /api/documents/:id/status - Get processing status
  fastify.get('/:id/status', {
    schema: {
      description: 'Get document processing status',
      tags: ['Documents'],
      params: documentParamsSchema,
      response: {
        200: statusResponseSchema,
        404: errorResponseSchema,
        500: errorResponseSchema,
      },
    },
  }, async (request, reply) => {
    const { id } = request.params as { id: string };

    // TODO: Implement - fetch document status from database
    return reply.status(501).send({
      success: false,
      error: {
        code: 'NOT_IMPLEMENTED',
        message: 'Get status endpoint not yet implemented',
      },
    });
  });

  // GET /api/documents/:id/result - Get extracted invoice, pages, validation issues
  fastify.get('/:id/result', {
    schema: {
      description: 'Get document extraction result',
      tags: ['Documents'],
      params: documentParamsSchema,
      response: {
        200: resultResponseSchema,
        404: errorResponseSchema,
        409: errorResponseSchema, // Not completed yet
        500: errorResponseSchema,
      },
    },
  }, async (request, reply) => {
    const { id } = request.params as { id: string };

    // TODO: Implement - fetch invoice, pages, validation issues
    return reply.status(501).send({
      success: false,
      error: {
        code: 'NOT_IMPLEMENTED',
        message: 'Get result endpoint not yet implemented',
      },
    });
  });

  // POST /api/documents/:id/reprocess - Reset status, clear results, re-enqueue
  fastify.post('/:id/reprocess', {
    schema: {
      description: 'Reprocess a document',
      tags: ['Documents'],
      params: documentParamsSchema,
      body: reprocessSchema,
      response: {
        200: documentResponseSchema,
        404: errorResponseSchema,
        409: errorResponseSchema, // Already processing
        500: errorResponseSchema,
      },
    },
  }, async (request, reply) => {
    const { id } = request.params as { id: string };

    // TODO: Implement - reset document status to pending, clear results, enqueue job
    return reply.status(501).send({
      success: false,
      error: {
        code: 'NOT_IMPLEMENTED',
        message: 'Reprocess endpoint not yet implemented',
      },
    });
  });

  // POST /api/documents/:id/corrections - Save manual correction, re-validate
  fastify.post('/:id/corrections', {
    schema: {
      description: 'Save manual correction for a document',
      tags: ['Documents'],
      params: documentParamsSchema,
      body: correctionSchema,
      response: {
        200: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            data: { $ref: 'createDocumentCorrectionSchema' },
          },
        },
        400: errorResponseSchema,
        404: errorResponseSchema,
        500: errorResponseSchema,
      },
    },
  }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = request.body as z.infer<typeof createDocumentCorrectionSchema>;

    // TODO: Implement - save correction, re-run validation
    return reply.status(501).send({
      success: false,
      error: {
        code: 'NOT_IMPLEMENTED',
        message: 'Corrections endpoint not yet implemented',
      },
    });
  });

  // GET /api/documents - List documents with filters and pagination
  fastify.get('/', {
    schema: {
      description: 'List documents with filters and pagination',
      tags: ['Documents'],
      querystring: listDocumentsQuerySchema,
      response: {
        200: documentListResponseSchema,
        500: errorResponseSchema,
      },
    },
  }, async (request, reply) => {
    const query = request.query as z.infer<typeof paginationSchema> & z.infer<typeof searchFiltersSchema>;

    // TODO: Implement - query documents with filters and pagination
    return reply.status(501).send({
      success: false,
      error: {
        code: 'NOT_IMPLEMENTED',
        message: 'List documents endpoint not yet implemented',
      },
    });
  });
}