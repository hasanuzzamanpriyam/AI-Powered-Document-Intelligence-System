import "dotenv/config";
import { documentProcessorWorker } from "./workers/document-processor.js";
import { embeddingGeneratorWorker } from "./workers/embedding-generator.js";

console.log("Workers started:", {
  documentProcessor: !!documentProcessorWorker,
  embeddingGenerator: !!embeddingGeneratorWorker,
});

const shutdown = async () => {
  console.log("Shutting down workers...");
  await Promise.allSettled([
    documentProcessorWorker?.close?.(),
    embeddingGeneratorWorker?.close?.(),
  ]);
  process.exit(0);
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
