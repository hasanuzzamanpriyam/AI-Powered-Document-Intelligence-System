/**
 * Tests for Workers Index
 */
import { describe, it, expect } from "vitest";
import * as fs from "fs/promises";
import * as path from "path";

describe("workers index", () => {
  const indexPath = path.join(__dirname, "index.ts");

  it("should export documentProcessorWorker", async () => {
    const content = await fs.readFile(indexPath, "utf-8");
    expect(content).toContain("export { documentProcessorWorker }");
  });

  it("should export embeddingGeneratorWorker", async () => {
    const content = await fs.readFile(indexPath, "utf-8");
    expect(content).toContain("export { embeddingGeneratorWorker }");
  });

  it("should export both workers from index", async () => {
    const content = await fs.readFile(indexPath, "utf-8");
    expect(content).toContain("export { documentProcessorWorker }");
    expect(content).toContain("export { embeddingGeneratorWorker }");
  });
});