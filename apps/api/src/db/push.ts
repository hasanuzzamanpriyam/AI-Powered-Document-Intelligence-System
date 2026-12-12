import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { getPool, query, closePool } from './client.js';
import 'dotenv/config';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

async function pushSchema(): Promise<void> {
  console.log('📦 Pushing database schema...');

  try {
    // Read the schema.sql file
    const schemaPath = join(__dirname, 'schema.sql');
    const schemaSql = readFileSync(schemaPath, 'utf-8');

    // Split by semicolon and execute each statement
    // This is a simple approach - for production, use a proper migration tool
    const statements = schemaSql
      .split(';')
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && !s.startsWith('--'));

    console.log(`Executing ${statements.length} SQL statements...`);

    for (let i = 0; i < statements.length; i++) {
      const statement = statements[i];
      if (statement.trim()) {
        try {
          await query(statement);
          if (process.env.NODE_ENV === 'development') {
            console.log(`  ✓ Statement ${i + 1}/${statements.length}`);
          }
        } catch (error) {
          // Some statements might fail if already exist (IF NOT EXISTS handles most)
          // but we log and continue
          console.warn(`  ⚠ Statement ${i + 1} warning:`, (error as Error).message);
        }
      }
    }

    console.log('✅ Schema push completed!');
  } catch (error) {
    console.error('❌ Schema push failed:', error);
    throw error;
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  pushSchema()
    .then(() => closePool())
    .then(() => process.exit(0))
    .catch((error) => {
      console.error(error);
      closePool().then(() => process.exit(1));
    });
}

export { pushSchema };