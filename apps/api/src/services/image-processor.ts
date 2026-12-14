/**
 * Image Processor - OCR with Tesseract.js + sharp preprocessing
 */
import { createWorker, PSM, RecognizeResult } from "tesseract.js";
import * as fs from "fs/promises";
import * as path from "path";
import { preprocessImage, PreprocessOptions } from "./ocr-preprocessor.js";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface Word {
  text: string;
  confidence: number;
  bbox: {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
  };
}

export interface OCRResult {
  text: string;
  confidence: number;
  words: Word[];
}

/**
 * Process a single image file with OCR
 * @param filePath - Path to the input image file
 * @param preprocessOptions - Optional preprocessing options
 * @returns OCRResult with extracted text, confidence, and word details
 */
export async function processImage(
  filePath: string,
  preprocessOptions: PreprocessOptions = {}
): Promise<OCRResult> {
  // Validate input file exists
  try {
    await fs.access(filePath);
  } catch {
    throw new Error(`File not found: ${filePath}`);
  }

  // Preprocess image for better OCR results.
  // Note: denoise is disabled by default because the median filter can blur
  // document text and produce garbled/low-confidence OCR. Grayscale + modest
  // contrast already improve OCR without damaging the text.
  const processedPath = await preprocessImage(filePath, {
    grayscale: true,
    contrast: 1.2,
    denoise: false,
    ...preprocessOptions,
  });

  // Initialize Tesseract worker
  const worker = await createWorker("eng", 1, {
    logger: (m) => {
      // Optionally log progress
      if (m.status === "recognizing text") {
        // console.log(`OCR Progress: ${Math.round(m.progress * 100)}%`);
      }
    },
  });

  try {
    // Set page segmentation mode for better accuracy
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.AUTO,
    });

    // Perform OCR
    const result: RecognizeResult = await worker.recognize(processedPath);

    // Extract words with bounding boxes and confidence (handle empty results)
    const words: Word[] = ((result.data.words as any[]) || []).map((word: any) => ({
      text: word.text,
      confidence: word.confidence,
      bbox: {
        x0: word.bbox.x0,
        y0: word.bbox.y0,
        x1: word.bbox.x1,
        y1: word.bbox.y1,
      },
    }));

    return {
      text: result.data.text || "",
      confidence: result.data.confidence || 0,
      words,
    };
  } finally {
    // Clean up worker
    await worker.terminate();
  }
}

/**
 * Process multiple image files with OCR (batch processing)
 * @param filePaths - Array of paths to input image files
 * @param preprocessOptions - Optional preprocessing options applied to all images
 * @returns Array of OCRResult for each image
 */
export async function processImages(
  filePaths: string[],
  preprocessOptions: PreprocessOptions = {}
): Promise<OCRResult[]> {
  if (!filePaths || filePaths.length === 0) {
    throw new Error("No images provided");
  }

  const results: OCRResult[] = [];
  
  for (const filePath of filePaths) {
    const result = await processImage(filePath, preprocessOptions);
    results.push(result);
  }

  return results;
}