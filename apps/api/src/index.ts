/**
 * API Package Entry Point
 * Main server entry point with graceful shutdown
 */
import { pathToFileURL } from 'url';
import { buildApp } from './app.js';
import { closePool } from './db/client.js';
import { closeQueues } from './services/queue.js';
import { closeAuthPool } from './lib/auth.js';
import { env } from './config/env.js';

// Import workers to register them (side effect)
// import './workers/document-processor.js';
// import './workers/embedding-generator.js';

async function start(): Promise<void> {
  try {
    const app = await buildApp();

    // Graceful shutdown
    const shutdown = async (signal: string): Promise<void> => {
      app.log.info({ signal }, 'Shutting down...');

      try {
        // Close HTTP server
        await app.close();

        // Close queues
        await closeQueues();
        app.log.info('Queues closed');

        // Close auth pool
        await closeAuthPool();
        app.log.info('Auth pool closed');

        // Close database pool
        await closePool();
        app.log.info('Database pool closed');

        process.exit(0);
      } catch (error) {
        app.log.error({ err: error }, 'Error during shutdown');
        process.exit(1);
      }
    };

    // Handle shutdown signals
    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));

    // Start server
    await app.listen({ port: env.PORT, host: '0.0.0.0' });
    app.log.info(`Server listening on ${env.API_URL}`);
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

// Run if this is the main module
const argv1 = process.argv[1];
if (argv1 && import.meta.url === pathToFileURL(argv1).href) {
  start();
}

export { buildApp };
export { env } from './config/env.js';
export { getPool, query, getClient, transaction, closePool, healthCheck } from './db/client.js';
export { auth } from './lib/auth.js';
export { documentProcessingQueue, embeddingGenerationQueue, addDocumentProcessingJob, addEmbeddingGenerationJob, getQueueStats } from './services/queue.js';