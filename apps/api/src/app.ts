/**
 * Fastify application builder
 */
import fastify from 'fastify';
import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import staticFiles from '@fastify/static';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import { errorHandler } from './middleware/error-handler.js';
import { authMiddleware } from './middleware/auth.js';
import { registerRoutes } from './routes/index.js';
import { env } from './config/env.js';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export async function buildApp(): Promise<fastify.FastifyInstance> {
  const app = fastify({
    logger: {
      level: env.NODE_ENV === 'production' ? 'info' : 'debug',
      transport: env.NODE_ENV !== 'production' ? {
        target: 'pino-pretty',
        options: { colorize: true },
      } : undefined,
    },
    // Disable request body parsing for multipart
    bodyLimit: env.MAX_FILE_SIZE,
  });

  // Register error handler first
  app.setErrorHandler(errorHandler);

  // CORS
  await app.register(cors, {
    origin: [env.WEB_URL, env.API_URL],
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  });

  // Multipart for file uploads
  await app.register(multipart, {
    limits: {
      fileSize: env.MAX_FILE_SIZE,
      files: 10,
    },
  });

  // Static files for uploads - protected by auth (removed public access)
  // Files are now served via authenticated route handlers
  // If public access is needed for specific files, implement a signed URL or dedicated download endpoint

  // Swagger/OpenAPI documentation
  await app.register(swagger, {
    openapi: {
      info: {
        title: 'Document Intelligence API',
        description: 'API for AI-powered document processing and invoice extraction',
        version: '0.0.0',
      },
      servers: [
        { url: env.API_URL, description: 'Development server' },
      ],
      components: {
        securitySchemes: {
          sessionCookie: {
            type: 'apiKey',
            in: 'cookie',
            name: 'better-auth.session_token',
          },
        },
      },
      security: [{ sessionCookie: [] }],
    },
  });

  await app.register(swaggerUi, {
    routePrefix: '/docs',
    uiConfig: {
      docExpansion: 'list',
      deepLinking: true,
    },
  });

  // Register auth middleware (applies to all routes except public paths)
  app.addHook('onRequest', authMiddleware);

  // Register all routes
  await registerRoutes(app);

  // Health check at /api/health (no auth required - handled in middleware)
  // This is already registered via healthRoutes with prefix /api

  return app;
}
