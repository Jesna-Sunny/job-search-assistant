// ATS-friendly PDF: one column, real selectable text, standard fonts, no tables or images.

import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type { CvDoc } from "../optimize";

// Standard PDF fonts only support Western European characters (WinAnsi), which covers
// Swedish åäö. Anything else is replaced with a close ASCII equivalent or removed.
export function toWinAnsi(text: string): string {
  return text
    .replace(/[‘’ʼ]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[‐‑‒]/g, "-")
    .replace(/[•▪●◦]/g, "-")
    .replace(/ /g, " ")
    .replace(/[^\x20-\x7E\xA0-\xFF–—…€]/g, "");
}

const A4 = { w: 595.28, h: 841.89 };
const MARGIN = 50;
const ACCENT = rgb(0.29, 0.18, 0.62);
const TEXT = rgb(0.1, 0.1, 0.12);
const MUTED = rgb(0.35, 0.35, 0.4);

class Writer {
  page: PDFPage;
  y: number;
  constructor(private doc: PDFDocument, private fonts: { regular: PDFFont; bold: PDFFont }) {
    this.page = doc.addPage([A4.w, A4.h]);
    this.y = A4.h - MARGIN;
  }
  private ensure(height: number) {
    if (this.y - height < MARGIN) {
      this.page = this.doc.addPage([A4.w, A4.h]);
      this.y = A4.h - MARGIN;
    }
  }
  private wrap(text: string, font: PDFFont, size: number, width: number): string[] {
    const lines: string[] = [];
    for (const para of text.split("\n")) {
      let line = "";
      for (const word of para.split(/\s+/).filter(Boolean)) {
        const test = line ? `${line} ${word}` : word;
        if (font.widthOfTextAtSize(test, size) <= width) line = test;
        else {
          if (line) lines.push(line);
          line = word;
        }
      }
      lines.push(line);
    }
    return lines;
  }
  text(raw: string, o: { size?: number; bold?: boolean; color?: typeof TEXT; indent?: number; gap?: number; bullet?: boolean } = {}) {
    const text = toWinAnsi(raw).trim();
    if (!text) return;
    const size = o.size ?? 10;
    const font = o.bold ? this.fonts.bold : this.fonts.regular;
    const indent = o.indent ?? 0;
    const bulletIndent = o.bullet ? 10 : 0;
    const width = A4.w - MARGIN * 2 - indent - bulletIndent;
    const lineHeight = size * 1.35;
    this.wrap(text, font, size, width).forEach((line, i) => {
      this.ensure(lineHeight);
      if (o.bullet && i === 0) {
        this.page.drawText("-", { x: MARGIN + indent, y: this.y - size, size, font, color: o.color ?? TEXT });
      }
      this.page.drawText(line, { x: MARGIN + indent + bulletIndent, y: this.y - size, size, font, color: o.color ?? TEXT });
      this.y -= lineHeight;
    });
    this.y -= o.gap ?? 0;
  }
  heading(title: string) {
    this.ensure(40);
    this.y -= 8;
    this.text(title.toUpperCase(), { size: 10.5, bold: true, color: ACCENT });
    this.page.drawLine({
      start: { x: MARGIN, y: this.y + 2 },
      end: { x: A4.w - MARGIN, y: this.y + 2 },
      thickness: 0.6,
      color: ACCENT,
    });
    this.y -= 6;
  }
}

export async function cvToPdf(cv: CvDoc, title: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(toWinAnsi(title));
  doc.setAuthor(toWinAnsi(cv.name));
  doc.setCreator("Job Search Assistant");
  const fonts = {
    regular: await doc.embedFont(StandardFonts.Helvetica),
    bold: await doc.embedFont(StandardFonts.HelveticaBold),
  };
  const w = new Writer(doc, fonts);

  w.text(cv.name, { size: 20, bold: true, gap: 2 });
  if (cv.headline) w.text(cv.headline, { size: 11.5, color: ACCENT, gap: 2 });
  if (cv.contact.length) w.text(cv.contact.join("  |  "), { size: 9.5, color: MUTED, gap: 4 });

  if (cv.summary) {
    w.heading("Professional summary");
    w.text(cv.summary);
  }
  if (cv.skills.length) {
    w.heading("Skills");
    for (const g of cv.skills) w.text(`${g.category ? g.category + ": " : ""}${g.items.join(", ")}`, { gap: 1 });
  }
  if (cv.experience.length) {
    w.heading("Experience");
    for (const e of cv.experience) {
      w.text([e.title, e.organization].filter(Boolean).join(", "), { bold: true });
      const meta = [e.location, e.dates].filter(Boolean).join("  |  ");
      if (meta) w.text(meta, { size: 9.5, color: MUTED });
      for (const b of e.bullets) w.text(b, { bullet: true, indent: 4 });
      w.text(" ", { gap: 3 });
    }
  }
  if (cv.projects.length) {
    w.heading("Projects");
    for (const p of cv.projects) {
      w.text([p.name, p.link].filter(Boolean).join("  |  "), { bold: true });
      if (p.description) w.text(p.description);
      for (const b of p.bullets) w.text(b, { bullet: true, indent: 4 });
      w.text(" ", { gap: 3 });
    }
  }
  if (cv.education.length) {
    w.heading("Education");
    for (const e of cv.education) {
      w.text([e.degree, e.institution].filter(Boolean).join(", "), { bold: true });
      const meta = [e.location, e.dates].filter(Boolean).join("  |  ");
      if (meta) w.text(meta, { size: 9.5, color: MUTED });
      for (const d of e.details) w.text(d, { bullet: true, indent: 4 });
      w.text(" ", { gap: 3 });
    }
  }
  if (cv.certifications.length) {
    w.heading("Certifications");
    for (const c of cv.certifications) w.text(c, { bullet: true });
  }
  if (cv.languages.length) {
    w.heading("Languages");
    w.text(cv.languages.join(", "));
  }
  for (const o of cv.other_sections) {
    if (!o.items.length) continue;
    w.heading(o.title || "Other");
    for (const i of o.items) w.text(i, { bullet: true });
  }
  return doc.save();
}
