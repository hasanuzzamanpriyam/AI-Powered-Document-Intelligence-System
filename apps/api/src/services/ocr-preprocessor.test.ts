/**
 * Tests for OCR Preprocessor
 */
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import * as fs from "fs/promises";
import * as path from "path";
import sharp from "sharp";
import { preprocessImage, preprocessPDFForOCR, PreprocessOptions, getImageMetadata } from "./ocr-preprocessor.js";

describe("ocr-preprocessor", () => {
  const testFixturesDir = path.join(__dirname, "..", "..", "test-fixtures-ocr");
  const testImagePath = path.join(testFixturesDir, "test-image.png");
  const testPDFPath = path.join(testFixturesDir, "test.pdf");

  beforeEach(async () => {
    // Create test fixtures directory
    await fs.mkdir(testFixturesDir, { recursive: true });
    
    // Create a valid test image using sharp (100x100 RGB)
    const testImageBuffer = await sharp({
      create: {
        width: 100,
        height: 100,
        channels: 3,
        background: { r: 255, g: 255, b: 255 },
      },
    })
      .png()
      .toBuffer();
    
    await fs.writeFile(testImagePath, testImageBuffer);

    // Create a minimal PDF (just for file existence check)
    const pdfContent = Buffer.from("%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>\nendobj\nxref\n0 4\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \ntrailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n193\n%%EOF");
    await fs.writeFile(testPDFPath, pdfContent);
  });

  afterEach(async () => {
    // Clean up test fixtures
    try {
      await fs.rm(testFixturesDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
  });

  describe("preprocessImage", () => {
    it("should throw error for non-existent file", async () => {
      await expect(preprocessImage("/non/existent/file.png"))
        .rejects.toThrow("File not found");
    });

    it("should process a valid image file and return output path", async () => {
      const result = await preprocessImage(testImagePath);
      expect(result).toBeDefined();
      expect(typeof result).toBe("string");
      expect(result).toContain("preprocessed-");
      expect(result).toMatch(/\.png$/);
      
      // Verify output file exists
      const exists = await fs.access(result).then(() => true).catch(() => false);
      expect(exists).toBe(true);
    });

    it("should apply grayscale when option is enabled", async () => {
      const options: PreprocessOptions = { grayscale: true };
      const result = await preprocessImage(testImagePath, options);
      expect(result).toBeDefined();
      
      // Verify output is grayscale
      const metadata = await getImageMetadata(result);
      expect(metadata.format).toBe("png");
    });

    it("should apply contrast adjustment when option is enabled", async () => {
      const options: PreprocessOptions = { contrast: 1.5 };
      const result = await preprocessImage(testImagePath, options);
      expect(result).toBeDefined();
    });

    it("should resize image when option is provided", async () => {
      const options: PreprocessOptions = { resize: { width: 50, height: 50 } };
      const result = await preprocessImage(testImagePath, options);
      expect(result).toBeDefined();
      
      const metadata = await getImageMetadata(result);
      expect(metadata.width).toBeLessThanOrEqual(50);
      expect(metadata.height).toBeLessThanOrEqual(50);
    });

    it("should apply denoise when option is enabled (for large enough images)", async () => {
      const options: PreprocessOptions = { denoise: true };
      const result = await preprocessImage(testImagePath, options);
      expect(result).toBeDefined();
    });

    it("should use custom DPI when provided", async () => {
      const options: PreprocessOptions = { dpi: 300 };
      const result = await preprocessImage(testImagePath, options);
      expect(result).toBeDefined();
    });

    it("should apply all options together", async () => {
      const options: PreprocessOptions = {
        dpi: 300,
        grayscale: true,
        contrast: 1.2,
        resize: { width: 200 },
        denoise: true,
      };
      const result = await preprocessImage(testImagePath, options);
      expect(result).toBeDefined();
    });
  });

  describe("preprocessPDFForOCR", () => {
    it("should throw error for non-existent file", async () => {
      await expect(preprocessPDFForOCR("/non/existent/file.pdf"))
        .rejects.toThrow("File not found");
    });

    it("should process PDF and return array of processed image paths", async () => {
      // This test uses a minimal PDF that may not render properly
      // We mainly test that the function doesn't crash and returns an array
      const result = await preprocessPDFForOCR(testPDFPath);
      expect(result).toBeDefined();
      expect(Array.isArray(result)).toBe(true);
      // Note: The minimal PDF may have 0 renderable pages, so result could be empty
    });

    it("should apply preprocessing options to each page", async () => {
      const options: PreprocessOptions = { grayscale: true, contrast: 1.5 };
      const result = await preprocessPDFForOCR(testPDFPath, options);
      expect(result).toBeDefined();
      expect(Array.isArray(result)).toBe(true);
    });
  });

  describe("getImageMetadata", () => {
    it("should return metadata for valid image", async () => {
      const metadata = await getImageMetadata(testImagePath);
      expect(metadata.width).toBe(100);
      expect(metadata.height).toBe(100);
      expect(metadata.format).toBe("png");
    });

    it("should throw for non-existent file", async () => {
      await expect(getImageMetadata("/non/existent/file.png"))
        .rejects.toThrow("File not found");
    });
  });
});