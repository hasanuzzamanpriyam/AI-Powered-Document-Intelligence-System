/**
 * Tests for PDF Processor
 */
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import * as fs from "fs/promises";
import * as path from "path";
import { processPDF, isPDFTextExtractable, PDFProcessResult } from "./pdf-processor.js";

describe("pdf-processor", () => {
  const testFixturesDir = path.join(__dirname, "..", "..", "test-fixtures-pdf");
  const testPDFPath = path.join(testFixturesDir, "test.pdf");
  const testImagePath = path.join(testFixturesDir, "test-image.png");

  beforeEach(async () => {
    await fs.mkdir(testFixturesDir, { recursive: true });
    
    // Create a simple PDF with text content
    // This is a minimal PDF with one page containing "Hello World" text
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

    // Create a test image (non-PDF)
    const pngHeader = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
      0x00, 0x00, 0x00, 0x64, 0x00, 0x00, 0x00, 0x64,
      0x08, 0x02, 0x00, 0x00, 0x00, 0x5c, 0x72, 0x31,
      0x00, 0x00, 0x00, 0x0c, 0x49, 0x44, 0x41, 0x54,
      0x08, 0xd7, 0x63, 0xf8, 0x0f, 0x00, 0x01, 0x01,
      0x00, 0x05, 0x00, 0x1a, 0x00, 0x00, 0x00, 0x00,
      0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
    ]);
    await fs.writeFile(testImagePath, pngHeader);
  });

  afterEach(async () => {
    try {
      await fs.rm(testFixturesDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
  });

  describe("processPDF", () => {
    it("should throw error for non-existent file", async () => {
      await expect(processPDF("/non/existent/file.pdf"))
        .rejects.toThrow("File not found");
    });

    it("should throw error for non-PDF file", async () => {
      await expect(processPDF(testImagePath))
        .rejects.toThrow("Not a valid PDF");
    });

    it("should process a valid PDF and return result", async () => {
      const result = await processPDF(testPDFPath);
      
      expect(result).toBeDefined();
      expect(result.pages).toBeDefined();
      expect(Array.isArray(result.pages)).toBe(true);
      expect(result.totalPages).toBeGreaterThanOrEqual(1);
      expect(typeof result.hasText).toBe("boolean");
    });

    it("should return pages with text content", async () => {
      const result = await processPDF(testPDFPath);
      
      expect(result.pages.length).toBeGreaterThan(0);
      // Each page should have pageNumber and text
      for (const page of result.pages) {
        expect(page).toHaveProperty("pageNumber");
        expect(page).toHaveProperty("text");
        expect(typeof page.pageNumber).toBe("number");
        expect(typeof page.text).toBe("string");
      }
    });
  });

  describe("isPDFTextExtractable", () => {
    it("should return false for non-existent file", async () => {
      const result = await isPDFTextExtractable("/non/existent/file.pdf");
      expect(result).toBe(false);
    });

    it("should return false for non-PDF file", async () => {
      const result = await isPDFTextExtractable(testImagePath);
      expect(result).toBe(false);
    });

    it("should return true for PDF with extractable text", async () => {
      const result = await isPDFTextExtractable(testPDFPath);
      expect(result).toBe(true);
    });
  });
});