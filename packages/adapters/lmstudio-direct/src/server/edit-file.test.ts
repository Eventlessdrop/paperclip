import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { executeTool, normalizeCjkBoundarySpaces } from "./tools.js";

// ---------------------------------------------------------------------------
// normalizeCjkBoundarySpaces unit tests
// ---------------------------------------------------------------------------

describe("normalizeCjkBoundarySpaces", () => {
  it("removes space between CJK and Latin (CJK -> Latin)", () => {
    expect(normalizeCjkBoundarySpaces("を Reading")).toBe("をReading");
  });

  it("removes space between Latin and CJK (Latin -> CJK)", () => {
    expect(normalizeCjkBoundarySpaces("Reading し")).toBe("Readingし");
  });

  it("removes spaces in both directions", () => {
    expect(normalizeCjkBoundarySpaces("を Reading し")).toBe("をReadingし");
  });

  it("removes multiple spaces at boundary", () => {
    expect(normalizeCjkBoundarySpaces("を  Reading  し")).toBe("をReadingし");
  });

  it("preserves spaces between Latin characters", () => {
    expect(normalizeCjkBoundarySpaces("hello world")).toBe("hello world");
  });

  it("preserves spaces between CJK characters", () => {
    expect(normalizeCjkBoundarySpaces("こんにちは 世界")).toBe("こんにちは 世界");
  });

  it("handles fullwidth parentheses", () => {
    // Fullwidth parens are in the CJK range
    expect(normalizeCjkBoundarySpaces("（ test ）")).toBe("（test）");
  });

  it("handles katakana-Latin boundaries", () => {
    expect(normalizeCjkBoundarySpaces("コーヒー Shop")).toBe("コーヒーShop");
  });

  it("handles empty string", () => {
    expect(normalizeCjkBoundarySpaces("")).toBe("");
  });

  it("handles string with no boundaries", () => {
    expect(normalizeCjkBoundarySpaces("日本語テスト")).toBe("日本語テスト");
  });
});

// ---------------------------------------------------------------------------
// edit_file integration tests (via executeTool)
// ---------------------------------------------------------------------------

describe("edit_file", () => {
  let tmpDir: string;

  beforeAll(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "edit-file-test-"));
  });

  afterAll(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  async function writeTestFile(name: string, content: string): Promise<string> {
    const filePath = path.join(tmpDir, name);
    await fs.writeFile(filePath, content, "utf-8");
    return filePath;
  }

  // --- Exact match (existing behavior, no regression) ---

  it("replaces exact match", async () => {
    const file = await writeTestFile("exact.ts", 'const x = "hello";\n');
    const result = await executeTool(
      "edit_file",
      { path: file, old_string: 'const x = "hello";', new_string: 'const x = "goodbye";' },
      tmpDir,
    );
    expect(result).toContain("replaced 1 occurrence");
    expect(await fs.readFile(file, "utf-8")).toContain("goodbye");
  });

  it("rejects multiple matches", async () => {
    const file = await writeTestFile("multi.ts", "aaa\naaa\n");
    const result = await executeTool(
      "edit_file",
      { path: file, old_string: "aaa", new_string: "bbb" },
      tmpDir,
    );
    expect(result).toContain("found 2 times");
  });

  // --- CJK-Latin boundary normalization ---

  it("handles LLM inserting spaces at CJK-Latin boundary", async () => {
    const file = await writeTestFile(
      "cjk1.ts",
      '    descriptionJa: "コミュニケーションをReadingし、適切に反応する練習",\n',
    );
    const result = await executeTool(
      "edit_file",
      {
        path: file,
        old_string: '    descriptionJa: "コミュニケーションを Reading し、適切に反応する練習",',
        new_string: '    descriptionJa: "コミュニケーションを読み取り、適切に反応する練習",',
      },
      tmpDir,
    );
    expect(result).toContain("CJK-Latin boundary normalization");
    const content = await fs.readFile(file, "utf-8");
    expect(content).toContain("読み取り");
    expect(content).not.toContain("Reading");
  });

  it("handles LLM omitting spaces at CJK-Latin boundary", async () => {
    const file = await writeTestFile("cjk2.ts", '    text: "日本語を Reading する"\n');
    const result = await executeTool(
      "edit_file",
      {
        path: file,
        old_string: '    text: "日本語をReadingする"',
        new_string: '    text: "日本語を読解する"',
      },
      tmpDir,
    );
    expect(result).toContain("CJK-Latin boundary normalization");
    expect(await fs.readFile(file, "utf-8")).toContain("読解する");
  });

  it("does not false-positive on pure English spacing differences", async () => {
    const file = await writeTestFile("eng.ts", 'const x = "hello world";\n');
    const result = await executeTool(
      "edit_file",
      { path: file, old_string: 'const x = "hello  world";', new_string: 'const x = "hi";' },
      tmpDir,
    );
    expect(result).toContain("not found");
  });

  // --- Line-range mode ---

  it("replaces a single line by line number", async () => {
    const file = await writeTestFile("lines1.ts", "line1\nline2\nline3\n");
    const result = await executeTool(
      "edit_file",
      { path: file, line_start: 2, line_end: 2, new_string: "replaced" },
      tmpDir,
    );
    expect(result).toContain("replaced lines 2-2");
    expect(await fs.readFile(file, "utf-8")).toBe("line1\nreplaced\nline3\n");
  });

  it("replaces a range of lines", async () => {
    const file = await writeTestFile("lines2.ts", "a\nb\nc\nd\ne\n");
    const result = await executeTool(
      "edit_file",
      { path: file, line_start: 2, line_end: 4, new_string: "replaced" },
      tmpDir,
    );
    expect(result).toContain("replaced lines 2-4");
    expect(await fs.readFile(file, "utf-8")).toBe("a\nreplaced\ne\n");
  });

  it("rejects invalid line range (end < start)", async () => {
    const file = await writeTestFile("lines3.ts", "a\nb\nc\n");
    const result = await executeTool(
      "edit_file",
      { path: file, line_start: 3, line_end: 1, new_string: "x" },
      tmpDir,
    );
    expect(result).toContain("invalid line range");
  });

  it("rejects line_end beyond file length", async () => {
    const file = await writeTestFile("lines4.ts", "a\nb\n");
    const result = await executeTool(
      "edit_file",
      { path: file, line_start: 1, line_end: 100, new_string: "x" },
      tmpDir,
    );
    expect(result).toContain("exceeds file length");
  });

  it("requires old_string or line range", async () => {
    const file = await writeTestFile("noargs.ts", "content\n");
    const result = await executeTool(
      "edit_file",
      { path: file, new_string: "x" },
      tmpDir,
    );
    expect(result).toContain("either old_string or line_start+line_end is required");
  });
});
