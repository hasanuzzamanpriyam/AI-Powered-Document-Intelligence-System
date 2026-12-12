/**
 * Tests for Spreadsheet Processor
 */
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import * as fs from "fs/promises";
import * as path from "path";
import { processSpreadsheet, spreadsheetToText, SpreadsheetResult } from "./spreadsheet-processor.js";

describe("spreadsheet-processor", () => {
  const testFixturesDir = path.join(__dirname, "..", "..", "test-fixtures-spreadsheet");
  const testCSVPath = path.join(testFixturesDir, "test.csv");
  const testXLSXPath = path.join(testFixturesDir, "test.xlsx");

  beforeEach(async () => {
    await fs.mkdir(testFixturesDir, { recursive: true });
    
    // Create a test CSV file
    const csvContent = `Name,Quantity,Price,Total
Item A,10,5.50,55.00
Item B,5,12.00,60.00
Item C,3,25.00,75.00`;
    await fs.writeFile(testCSVPath, csvContent);

    // Create a simple XLSX file using SheetJS
    const XLSX = await import("xlsx");
    const workbook = XLSX.utils.book_new();
    const worksheetData = [
      ["Name", "Quantity", "Price", "Total"],
      ["Item A", 10, 5.50, 55.00],
      ["Item B", 5, 12.00, 60.00],
      ["Item C", 3, 25.00, 75.00],
    ];
    const worksheet = XLSX.utils.aoa_to_sheet(worksheetData);
    XLSX.utils.book_append_sheet(workbook, worksheet, "Sheet1");
    
    // Add a second sheet
    const worksheet2Data = [
      ["Category", "Amount"],
      ["Electronics", 1000],
      ["Books", 200],
    ];
    const worksheet2 = XLSX.utils.aoa_to_sheet(worksheet2Data);
    XLSX.utils.book_append_sheet(workbook, worksheet2, "Summary");
    
    const xlsxBuffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });
    await fs.writeFile(testXLSXPath, xlsxBuffer);
  });

  afterEach(async () => {
    try {
      await fs.rm(testFixturesDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
  });

  describe("processSpreadsheet", () => {
    it("should throw error for non-existent file", async () => {
      await expect(processSpreadsheet("/non/existent/file.csv"))
        .rejects.toThrow("File not found");
    });

    it("should process a CSV file and return result", async () => {
      const result = await processSpreadsheet(testCSVPath);
      
      expect(result).toBeDefined();
      expect(result.sheets).toBeDefined();
      expect(Array.isArray(result.sheets)).toBe(true);
      expect(result.totalSheets).toBe(1);
      expect(result.totalRows).toBeGreaterThan(0);
    });

    it("should process CSV with correct sheet data", async () => {
      const result = await processSpreadsheet(testCSVPath);
      
      expect(result.sheets.length).toBe(1);
      const sheet = result.sheets[0];
      expect(sheet.name).toBe("Sheet1");
      expect(sheet.rows).toBeDefined();
      expect(Array.isArray(sheet.rows)).toBe(true);
      expect(sheet.rows.length).toBe(3); // 3 data rows (header used as column names)
      
      // Verify data content
      expect(sheet.rows[0]).toHaveProperty("Name", "Item A");
      expect(sheet.rows[0]).toHaveProperty("Quantity", "10");
      expect(sheet.rows[0]).toHaveProperty("Price", "5.50");
      expect(sheet.rows[0]).toHaveProperty("Total", "55.00");
    });

    it("should process an XLSX file with multiple sheets", async () => {
      const result = await processSpreadsheet(testXLSXPath);
      
      expect(result).toBeDefined();
      expect(result.totalSheets).toBe(2);
      expect(result.sheets.length).toBe(2);
    });

    it("should process XLSX with correct sheet names and data", async () => {
      const result = await processSpreadsheet(testXLSXPath);
      
      const sheetNames = result.sheets.map((s: { name: string }) => s.name);
      expect(sheetNames).toContain("Sheet1");
      expect(sheetNames).toContain("Summary");
      
      const sheet1 = result.sheets.find((s: { name: string }) => s.name === "Sheet1");
      expect(sheet1).toBeDefined();
      expect(sheet1!.rows.length).toBe(3); // 3 data rows (header used as column names)
      
      const sheet2 = result.sheets.find((s: { name: string }) => s.name === "Summary");
      expect(sheet2).toBeDefined();
      expect(sheet2!.rows.length).toBe(2); // 2 data rows (header used as column names)
    });

    it("should throw error for unsupported file format", async () => {
      const unsupportedPath = path.join(testFixturesDir, "test.txt");
      await fs.writeFile(unsupportedPath, "not a spreadsheet");
      
      await expect(processSpreadsheet(unsupportedPath))
        .rejects.toThrow("Unsupported spreadsheet format");
    });
  });

  describe("spreadsheetToText", () => {
    it("should convert spreadsheet result to text", async () => {
      const result = await processSpreadsheet(testCSVPath);
      const text = spreadsheetToText(result);
      
      expect(text).toBeDefined();
      expect(typeof text).toBe("string");
      expect(text.length).toBeGreaterThan(0);
      expect(text).toContain("Item A");
      expect(text).toContain("Item B");
      expect(text).toContain("Item C");
    });

    it("should handle empty spreadsheet result", () => {
      const emptyResult: SpreadsheetResult = {
        sheets: [],
        totalSheets: 0,
        totalRows: 0,
      };
      const text = spreadsheetToText(emptyResult);
      expect(text).toBe("");
    });

    it("should include sheet names in output for multi-sheet spreadsheets", async () => {
      const result = await processSpreadsheet(testXLSXPath);
      const text = spreadsheetToText(result);
      
      expect(text).toContain("Sheet1");
      expect(text).toContain("Summary");
    });
  });
});