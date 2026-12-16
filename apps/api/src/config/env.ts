/**
 * Environment configuration with Zod validation
 * Loads from root .env (single source of truth for entire monorepo)
 */
import dotenv from 'dotenv';
import { z } from 'zod';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
// src/config → src → apps/api → apps → root (4 levels up)
const rootDir = join(__dirname, '..', '..', '..', '..');

// Load root .env explicitly (works regardless of cwd)
dotenv.config({ path: join(rootDir, '.env') });

const envSchema = z.object({
  // Application
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  API_URL: z.string().url().default('http://localhost:3000'),
  WEB_URL: z.string().url().default('http://localhost:5173'),

  // Database
  DATABASE_URL: z.string().min(1),

  // Redis
  REDIS_URL: z.string().url().default('redis://localhost:6379'),

  // Gemini AI
  GEMINI_API_KEY: z.string().min(1),
  GEMINI_MODEL: z.string().default('gemini-1.5-pro'),
  GEMINI_EMBEDDING_MODEL: z.string().default('text-embedding-004'),

  // Better Auth
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.string().url(),

  // File Upload
  UPLOAD_DIR: z.string().default('./uploads'),
  MAX_FILE_SIZE: z.coerce.number().int().positive().default(50 * 1024 * 1024), // 50 MB

  // Queue
  QUEUE_CONCURRENCY: z.coerce.number().int().positive().default(5),
  JOB_TIMEOUT: z.coerce.number().int().positive().default(5 * 60 * 1000), // 5 minutes

  // OCR
  TESSERACT_LANG: z.string().default('eng'),
  OCR_DPI: z.coerce.number().int().positive().default(300),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Invalid environment variables:');
  console.error(parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;

export type Env = z.infer<typeof envSchema>;