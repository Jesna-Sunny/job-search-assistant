"use client";

// Extracts text from a CV entirely in the browser. The file never leaves the device.

import type { CvKind } from "./file-validation";

async function extractPdfText(data: ArrayBuffer): Promise<string> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url,
  ).toString();

  const task = pdfjs.getDocument({ data: new Uint8Array(data) });
  const doc = await task.promise;
  const pages: string[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    // Rebuild lines using each text item's vertical position.
    let lastY: number | null = null;
    let line = "";
    const lines: string[] = [];
    for (const item of content.items) {
      if (!("str" in item)) continue;
      const y = item.transform[5];
      if (lastY !== null && Math.abs(y - lastY) > 2) {
        lines.push(line.trimEnd());
        line = "";
      }
      line += item.str;
      if (item.hasEOL) {
        lines.push(line.trimEnd());
        line = "";
        lastY = null;
        continue;
      }
      lastY = y;
    }
    if (line.trim()) lines.push(line.trimEnd());
    pages.push(lines.join("\n"));
  }
  await task.destroy();
  return pages.join("\n\n");
}

async function extractDocxText(data: ArrayBuffer): Promise<string> {
  const mammoth = (await import("mammoth/mammoth.browser")).default;
  const result = await mammoth.extractRawText({ arrayBuffer: data });
  return result.value;
}

/** Normalizes whitespace while keeping line breaks. */
export function cleanText(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/[ ]{2,}/g, " ")
    .replace(/\n[ ]+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export async function extractCvText(kind: CvKind, data: ArrayBuffer): Promise<string> {
  const raw = kind === "pdf" ? await extractPdfText(data) : await extractDocxText(data);
  return cleanText(raw);
}
