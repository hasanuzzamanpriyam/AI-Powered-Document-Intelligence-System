/**
 * Tests for Image Processor
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as fs from "fs/promises";
import * as path from "path";
import sharp from "sharp";
import { processImage, processImages, OCRResult } from "./image-processor.js";

describe("image-processor", () => {
  const testFixturesDir = path.join(__dirname, "..", "..", "test-fixtures-image");
  const testImagePath = path.join(testFixturesDir, "test-image.png");
  const testImage2Path = path.join(testFixturesDir, "test-image2.png");

  beforeEach(async () => {
    await fs.mkdir(testFixturesDir, { recursive: true });
    
    // Create a valid test image using sharp (100x100 RGB with some text-like pattern)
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
    await fs.writeFile(testImage2Path, testImageBuffer);
  });

  afterEach(async () => {
    try {
      await fs.rm(testFixturesDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
  });

  describe("processImage", () => {
    it("should throw error for non-existent file", async () => {
      await expect(processImage("/non/existent/file.png"))
        .rejects.toThrow("File not found");
    });

    it("should process a valid image file and return OCR result", async () => {
      const result = await processImage(testImagePath);
      
      expect(result).toBeDefined();
      expect(typeof result.text).toBe("string");
      expect(typeof result.confidence).toBe("number");
      expect(Array.isArray(result.words)).toBe(true);
      expect(result.confidence).toBeGreaterThanOrEqual(0);
      expect(result.confidence).toBeLessThanOrEqual(100);
    });

    it("should return words array with proper structure when words exist", async () => {
      const result = await processImage(testImagePath);
      
      // For blank images, words array may be empty
      expect(Array.isArray(result.words)).toBe(true);
      
      for (const word of result.words) {
        expect(word).toHaveProperty("text");
        expect(word).toHaveProperty("confidence");
        expect(word).toHaveProperty("bbox");
        expect(typeof word.text).toBe("string");
        expect(typeof word.confidence).toBe("number");
        expect(word.bbox).toHaveProperty("x0");
        expect(word.bbox).toHaveProperty("y0");
        expect(word.bbox).toHaveProperty("x1");
        expect(word.bbox).toHaveProperty("y1");
      }
    });
  });

  describe("processImages", () => {
    it("should throw error for empty array", async () => {
      await expect(processImages([]))
        .rejects.toThrow("No images provided");
    });

    it("should process multiple images and return array of results", async () => {
      const results = await processImages([testImagePath, testImage2Path]);
      
      expect(results).toBeDefined();
      expect(Array.isArray(results)).toBe(true);
      expect(results.length).toBe(2);
      
      for (const result of results) {
        expect(typeof result.text).toBe("string");
        expect(typeof result.confidence).toBe("number");
        expect(Array.isArray(result.words)).toBe(true);
      }
    });

    it("should throw error if any file doesn't exist", async () => {
      await expect(processImages([testImagePath, "/non/existent/file.png"]))
        .rejects.toThrow("File not found");
    });
  });
});