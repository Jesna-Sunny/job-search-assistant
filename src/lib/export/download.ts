import { safeFileName, type CvDoc } from "../optimize";

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Downloads an optimized CV as PDF or DOCX, named "<Name>_<Company>_<Job title>". */
export async function downloadCv(doc: CvDoc, job: { company: string; title: string }, kind: "pdf" | "docx") {
  const base = `${safeFileName(doc.name || "CV")}_${safeFileName(job.company)}_${safeFileName(job.title)}`;
  const title = `${doc.name} – CV – ${job.title}`;
  if (kind === "pdf") {
    const { cvToPdf } = await import("./pdf");
    const bytes = await cvToPdf(doc, title);
    downloadBlob(new Blob([bytes as BlobPart], { type: "application/pdf" }), `${base}.pdf`);
  } else {
    const { cvToDocxBlob } = await import("./docx");
    downloadBlob(await cvToDocxBlob(doc, title), `${base}.docx`);
  }
}
