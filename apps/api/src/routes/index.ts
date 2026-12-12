/**
 * Route registration - combines all route modules with prefixes
 */
import { FastifyInstance } from 'fastify';
import { healthRoutes } from './health.js';
import { documentRoutes } from './documents.js';
import { searchRoutes } from './search.js';

export async function registerRoutes(fastify: FastifyInstance): Promise<void> {
  // Health routes at /api
  await fastify.register(healthRoutes, { prefix: '/api' });

  // Document routes at /api/documents
  await fastify.register(documentRoutes, { prefix: '/api/documents' });

  // Search routes at /api/documents (same prefix as documents)
  await fastify.register(searchRoutes, { prefix: '/api/documents' });
}