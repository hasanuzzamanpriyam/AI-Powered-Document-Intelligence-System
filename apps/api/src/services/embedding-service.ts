/**
 * Embedding Service - Generate vector embeddings using Google Gemini embedding-001
 */
import { GoogleGenerativeAI } from "@google/generative-ai";
import { env } from "../config/env.js";
import { EMBEDDING_DIMENSION } from "@document-intelligence/shared";

// Initialize Gemini client for embeddings
const genAI = new GoogleGenerativeAI(env.GEMINI_API_KEY);
const embeddingModel = genAI.getGenerativeModel({ model: env.GEMINI_EMBEDDING_MODEL || "text-embedding-004" });

/**
 * Generate a single embedding for text
 * Returns 768-dimensional vector
 */
export async function generateEmbedding(text: string): Promise<number[]> {
  try {
    // Truncate text if too long (embedding models have token limits)
    const truncatedText = text.substring(0, 8000);
    
    const result = await embeddingModel.embedContent(truncatedText);
    const embedding = result.embedding.values || [];

    // Normalize dimensions to DB schema size (pad/truncate for model compatibility)
    if (embedding.length === EMBEDDING_DIMENSION) return embedding;
    if (embedding.length > EMBEDDING_DIMENSION) return embedding.slice(0, EMBEDDING_DIMENSION);
    if (embedding.length === 0) throw new Error("Embedding model returned empty vector");
    return [...embedding, ...Array(EMBEDDING_DIMENSION - embedding.length).fill(0)];
  } catch (error) {
    console.error("Embedding generation error:", error);
    throw error;
  }
}

/**
 * Generate embeddings for multiple texts (batch processing)
 * Processes sequentially to respect rate limits
 */
export async function generateEmbeddings(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) {
    return [];
  }

  const embeddings: number[][] = [];

  for (const text of texts) {
    const embedding = await generateEmbedding(text);
    embeddings.push(embedding);
  }

  return embeddings;
}