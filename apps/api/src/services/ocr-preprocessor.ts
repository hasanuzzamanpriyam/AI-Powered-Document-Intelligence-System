/**
 * OCR Preprocessor - Image preprocessing with sharp for better OCR results
 * Uses sharp instead of canvas for Windows compatibility
 * Uses pdf2pic for PDF to image conversion
 */
import sharp from "sharp";
import * as fs from "fs/promises";
import * as path from "path";
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";
import { fileURLToPath } from "url";
import pdf2pic from "pdf2pic";

// Configure pdfjs-dist worker - find worker path dynamically
function getWorkerPath(): string {
  try {
    // Try to resolve from pdfjs-dist package
    const pdfjsDistPath = require.resolve("pdfjs-dist");
    const pdfjsDistDir = path.dirname(pdfjsDistPath);
    // In pnpm, the actual legacy build is in the package root
    const workerPath = path.join(pdfjsDistDir, "..", "legacy", "build", "pdf.worker.mjs");
    return `file://${workerPath}`;
  } catch {
    // Fallback: use import.meta.url based resolution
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
  const opts: Required<PreprocessOptions> = {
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
 * Preprocess a PDF file for OCR by rendering each page to an image
 * and then applying image preprocessing
 * Uses pdf2pic for PDF to image conversion (requires ImageMagick/GraphicsMagick)
 * Falls back to pdfjs-dist if pdf2pic fails
 * @param inputPath - Path to the input PDF file
 * @param options - Preprocessing options
 * @returns Array of paths to processed image files (one per page)
 */
export async function preprocessPDFForOCR(
  inputPath: string,
  options: PreprocessOptions = {}
): Promise<string[]> {
  // Validate input file exists
  try {
    await fs.access(inputPath);
  } catch {
    throw new Error(`File not found: ${inputPath}`);
  }

  const opts: Required<PreprocessOptions> = {
    dpi: options.dpi ?? 300,
    grayscale: options.grayscale ?? true,
    contrast: options.contrast ?? 1.0,
    resize: options.resize ?? {},
    denoise: options.denoise ?? false,
  };

  // Generate output directory for PDF pages
  const baseName = path.basename(inputPath, path.extname(inputPath));
  const outputDir = path.join(path.dirname(inputPath), `pdf-pages-${baseName}-${Date.now()}`);
  await fs.mkdir(outputDir, { recursive: true });

  // Try pdf2pic first (requires ImageMagick/GraphicsMagick)
  try {
    const converter = pdf2pic.fromPath(inputPath, {
      density: opts.dpi,
      saveFilename: `page`,
      savePath: outputDir,
      format: "png",
      width: Math.floor(8.5 * opts.dpi), // 8.5 inches at DPI
      height: Math.floor(11 * opts.dpi), // 11 inches at DPI
    });

    const results = await converter.bulk(-1); // -1 means all pages
    const processedPaths: string[] = [];

    for (const result of results) {
      // Preprocess the page image
      if (result.path) {
        const processedPath = await preprocessImage(result.path, opts);
        processedPaths.push(processedPath);
      }
    }

    return processedPaths;
  } catch (pdf2picError) {
    // Fallback: use pdfjs-dist with a simpler approach
    console.warn("pdf2pic failed, falling back to pdfjs-dist:", pdf2picError);
    
    return await preprocessPDFForOCRFallback(inputPath, outputDir, opts);
  }
}

/**
 * Fallback PDF to image conversion using pdfjs-dist
 * Creates placeholder SVG images with page text for each page
 * since actual PDF rendering to images requires native dependencies
 */
async function preprocessPDFForOCRFallback(
  inputPath: string,
  outputDir: string,
  opts: Required<PreprocessOptions>
): Promise<string[]> {
  // Load PDF document
  const data = new Uint8Array(await fs.readFile(inputPath));
  const pdfDoc = await pdfjsLib.getDocument({ data }).promise;
  
  if (pdfDoc.numPages === 0) {
    throw new Error("No pages found in PDF");
  }

  // Calculate scale factor for DPI (72 DPI is default for PDF)
  const scale = opts.dpi / 72;

  // Render each page to a placeholder image
  const processedPaths: string[] = [];
  
  for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
    const page = await pdfDoc.getPage(pageNum);
    const viewport = page.getViewport({ scale });
    
    // Get page text content for placeholder
    const textContent = await page.getTextContent();
    const pageText = textContent.items.map((item: any) => item.str).join(" ").slice(0, 200);
    
    // Create a simple text-based placeholder image using sharp
    const placeholderSvg = `
      <svg width="${viewport.width}" height="${viewport.height}" xmlns="http://www.w3.org/2000/svg">
        <rect width="100%" height="100%" fill="white"/>
        <text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" font-family="monospace" font-size="14" fill="black">
          Page ${pageNum} - ${pageText}
        </text>
      </svg>
    `;
    
    const pagePath = path.join(outputDir, `page-${pageNum}.png`);
    await sharp(Buffer.from(placeholderSvg))
      .png()
      .toFile(pagePath);
    
    // Preprocess the page image
    const processedPath = await preprocessImage(pagePath, opts);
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