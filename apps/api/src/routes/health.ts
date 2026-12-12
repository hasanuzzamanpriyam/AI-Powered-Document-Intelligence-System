/**
 * Health check routes
 */
import { FastifyInstance } from 'fastify';
import { healthCheck } from '../db/client.js';
import { getQueueStats } from '../services/queue.js';

export async function healthRoutes(fastify: FastifyInstance): Promise<void> {
  // Basic health check - no auth required
  fastify.get('/health', {
    schema: {
      description: 'Basic health check endpoint',
      tags: ['Health'],
      response: {
        200: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            data: {
              type: 'object',
              properties: {
                status: { type: 'string', enum: ['ok'] },
                timestamp: { type: 'string', format: 'date-time' },
                uptime: { type: 'number' },
                version: { type: 'string' },
              },
            },
          },
        },
      },
    },
  }, async (_request, reply) => {
    return reply.send({
      success: true,
      data: {
        status: 'ok',
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        version: process.env.npm_package_version || '0.0.0',
      },
    });
  });

  // Detailed health check - checks database and queue connectivity
  fastify.get('/health/detailed', {
    schema: {
      description: 'Detailed health check with database and queue connectivity',
      tags: ['Health'],
      response: {
        200: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            data: {
              type: 'object',
              properties: {
                status: { type: 'string', enum: ['ok', 'degraded'] },
                timestamp: { type: 'string', format: 'date-time' },
                uptime: { type: 'number' },
                version: { type: 'string' },
                checks: {
                  type: 'object',
                  properties: {
                    database: {
                      type: 'object',
                      properties: {
                        status: { type: 'string', enum: ['ok', 'error'] },
                        latencyMs: { type: 'number' },
                      },
                    },
                    queue: {
                      type: 'object',
                      properties: {
                        status: { type: 'string', enum: ['ok', 'error'] },
                        documentProcessing: {
                          type: 'object',
                          properties: {
                            waiting: { type: 'number' },
                            active: { type: 'number' },
                            completed: { type: 'number' },
                            failed: { type: 'number' },
                          },
                        },
                        embeddingGeneration: {
                          type: 'object',
                          properties: {
                            waiting: { type: 'number' },
                            active: { type: 'number' },
                            completed: { type: 'number' },
                            failed: { type: 'number' },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        503: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            error: {
              type: 'object',
              properties: {
                code: { type: 'string' },
                message: { type: 'string' },
              },
            },
          },
        },
      },
    },
  }, async (_request, reply) => {
    const startTime = Date.now();

    // Check database
    let dbStatus: 'ok' | 'error' = 'ok';
    let dbLatency = 0;
    try {
      const dbStart = Date.now();
      const isHealthy = await healthCheck();
      dbLatency = Date.now() - dbStart;
      if (!isHealthy) dbStatus = 'error';
    } catch {
      dbStatus = 'error';
      dbLatency = Date.now() - startTime;
    }

    // Check queue
    let queueStatus: 'ok' | 'error' = 'ok';
    let queueStats: Awaited<ReturnType<typeof getQueueStats>> = {
      documentProcessing: { waiting: 0, active: 0, completed: 0, failed: 0 },
      embeddingGeneration: { waiting: 0, active: 0, completed: 0, failed: 0 },
    };
    try {
      queueStats = await getQueueStats();
    } catch {
      queueStatus = 'error';
    }

    const overallStatus = dbStatus === 'ok' && queueStatus === 'ok' ? 'ok' : 'degraded';
    const httpStatus = overallStatus === 'ok' ? 200 : 503;

    return reply.status(httpStatus).send({
      success: true,
      data: {
        status: overallStatus,
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        version: process.env.npm_package_version || '0.0.0',
        checks: {
          database: {
            status: dbStatus,
            latencyMs: dbLatency,
          },
          queue: {
            status: queueStatus,
            documentProcessing: queueStats.documentProcessing,
            embeddingGeneration: queueStats.embeddingGeneration,
          },
        },
      },
    });
  });
}