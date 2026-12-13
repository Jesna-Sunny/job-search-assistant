// ATS-friendly Word document: one column, real headings and bullet lists, no tables.

import { AlignmentType, BorderStyle, Document, HeadingLevel, Packer, Paragraph, TextRun } from "docx";
import type { CvDoc } from "../optimize";

const ACCENT = "4A2E9E";
const MUTED = "595966";

function heading(text: string) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 240, after: 80 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: ACCENT, space: 2 } },
    children: [new TextRun({ text: text.toUpperCase(), bold: true, color: ACCENT, size: 21 })],
  });
}

function line(text: string, o: { bold?: boolean; color?: string; size?: number; after?: number } = {}) {
  return new Paragraph({
    spacing: { after: o.after ?? 40 },
    children: [new TextRun({ text, bold: o.bold, color: o.color, size: o.size ?? 20 })],
  });
}

function bullet(text: string) {
  return new Paragraph({
    bullet: { level: 0 },
    spacing: { after: 30 },
    children: [new TextRun({ text, size: 20 })],
  });
}

function entry(head: string, meta: string, bullets: string[], description?: string) {
  const out = [line(head, { bold: true, after: 0 })];
  if (meta) out.push(line(meta, { color: MUTED, size: 18 }));
  if (description) out.push(line(description));
  bullets.forEach((b) => out.push(bullet(b)));
  out.push(new Paragraph({ spacing: { after: 60 }, children: [] }));
  return out;
}

export function cvToDocxDocument(cv: CvDoc, title: string): Document {
  const children: Paragraph[] = [
    new Paragraph({
      heading: HeadingLevel.TITLE,
      alignment: AlignmentType.LEFT,
      spacing: { after: 40 },
      children: [new TextRun({ text: cv.name, bold: true, size: 40 })],
    }),
  ];
  if (cv.headline) children.push(line(cv.headline, { color: ACCENT, size: 23 }));
  if (cv.contact.length) children.push(line(cv.contact.join("  |  "), { color: MUTED, size: 18, after: 120 }));
  if (cv.summary) children.push(heading("Professional summary"), line(cv.summary));
  if (cv.skills.length) {
    children.push(heading("Skills"));
    cv.skills.forEach((g) =>
      children.push(
        new Paragraph({
          spacing: { after: 40 },
          children: [
            ...(g.category ? [new TextRun({ text: `${g.category}: `, bold: true, size: 20 })] : []),
            new TextRun({ text: g.items.join(", "), size: 20 }),
          ],
        }),
      ),
    );
  }
  if (cv.experience.length) {
    children.push(heading("Experience"));
    cv.experience.forEach((e) =>
      children.push(...entry([e.title, e.organization].filter(Boolean).join(", "), [e.location, e.dates].filter(Boolean).join("  |  "), e.bullets)),
    );
  }
  if (cv.projects.length) {
    children.push(heading("Projects"));
    cv.projects.forEach((p) => children.push(...entry([p.name, p.link].filter(Boolean).join("  |  "), "", p.bullets, p.description)));
  }
  if (cv.education.length) {
    children.push(heading("Education"));
    cv.education.forEach((e) =>
      children.push(...entry([e.degree, e.institution].filter(Boolean).join(", "), [e.location, e.dates].filter(Boolean).join("  |  "), e.details)),
    );
  }
  if (cv.certifications.length) children.push(heading("Certifications"), ...cv.certifications.map(bullet));
  if (cv.languages.length) children.push(heading("Languages"), line(cv.languages.join(", ")));
  cv.other_sections.forEach((o) => {
    if (o.items.length) children.push(heading(o.title || "Other"), ...o.items.map(bullet));
  });

  return new Document({
    title,
    creator: "Job Search Assistant",
    styles: { default: { document: { run: { font: "Calibri" } } } },
    sections: [{ properties: { page: { margin: { top: 1000, bottom: 1000, left: 1000, right: 1000 } } }, children }],
  });
}

export async function cvToDocxBlob(cv: CvDoc, title: string): Promise<Blob> {
  return Packer.toBlob(cvToDocxDocument(cv, title));
}
