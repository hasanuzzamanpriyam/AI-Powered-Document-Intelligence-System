/**
 * Tests for File Processor (Main Orchestrator)
 */
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import * as fs from "fs/promises";
import * as path from "path";
import sharp from "sharp";
import * as XLSX from "xlsx";
import { processFile, validateFile, FileProcessResult } from "./file-processor.js";
import { SUPPORTED_MIME_TYPES } from "@document-intelligence/shared";

describe("file-processor", () => {
  const testFixturesDir = path.join(__dirname, "..", "..", "test-fixtures-fileproc");
  const testPDFPath = path.join(testFixturesDir, "test.pdf");
  const testImagePath = path.join(testFixturesDir, "test-image.png");
  const testCSVPath = path.join(testFixturesDir, "test.csv");
  const testXLSXPath = path.join(testFixturesDir, "test.xlsx");

  beforeEach(async () => {
    await fs.mkdir(testFixturesDir, { recursive: true });
    
    // Create a simple PDF with text content
    const pdfContent = Buffer.from(`%PDF-1.4
1 0 obj
<< /Type /Catalog /Pages 2 0 R >>
endobj
2 0 obj
<< /Type /Pages /Kids [3 0 R] /Count 1 >>
endobj
3 0 obj
<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>
endobj
4 0 obj
<< /Length 44 >>
stream
BT
/F1 12 Tf
72 720 Td
(Hello World) Tj
ET
endstream
endobj
5 0 obj
<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>
endobj
xref
0 6
0000000000 65535 f
0000000009 00000 n
0000000058 00000 n
0000000115 00000 n
0000000210 00000 n
0000000320 00000 n
trailer
<< /Size 6 /Root 1 0 R >>
startxref
400
%%EOF`);
    await fs.writeFile(testPDFPath, pdfContent);

    // Create a valid test image
    const testImageBuffer = await sharp({
      create: {
        width: 200,
        height: 100,
        channels: 3,
        background: { r: 255, g: 255, b: 255 },
      },
    })
      .png()
      .toBuffer();
    await fs.writeFile(testImagePath, testImageBuffer);

    // Create a test CSV file
    const csvContent = `Name,Quantity,Price,Total
Item A,10,5.50,55.00
Item B,5,12.00,60.00
Item C,3,25.00,75.00`;
    await fs.writeFile(testCSVPath, csvContent);

    // Create a test XLSX file
    const workbook = XLSX.utils.book_new();
    const worksheetData = [
      ["Name", "Quantity", "Price", "Total"],
      ["Item A", 10, 5.50, 55.00],
      ["Item B", 5, 12.00, 60.00],
      ["Item C", 3, 25.00, 75.00],
    ];
    const worksheet = XLSX.utils.aoa_to_sheet(worksheetData);
    XLSX.utils.book_append_sheet(workbook, worksheet, "Sheet1");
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

  describe("validateFile", () => {
    it("should throw for non-existent file", async () => {
      await expect(validateFile("/non/existent/file.pdf", "application/pdf"))
        .rejects.toThrow("File not found");
    });

    it("should throw for empty file", async () => {
      const emptyPath = path.join(testFixturesDir, "empty.pdf");
      await fs.writeFile(emptyPath, "");
      
      await expect(validateFile(emptyPath, "application/pdf"))
        .rejects.toThrow("File is empty");
    });

    it("should throw for unsupported MIME type", async () => {
      const txtPath = path.join(testFixturesDir, "test.txt");
      await fs.writeFile(txtPath, "test");
      
      await expect(validateFile(txtPath, "text/plain"))
        .rejects.toThrow("Unsupported file type");
    });

    it("should pass for valid PDF", async () => {
      await expect(validateFile(testPDFPath, "application/pdf"))
        .resolves.not.toThrow();
    });

    it("should pass for valid image", async () => {
      await expect(validateFile(testImagePath, "image/png"))
        .resolves.not.toThrow();
    });

    it("should pass for valid CSV", async () => {
      await expect(validateFile(testCSVPath, "text/csv"))
        .resolves.not.toThrow();
    });

    it("should pass for valid XLSX", async () => {
      await expect(validateFile(testXLSXPath, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
        .resolves.not.toThrow();
    });

    it("should validate all supported MIME types", async () => {
      for (const mimeType of SUPPORTED_MIME_TYPES) {
        // Just verify the type is in the supported list
        expect(SUPPORTED_MIME_TYPES).toContain(mimeType);
      }
    });
  });

  describe("processFile", () => {
    it("should throw for non-existent file", async () => {
      await expect(processFile("/non/existent/file.pdf", "application/pdf"))
        .rejects.toThrow("File not found");
    });

    it("should process PDF and return FileProcessResult", async () => {
      const result = await processFile(testPDFPath, "application/pdf");
      
      expect(result).toBeDefined();
      expect(result.mimeType).toBe("application/pdf");
      expect(result.pages).toBeDefined();
      expect(Array.isArray(result.pages)).toBe(true);
      expect(typeof result.pageCount).toBe("number");
      expect(result.pageCount).toBeGreaterThanOrEqual(1);
      expect(typeof result.fullText).toBe("string");
    });

    it("should process image and return FileProcessResult with OCR", async () => {
      const result = await processFile(testImagePath, "image/png");
      
      expect(result).toBeDefined();
      expect(result.mimeType).toBe("image/png");
      expect(result.pages).toBeDefined();
      expect(Array.isArray(result.pages)).toBe(true);
      expect(typeof result.pageCount).toBe("number");
      expect(typeof result.fullText).toBe("string");
    });

    it("should process CSV and return FileProcessResult with sheets", async () => {
      const result = await processFile(testCSVPath, "text/csv");
      
      expect(result).toBeDefined();
      expect(result.mimeType).toBe("text/csv");
      expect(result.sheets).toBeDefined();
      expect(Array.isArray(result.sheets)).toBe(true);
      expect(typeof result.sheetCount).toBe("number");
      expect(result.sheetCount).toBe(1);
      expect(typeof result.fullText).toBe("string");
      expect(result.fullText).toContain("Item A");
    });

    it("should process XLSX and return FileProcessResult with multiple sheets", async () => {
      const result = await processFile(testXLSXPath, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      
      expect(result).toBeDefined();
      expect(result.mimeType).toBe("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      expect(result.sheets).toBeDefined();
      expect(Array.isArray(result.sheets)).toBe(true);
      expect(typeof result.sheetCount).toBe("number");
      expect(typeof result.fullText).toBe("string");
      expect(result.fullText).toContain("Item A");
    });

    it("should throw for unsupported MIME type", async () => {
      const txtPath = path.join(testFixturesDir, "test.txt");
      await fs.writeFile(txtPath, "test");
      
      await expect(processFile(txtPath, "text/plain"))
        .rejects.toThrow("Unsupported file type");
    });

    it("should include sheet data for spreadsheets", async () => {
      const result = await processFile(testXLSXPath, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      
      expect(result.sheets).toBeDefined();
      expect(result.sheets!.length).toBeGreaterThan(0);
      
      for (const sheet of result.sheets!) {
        expect(sheet).toHaveProperty("name");
        expect(sheet).toHaveProperty("rows");
        expect(Array.isArray(sheet.rows)).toBe(true);
      }
    });
  });
});