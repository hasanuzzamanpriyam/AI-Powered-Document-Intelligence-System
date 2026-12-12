/**
 * Tests for Embedding Service (Gemini embedding-001)
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { generateEmbedding, generateEmbeddings } from "./embedding-service.js";
import { GoogleGenerativeAI } from "@google/generative-ai";

// Mock Google Generative AI
vi.mock("@google/generative-ai", () => ({
  GoogleGenerativeAI: vi.fn().mockImplementation(() => ({
    getGenerativeModel: vi.fn().mockReturnValue({
      embedContent: vi.fn(),
    }),
  })),
}));

describe("embedding-service", () => {
  let mockEmbedContent: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();
    mockEmbedContent = vi.fn();
    (GoogleGenerativeAI as unknown as ReturnType<typeof vi.fn>).mockImplementation(() => ({
      getGenerativeModel: vi.fn().mockReturnValue({
        embedContent: mockEmbedContent,
      }),
    }));
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  describe("generateEmbedding", () => {
    it("should generate 768-dimension embedding for single text", async () => {
      const mockEmbedding = new Array(768).fill(0).map((_, i) => i * 0.001);
      
      mockEmbedContent.mockResolvedValueOnce({
        embedding: {
          values: mockEmbedding,
        },
      });

      const result = await generateEmbedding("Test invoice text for embedding");

      expect(result).toHaveLength(768);
      expect(result[0]).toBe(0);
      expect(result[767]).toBeCloseTo(0.767);
      expect(mockEmbedContent).toHaveBeenCalledWith("Test invoice text for embedding");
    });

    it("should throw on API error", async () => {
      mockEmbedContent.mockRejectedValueOnce(new Error("API error"));

      await expect(generateEmbedding("Test text")).rejects.toThrow("API error");
    });

    it("should handle empty text", async () => {
      const mockEmbedding = new Array(768).fill(0.1);
      
      mockEmbedContent.mockResolvedValueOnce({
        embedding: {
          values: mockEmbedding,
        },
      });

      const result = await generateEmbedding("");

      expect(result).toHaveLength(768);
    });
  });

  describe("generateEmbeddings", () => {
    it("should generate embeddings for multiple texts in batch", async () => {
      const texts = [
        "First invoice text",
        "Second invoice text",
        "Third invoice text",
      ];

      const mockEmbeddings = texts.map(() => new Array(768).fill(0).map((_, i) => i * 0.001));
      
      mockEmbedContent
        .mockResolvedValueOnce({ embedding: { values: mockEmbeddings[0] } })
        .mockResolvedValueOnce({ embedding: { values: mockEmbeddings[1] } })
        .mockResolvedValueOnce({ embedding: { values: mockEmbeddings[2] } });

      const result = await generateEmbeddings(texts);

      expect(result).toHaveLength(3);
      expect(result[0]).toHaveLength(768);
      expect(result[1]).toHaveLength(768);
      expect(result[2]).toHaveLength(768);
      expect(mockEmbedContent).toHaveBeenCalledTimes(3);
    });

    it("should return empty array for empty input", async () => {
      const result = await generateEmbeddings([]);
      expect(result).toEqual([]);
    });

    it("should handle partial failures in batch", async () => {
      const texts = ["Text 1", "Text 2"];
      const mockEmbedding = new Array(768).fill(0.1);
      
      mockEmbedContent
        .mockResolvedValueOnce({ embedding: { values: mockEmbedding } })
        .mockRejectedValueOnce(new Error("API error"));

      await expect(generateEmbeddings(texts)).rejects.toThrow("API error");
    });
  });
});