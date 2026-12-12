/**
 * PDF Processor - Extract text from PDF files using pdfjs-dist
 */
import * as fs from "fs/promises";
import * as path from "path";
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";
import { fileURLToPath } from "url";

// Configure pdfjs-dist worker
function getWorkerPath(): string {
  try {
    const pdfjsDistPath = require.resolve("pdfjs-dist");
    const pdfjsDistDir = path.dirname(pdfjsDistPath);
    const workerPath = path.join(pdfjsDistDir, "..", "legacy", "build", "pdf.worker.mjs");
    return `file://${workerPath}`;
  } catch {
    const workerUrl = new URL(
      "pdfjs-dist/legacy/build/pdf.worker.mjs",
      import.meta.url
    );
    return workerUrl.href;
  }
}

pdfjsLib.GlobalWorkerOptions.workerSrc = getWorkerPath();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface PDFPage {
  pageNumber: number;
  text: string;
}

export interface PDFProcessResult {
  pages: PDFPage[];
  totalPages: number;
  hasText: boolean;
}

/**
 * Process a PDF file and extract text from each page
 * @param filePath - Path to the PDF file
 * @returns PDFProcessResult with extracted text per page
 */
export async function processPDF(filePath: string): Promise<PDFProcessResult> {
  // Validate file exists
  try {
    await fs.access(filePath);
  } catch {
    throw new Error(`File not found: ${filePath}`);
  }

  // Validate it's a PDF
  const ext = path.extname(filePath).toLowerCase();
  if (ext !== ".pdf") {
    throw new Error("Not a valid PDF file");
  }

  // Load PDF document
  const data = new Uint8Array(await fs.readFile(filePath));
  const pdfDoc = await pdfjsLib.getDocument({ data }).promise;

  const pages: PDFPage[] = [];
  let hasText = false;

  // Extract text from each page
  for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
    const page = await pdfDoc.getPage(pageNum);
    const textContent = await page.getTextContent();
    
    // Combine text items into a single string
    const pageText = textContent.items
      .map((item: any) => item.str)
      .join(" ")
      .trim();

    pages.push({
      pageNumber: pageNum,
      text: pageText,
    });

    if (pageText.length > 0) {
      hasText = true;
    }
  }

  return {
    pages,
    totalPages: pdfDoc.numPages,
    hasText,
  };
}

/**
 * Check if a PDF file has extractable text
 * @param filePath - Path to the PDF file
 * @returns true if PDF has extractable text, false otherwise
 */
export async function isPDFTextExtractable(filePath: string): Promise<boolean> {
  try {
    const result = await processPDF(filePath);
    return result.hasText;
  } catch {
    return false;
  }
}