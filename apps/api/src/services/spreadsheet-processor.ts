/**
 * Spreadsheet Processor - Parse CSV, XLSX, XLS files with SheetJS and csv-parse
 */
import * as fs from "fs/promises";
import * as path from "path";
import * as XLSX from "xlsx";
import { parse } from "csv-parse/sync";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface SpreadsheetRow {
  [key: string]: unknown;
}

export interface SpreadsheetSheet {
  name: string;
  rows: SpreadsheetRow[];
}

export interface SpreadsheetResult {
  sheets: SpreadsheetSheet[];
  totalSheets: number;
  totalRows: number;
}

/**
 * Process a spreadsheet file (CSV, XLSX, XLS) and extract data
 * @param filePath - Path to the spreadsheet file
 * @returns SpreadsheetResult with parsed sheets and row data
 */
export async function processSpreadsheet(filePath: string): Promise<SpreadsheetResult> {
  // Validate file exists
  try {
    await fs.access(filePath);
  } catch {
    throw new Error(`File not found: ${filePath}`);
  }

  const ext = path.extname(filePath).toLowerCase();

  if (ext === ".csv") {
    return processCSV(filePath);
  } else if (ext === ".xlsx" || ext === ".xls") {
    return processExcel(filePath);
  } else {
    throw new Error(`Unsupported spreadsheet format: ${ext}`);
  }
}

/**
 * Process a CSV file
 */
async function processCSV(filePath: string): Promise<SpreadsheetResult> {
  const content = await fs.readFile(filePath, "utf-8");
  
  // Parse CSV with headers
  const records = parse(content, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
  });

  const rows: SpreadsheetRow[] = records.map((record: any) => {
    const row: SpreadsheetRow = {};
    for (const [key, value] of Object.entries(record)) {
      row[key] = value;
    }
    return row;
  });

  return {
    sheets: [
      {
        name: "Sheet1",
        rows,
      },
    ],
    totalSheets: 1,
    totalRows: rows.length,
  };
}

/**
 * Process an Excel file (XLSX/XLS)
 */
async function processExcel(filePath: string): Promise<SpreadsheetResult> {
  const buffer = await fs.readFile(filePath);
  const workbook = XLSX.read(buffer, { type: "buffer" });

  const sheets: SpreadsheetSheet[] = [];
  let totalRows = 0;

  for (const sheetName of workbook.SheetNames) {
    const worksheet = workbook.Sheets[sheetName];
    const jsonData = XLSX.utils.sheet_to_json(worksheet, { 
      defval: "",
      blankrows: false,
    }) as SpreadsheetRow[];

    sheets.push({
      name: sheetName,
      rows: jsonData,
    });

    totalRows += jsonData.length;
  }

  return {
    sheets,
    totalSheets: sheets.length,
    totalRows,
  };
}

/**
 * Convert spreadsheet result to text representation for LLM processing
 * @param result - SpreadsheetResult from processSpreadsheet
 * @returns Text representation of the spreadsheet data
 */
export function spreadsheetToText(result: SpreadsheetResult): string {
  if (!result.sheets || result.sheets.length === 0) {
    return "";
  }

  const textParts: string[] = [];

  for (const sheet of result.sheets) {
    if (result.sheets.length > 1) {
      textParts.push(`=== Sheet: ${sheet.name} ===`);
    }

    if (sheet.rows.length === 0) {
      textParts.push("(empty sheet)");
      continue;
    }

    // Get all unique column names
    const columns = new Set<string>();
    for (const row of sheet.rows) {
      for (const key of Object.keys(row)) {
        columns.add(key);
      }
    }
    const columnArray = Array.from(columns);

    // Add header row
    textParts.push(columnArray.join("\t"));

    // Add data rows
    for (const row of sheet.rows) {
      const rowValues = columnArray.map(col => {
        const value = row[col];
        return value !== undefined && value !== null ? String(value) : "";
      });
      textParts.push(rowValues.join("\t"));
    }

    if (result.sheets.length > 1) {
      textParts.push(""); // Empty line between sheets
    }
  }

  return textParts.join("\n");
}