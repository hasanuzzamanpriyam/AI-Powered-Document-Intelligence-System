/**
 * OCR Preprocessor - Image preprocessing with sharp for better OCR results
 * Uses sharp (not canvas) for preprocessing - Windows-safe.
 * Renders scanned PDF pages to PNG buffers via pdfjs-dist + @napi-rs/canvas for OCR.
 */
import sharp from "sharp";
import * as fs from "fs/promises";
import * as path from "path";
import { fileURLToPath } from "url";
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";
import { createCanvas } from "@napi-rs/canvas";

// pdfjs-dist v4 legacy build in Node: disable worker to avoid worker resolution issues in ESM/pnpm.
const PDFJS_DISABLE_WORKER = true;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface PreprocessOptions {
  /** DPI for PDF rendering (default: 300) */
  dpi?: number;
  /** Convert to grayscale (default: true) */
  grayscale?: boolean;
  /** Contrast adjustment factor (default: 1.0, no change) */
  contrast?: number;
  /** Resize dimensions */
  resize?: { width?: number; height?: number };
  /** Apply denoising (default: false) */
  denoise?: boolean;
  /** Specific page numbers to render (1-based). If not provided, all pages are rendered. */
  pageNumbers?: number[];
}

export interface PreprocessResult {
  /** Path to the processed image file */
  outputPath: string;
  /** Width of the processed image */
  width: number;
  /** Height of the processed image */
  height: number;
  /** Applied options */
  options: PreprocessOptions;
}

/**
 * Preprocess a single image file for OCR
 * @param inputPath - Path to the input image file
 * @param options - Preprocessing options
 * @returns Path to the processed image file
 */
export async function preprocessImage(
  inputPath: string,
  options: PreprocessOptions = {}
): Promise<string> {
  // Validate input file exists
  try {
    await fs.access(inputPath);
  } catch {
    throw new Error(`File not found: ${inputPath}`);
  }

  // Set default options
  const opts = {
    dpi: options.dpi ?? 300,
    grayscale: options.grayscale ?? true,
    contrast: options.contrast ?? 1.0,
    resize: options.resize ?? {},
    denoise: options.denoise ?? false,
  };

  // Generate output path
  const ext = path.extname(inputPath).toLowerCase();
  const baseName = path.basename(inputPath, ext);
  const outputDir = path.dirname(inputPath);
  const outputPath = path.join(outputDir, `preprocessed-${baseName}-${Date.now()}.png`);

  // Build sharp pipeline
  let pipeline = sharp(inputPath);

  // Apply grayscale
  if (opts.grayscale) {
    pipeline = pipeline.grayscale();
  }

  // Apply contrast adjustment
  if (opts.contrast !== 1.0) {
    pipeline = pipeline.modulate({ brightness: 1, saturation: 1, hue: 0 }).linear(opts.contrast, -(128 * (opts.contrast - 1)));
  }

  // Apply resize if specified
  if (opts.resize.width || opts.resize.height) {
    pipeline = pipeline.resize(opts.resize.width, opts.resize.height, {
      fit: "inside",
      withoutEnlargement: true,
    });
  }

  // Apply denoising - only if image is large enough
  if (opts.denoise) {
    const metadata = await sharp(inputPath).metadata();
    if ((metadata.width ?? 0) >= 3 && (metadata.height ?? 0) >= 3) {
      pipeline = pipeline.median(3); // 3x3 median filter for denoising
    }
  }

  // Ensure output is PNG for consistency
  pipeline = pipeline.png({ compressionLevel: 9 });

  // Process and save
  const info = await pipeline.toFile(outputPath);

  return outputPath;
}

/**
 * Preprocess a scanned PDF for OCR by rendering each page to a PNG buffer,
 * preprocessing with sharp, then saving as PNG for Tesseract.
 *
 * This performs REAL rasterization (no placeholder text images).
 */
export async function preprocessPDFForOCR(
  inputPath: string,
  options: PreprocessOptions = {}
): Promise<string[]> {
  try {
    await fs.access(inputPath);
  } catch {
    throw new Error(`File not found: ${inputPath}`);
  }

  const opts = {
    dpi: options.dpi ?? 300,
    grayscale: options.grayscale ?? true,
    contrast: options.contrast ?? 1.0,
    resize: options.resize ?? {},
    denoise: options.denoise ?? false,
    pageNumbers: options.pageNumbers,
  };

  const baseName = path.basename(inputPath, path.extname(inputPath));
  const outputDir = path.join(path.dirname(inputPath), `pdf-pages-${baseName}-${Date.now()}`);
  await fs.mkdir(outputDir, { recursive: true });

  const data = new Uint8Array(await fs.readFile(inputPath));
  const loadingTask = pdfjsLib.getDocument({
    data,
    disableWorker: PDFJS_DISABLE_WORKER,
  } as any);
  const pdfDoc = await loadingTask.promise;

  if (pdfDoc.numPages === 0) {
    throw new Error("No pages found in PDF");
  }

  const scale = opts.dpi / 72;
  const processedPaths: string[] = [];

  // Determine which pages to process
  const pagesToProcess = opts.pageNumbers && opts.pageNumbers.length > 0
    ? opts.pageNumbers.filter(n => n >= 1 && n <= pdfDoc.numPages)
    : Array.from({ length: pdfDoc.numPages }, (_, i) => i + 1);

  for (const pageNum of pagesToProcess) {
    const page = await pdfDoc.getPage(pageNum);
    const viewport = page.getViewport({ scale });
    const width = Math.ceil(viewport.width);
    const height = Math.ceil(viewport.height);

    // Render page to PNG buffer using pdfjs + napi-rs canvas
    const canvas = createCanvas(width, height);
    const context = canvas.getContext("2d");

    // White background to avoid transparent/black artifacts
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);

    // pdfjs expects a canvas-like object; napi-rs canvas is compatible at runtime.
    await (page as any).render({
      canvasContext: context as any,
      viewport,
    }).promise;

    const pagePngBuffer = canvas.toBuffer("image/png");

    // Preprocess rendered PNG buffer with sharp (grayscale/contrast/resize/denoise)
    let pipeline = sharp(pagePngBuffer);
    if (opts.grayscale) pipeline = pipeline.grayscale();
    if (opts.contrast !== 1.0) {
      pipeline = pipeline.linear(opts.contrast, -(128 * (opts.contrast - 1)));
    }
    if (opts.resize.width || opts.resize.height) {
      pipeline = pipeline.resize(opts.resize.width, opts.resize.height, {
        fit: "inside",
        withoutEnlargement: true,
      });
    }
    if (opts.denoise) {
      pipeline = pipeline.median(3);
    }

    const processedPath = path.join(outputDir, `page-${pageNum}-processed.png`);
    await pipeline.png({ compressionLevel: 9 }).toFile(processedPath);
    processedPaths.push(processedPath);
  }

  return processedPaths;
}

/**
 * Get image metadata without processing
 */
export async function getImageMetadata(inputPath: string): Promise<{ width: number; height: number; format: string }> {
  try {
    await fs.access(inputPath);
  } catch {
    throw new Error(`File not found: ${inputPath}`);
  }

  const metadata = await sharp(inputPath).metadata();
  return {
    width: metadata.width ?? 0,
    height: metadata.height ?? 0,
    format: metadata.format ?? "unknown",
  };
}