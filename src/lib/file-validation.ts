// Validates CV uploads by checking real file contents (magic bytes), not just the extension.

export const MAX_CV_BYTES = 5 * 1024 * 1024; // 5 MB

export type CvKind = "pdf" | "docx";

export type ValidationResult =
  | { ok: true; kind: CvKind }
  | { ok: false; error: string };

const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d]; // "%PDF-"
const ZIP_MAGIC = [0x50, 0x4b, 0x03, 0x04]; // "PK\x03\x04" (DOCX is a zip archive)

function startsWith(bytes: Uint8Array, magic: number[]): boolean {
  if (bytes.length < magic.length) return false;
  return magic.every((b, i) => bytes[i] === b);
}

/** Look for the "word/" folder name that every DOCX zip contains. */
function looksLikeDocxZip(bytes: Uint8Array): boolean {
  const needle = new TextEncoder().encode("word/");
  const limit = Math.min(bytes.length, 200_000);
  outer: for (let i = 0; i <= limit - needle.length; i++) {
    for (let j = 0; j < needle.length; j++) {
      if (bytes[i + j] !== needle[j]) continue outer;
    }
    return true;
  }
  return false;
}

export function validateCvFile(
  fileName: string,
  size: number,
  bytes: Uint8Array,
): ValidationResult {
  const lower = fileName.toLowerCase();
  if (size === 0) return { ok: false, error: "The file is empty." };
  if (size > MAX_CV_BYTES) {
    return { ok: false, error: "The file is larger than 5 MB." };
  }
  if (lower.endsWith(".pdf")) {
    return startsWith(bytes, PDF_MAGIC)
      ? { ok: true, kind: "pdf" }
      : { ok: false, error: "This file has a .pdf name but is not a valid PDF." };
  }
  if (lower.endsWith(".docx")) {
    return startsWith(bytes, ZIP_MAGIC) && looksLikeDocxZip(bytes)
      ? { ok: true, kind: "docx" }
      : { ok: false, error: "This file has a .docx name but is not a valid Word document." };
  }
  if (lower.endsWith(".doc")) {
    return {
      ok: false,
      error: "Old .doc files are not supported. Save it as .docx or PDF in Word, then upload again.",
    };
  }
  return { ok: false, error: "Upload a PDF or DOCX file." };
}
