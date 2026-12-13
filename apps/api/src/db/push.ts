import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { getPool, query, closePool } from './client.js';
import 'dotenv/config';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Splits a SQL script into individual statements.
//
// Handles:
//   - `--` line comments and `/* */` block comments (semicolons inside comments are not split points)
//   - Single-quoted string literals (semicolons inside strings are not split points)
//   - Dollar-quoted strings ($$...$$ and $tag$...$tag$) used by PL/pgSQL function bodies
//   - Statements preceded by `--` comment lines are NOT skipped; only comment-only chunks are dropped.
//
// This avoids the bugs of a naive `String.split(';')`:
//   1. PL/pgSQL function bodies contain internal `;` that must not split the statement.
//   2. A `--` comment line immediately before a statement must not cause the statement to be dropped.
function splitSqlStatements(sql: string): string[] {
  const statements: string[] = [];
  let current = '';
  let i = 0;

  let inDollarQuote = false;
  let dollarQuoteTag = '';
  let inSingleQuote = false;
  let inLineComment = false;
  let inBlockComment = false;

  while (i < sql.length) {
    const ch = sql[i];
    const next = sql[i + 1];

    if (inLineComment) {
      current += ch;
      if (ch === '\n') inLineComment = false;
      i++;
      continue;
    }

    if (inBlockComment) {
      current += ch;
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i += 2;
        continue;
      }
      i++;
      continue;
    }

    if (inDollarQuote) {
      current += ch;
      const potentialEnd = sql.slice(i);
      if (potentialEnd.startsWith(`$${dollarQuoteTag}$`)) {
        current += `$${dollarQuoteTag}$`;
        i += 2 + dollarQuoteTag.length;
        inDollarQuote = false;
        dollarQuoteTag = '';
        continue;
      }
      i++;
      continue;
    }

    if (inSingleQuote) {
      current += ch;
      if (ch === "'" && next !== "'") {
        inSingleQuote = false;
        i++;
        continue;
      }
      if (ch === "'" && next === "'") {
        current += next;
        i += 2;
        continue;
      }
      i++;
      continue;
    }

    // Not inside any special context — detect comment/string/dollar-quote starts.
    if (ch === '-' && next === '-') {
      inLineComment = true;
      current += ch;
      i++;
      continue;
    }

    if (ch === '/' && next === '*') {
      inBlockComment = true;
      current += ch + next;
      i += 2;
      continue;
    }

    if (ch === "'") {
      inSingleQuote = true;
      current += ch;
      i++;
      continue;
    }

    if (ch === '$') {
      const afterDollar = sql.slice(i + 1);
      const tagMatch = afterDollar.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\$/);
      if (tagMatch) {
        inDollarQuote = true;
        dollarQuoteTag = tagMatch[1];
        current += `$${dollarQuoteTag}$`;
        i += 2 + dollarQuoteTag.length;
        continue;
      }
      if (afterDollar.startsWith('$')) {
        inDollarQuote = true;
        dollarQuoteTag = '';
        current += '$$';
        i += 2;
        continue;
      }
      current += ch;
      i++;
      continue;
    }

    if (ch === ';') {
      const trimmed = current.trim();
      if (trimmed.length > 0) {
        statements.push(trimmed);
      }
      current = '';
      i++;
      continue;
    }

    current += ch;
    i++;
  }

  // Flush any remaining content (statement without trailing semicolon).
  const trimmed = current.trim();
  if (trimmed.length > 0) {
    statements.push(trimmed);
  }

  return statements;
}

async function pushSchema(): Promise<void> {
  console.log('📦 Pushing database schema...');

  try {
    // Read the schema.sql file
    const schemaPath = join(__dirname, 'schema.sql');
    const schemaSql = readFileSync(schemaPath, 'utf-8');

    // Split into statements using a SQL-aware splitter (handles comments,
    // dollar-quoted PL/pgSQL bodies, and string literals). Only comment-only
    // chunks are dropped; statements preceded by `--` comments are preserved.
    const allStatements = splitSqlStatements(schemaSql);
    const statements = allStatements.filter((s) => {
      const stripped = s.replace(/--[^\n]*\n?/g, '').replace(/\/\*[\s\S]*?\*\//g, '').trim();
      return stripped.length > 0;
    });

    console.log(`Executing ${statements.length} SQL statements...`);

    for (let i = 0; i < statements.length; i++) {
      const statement = statements[i];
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
