// Vitest setup for API tests
import { vi } from 'vitest';

// Mock environment variables
process.env.DATABASE_URL = 'postgresql://postgres:postgres@localhost:5432/document_intelligence_test';
process.env.REDIS_URL = 'redis://localhost:6379';
process.env.GEMINI_API_KEY = 'test-key';
process.env.BETTER_AUTH_SECRET = 'test-secret-key-that-is-at-least-32-chars-long';
process.env.BETTER_AUTH_URL = 'http://localhost:3000';
process.env.WEB_URL = 'http://localhost:3001';
process.env.UPLOAD_DIR = './uploads';
process.env.MAX_FILE_SIZE = '52428800';
process.env.QUEUE_CONCURRENCY = '2';
process.env.NODE_ENV = 'test';

// Global test timeout
vi.setConfig({ testTimeout: 30000 });

// Mock console.error to reduce noise in tests
const originalError = console.error;
console.error = (...args) => {
  if (args[0]?.includes?.('LLM extraction error')) return;
  originalError(...args);
};