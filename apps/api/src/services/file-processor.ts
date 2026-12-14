/**
 * File Processor - Main orchestrator for document processing
 * Routes files to appropriate processors based on MIME type
 */
import * as fs from "fs/promises";
import * as path from "path";
import { processPDF, PDFProcessResult, PDFPage } from "./pdf-processor.js";
import { processImage, OCRResult } from "./image-processor.js";
import { processSpreadsheet, spreadsheetToText, SpreadsheetResult, SpreadsheetSheet } from "./spreadsheet-processor.js";
import { preprocessPDFForOCR } from "./ocr-preprocessor.js";
import { SUPPORTED_MIME_TYPES, FILE_TYPE_CATEGORIES, SupportedMimeType } from "@document-intelligence/shared";

// Minimum text length to consider a page as having extractable text (avoid OCR on pages with meaningful text)
const MIN_TEXT_LENGTH_FOR_DIGITAL = 50;

export interface FilePage {
  pageNumber: number;
  text: string;
}

export interface FileSheet {
  name: string;
  rows: Record<string, unknown>[];
}

export interface FileProcessResult {
  pages: FilePage[];
  pageCount: number;
  sheetCount: number;
  fullText: string;
  mimeType: SupportedMimeType;
  sheets?: FileSheet[];
}

/**
 * Validate a file before processing
 * @param filePath - Path to the file
 * @param mimeType - MIME type of the file
 * @throws Error if file doesn't exist, is empty, or has unsupported type
 */
export async function validateFile(filePath: string, mimeType: string): Promise<void> {
  // Check if file exists
  try {
    const stats = await fs.stat(filePath);
    if (stats.size === 0) {
      throw new Error("File is empty");
    }
  } catch (error) {
    if (error instanceof Error && error.message === "File is empty") {
      throw error;
    }
    throw new Error(`File not found: ${filePath}`);
  }

  // Check if MIME type is supported
  if (!SUPPORTED_MIME_TYPES.includes(mimeType as SupportedMimeType)) {
    throw new Error(`Unsupported file type: ${mimeType}`);
  }
}

/**
 * Determine file category from MIME type
 */
function getFileCategory(mimeType: string): "pdf" | "image" | "spreadsheet" | null {
  const categories = FILE_TYPE_CATEGORIES as Record<string, readonly SupportedMimeType[]>;
  for (const [category, types] of Object.entries(categories)) {
    if (types.includes(mimeType as SupportedMimeType)) {
      return category as "pdf" | "image" | "spreadsheet";
    }
  }
  return null;
}

/**
 * Process a file using the appropriate processor based on MIME type
 * @param filePath - Path to the file
 * @param mimeType - MIME type of the file
 * @returns FileProcessResult with extracted content
 */
export async function processFile(filePath: string, mimeType: string): Promise<FileProcessResult> {
  // Validate file first
  await validateFile(filePath, mimeType);

  const category = getFileCategory(mimeType);
  
  if (!category) {
    throw new Error(`Unsupported file type: ${mimeType}`);
  }

  switch (category) {
    case "pdf": {
      const pdfResult: PDFProcessResult = await processPDF(filePath);

      // Page-level mixed processing: use digital text where available, OCR only pages with little/no text
      const pagesToOcr: number[] = [];
      const pages: FilePage[] = pdfResult.pages.map((page: PDFPage) => {
        const hasMeaningfulText = page.text.trim().length >= MIN_TEXT_LENGTH_FOR_DIGITAL;
        if (!hasMeaningfulText) {
          pagesToOcr.push(page.pageNumber);
        }
        return {
          pageNumber: page.pageNumber,
          text: page.text,
        };
      });

      // If there are pages needing OCR, render only those pages
      if (pagesToOcr.length > 0) {
        const renderedPagePaths = await preprocessPDFForOCR(filePath, {
          dpi: 300,
          grayscale: true,
          contrast: 1.2,
          denoise: false,
          // Only render pages that need OCR
          pageNumbers: pagesToOcr,
        });

        // Replace text for OCR'd pages
        for (let i = 0; i < renderedPagePaths.length; i++) {
          const pageNum = pagesToOcr[i];
          const ocr = await processImage(renderedPagePaths[i]!, { grayscale: false, contrast: 1.0, denoise: false });
          const pageIndex = pages.findIndex(p => p.pageNumber === pageNum);
          if (pageIndex >= 0) {
            pages[pageIndex].text = ocr.text || "";
          }
        }

        // Clean up temporary rendered page files
        for (const renderedPath of renderedPagePaths) {
          try {
            await fs.unlink(renderedPath);
          } catch {
            // Ignore cleanup errors
          }
        }
        // Clean up the output directory
        try {
          const outputDir = path.dirname(renderedPagePaths[0]!);
          await fs.rmdir(outputDir);
        } catch {
          // Ignore cleanup errors
        }
      }

      const fullText = pages.map((p) => p.text).join("\n\n").trim();
      return {
        pages,
        pageCount: pdfResult.totalPages,
        sheetCount: 0,
        fullText,
        mimeType: mimeType as SupportedMimeType,
      };
    }

    case "image": {
      const ocrResult: OCRResult = await processImage(filePath);
      
      const pages: FilePage[] = [
        {
          pageNumber: 1,
          text: ocrResult.text,
        },
      ];

      return {
        pages,
        pageCount: 1,
        sheetCount: 0,
        fullText: ocrResult.text,
        mimeType: mimeType as SupportedMimeType,
      };
    }

    case "spreadsheet": {
      const spreadsheetResult: SpreadsheetResult = await processSpreadsheet(filePath);
      
      const sheets: FileSheet[] = spreadsheetResult.sheets.map((sheet: SpreadsheetSheet) => ({
        name: sheet.name,
        rows: sheet.rows,
      }));

      const fullText = spreadsheetToText(spreadsheetResult);

      return {
        pages: [],
        pageCount: 0,
        sheetCount: spreadsheetResult.totalSheets,
        fullText,
        mimeType: mimeType as SupportedMimeType,
        sheets,
      };
    }

    default:
      throw new Error(`Unsupported file category: ${category}`);
  }
}