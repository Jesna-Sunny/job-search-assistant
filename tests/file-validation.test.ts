import { describe, expect, it } from "vitest";
import { MAX_CV_BYTES, validateCvFile } from "@/lib/file-validation";

const enc = new TextEncoder();
const pdf = enc.encode("%PDF-1.7\n...");
const docx = new Uint8Array([0x50, 0x4b, 0x03, 0x04, ...enc.encode("....word/document.xml")]);

describe("validateCvFile", () => {
  it("accepts a real PDF", () => {
    expect(validateCvFile("cv.pdf", pdf.length, pdf)).toEqual({ ok: true, kind: "pdf" });
  });
  it("accepts a real DOCX", () => {
    expect(validateCvFile("CV.DOCX", docx.length, docx)).toEqual({ ok: true, kind: "docx" });
  });
  it("rejects a file renamed to .pdf", () => {
    const fake = enc.encode("<html>not a pdf</html>");
    expect(validateCvFile("cv.pdf", fake.length, fake).ok).toBe(false);
  });
  it("rejects a zip that is not a Word document", () => {
    const zip = new Uint8Array([0x50, 0x4b, 0x03, 0x04, ...enc.encode("other/file.txt")]);
    expect(validateCvFile("cv.docx", zip.length, zip).ok).toBe(false);
  });
  it("rejects files over 5 MB", () => {
    expect(validateCvFile("cv.pdf", MAX_CV_BYTES + 1, pdf).ok).toBe(false);
  });
  it("rejects empty files, .doc and other types", () => {
    expect(validateCvFile("cv.pdf", 0, new Uint8Array()).ok).toBe(false);
    expect(validateCvFile("cv.doc", 10, pdf).ok).toBe(false);
    expect(validateCvFile("cv.exe", 10, pdf).ok).toBe(false);
  });
});
