import { describe, expect, it } from "vitest";
import { checkCvFacts, cvDocToText, editAt, parseOptimizeAnswer, removeAt, safeFileName, buildOptimizePrompt, type CvDoc } from "@/lib/optimize";
import { cvToPdf, toWinAnsi } from "@/lib/export/pdf";
import { cvToDocxDocument } from "@/lib/export/docx";
import { Packer } from "docx";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const original = `Alex Test
alex@example.com | Göteborg
Full-Stack Developer Intern, Acme AB, Sweden (3 months), 2025
Built features with Angular, TypeScript and Node.js. Wrote REST APIs.
MSc Network Forensics, Chalmers, 2024
SKILLS: Python, Wireshark, Linux, Git`;

const good: CvDoc = {
  name: "Alex Test", headline: "Junior Full-Stack Developer", contact: ["alex@example.com", "Göteborg"],
  summary: "Full-stack developer with internship experience in Angular and TypeScript and a master's in network forensics.",
  skills: [{ category: "Languages", items: ["Python", "TypeScript"] }, { category: "Tools", items: ["Git", "Wireshark", "Linux"] }],
  experience: [{ title: "Full-Stack Developer Intern", organization: "Acme AB", location: "Sweden", dates: "2025 (3 months)",
    bullets: ["Developed web application features in Angular and TypeScript", "Built REST APIs with Node.js"] }],
  projects: [], education: [{ degree: "MSc Network Forensics", institution: "Chalmers", location: "", dates: "2024", details: [] }],
  certifications: [], languages: ["English", "Svenska (grundläggande)"], other_sections: [],
};

describe("checkCvFacts", () => {
  it("passes a CV that only uses facts from the original", () => {
    expect(checkCvFacts(good, original, [])).toEqual([]);
  });
  it("flags unsupported skills, invented numbers, unknown employers and placeholders", () => {
    const bad: CvDoc = structuredClone(good);
    bad.skills[1].items.push("Kubernetes");
    bad.experience[0].bullets.push("Improved performance by 40%", "Deployed with Docker containers", "Served [number] users");
    bad.experience.push({ title: "Developer", organization: "Google", location: "", dates: "", bullets: [] });
    const kinds = checkCvFacts(bad, original, []).map((i) => `${i.kind}:${i.value}`);
    expect(kinds).toEqual(expect.arrayContaining([
      "skill:Kubernetes",
      "number:Improved performance by 40%",
      "skill-in-text:Deployed with Docker containers",
      "placeholder:Served [number] users",
      "organization:Google",
    ]));
  });
  it("accepts skills the user confirmed, and checks the user accepted", () => {
    const bad: CvDoc = structuredClone(good);
    bad.skills[1].items.push("Kubernetes");
    expect(checkCvFacts(bad, original, ["Kubernetes"])).toEqual([]);
    const withOrg: CvDoc = { ...good, experience: [{ ...good.experience[0], organization: "Acme Aktiebolag" }] };
    const [issue] = checkCvFacts(withOrg, original, []);
    expect(issue.kind).toBe("organization");
    expect(checkCvFacts(withOrg, original, [], new Set([issue.id]))).toEqual([]);
  });
  it("removes and edits the flagged parts", () => {
    const bad: CvDoc = structuredClone(good);
    bad.experience[0].bullets.push("Improved performance by 40%");
    const [issue] = checkCvFacts(bad, original, []);
    expect(checkCvFacts(removeAt(bad, issue.path), original, [])).toEqual([]);
    expect(checkCvFacts(editAt(bad, issue.path, "Improved page load performance"), original, [])).toEqual([]);
  });
});

describe("parseOptimizeAnswer / prompt", () => {
  it("parses a fenced answer and rejects an empty CV", () => {
    const r = parseOptimizeAnswer("```json\n" + JSON.stringify({ cv: good, changes: [{ what: "a", why: "b" }] }) + "\n```");
    expect(r.ok && r.data.cv.name).toBe("Alex Test");
    expect(parseOptimizeAnswer(JSON.stringify({ cv: { name: "x" } })).ok).toBe(false);
  });
  it("prompt forbids invented facts and includes the CV", () => {
    const p = buildOptimizePrompt({ jobTitle: "Dev", company: "Co", jobDescription: "JD", cvText: original, confirmedSkills: [], analysis: null });
    expect(p).toMatch(/Never add employers/);
    expect(p).toContain("MSc Network Forensics, Chalmers");
  });
  it("renders plain text and safe file names", () => {
    expect(cvDocToText(good)).toContain("EXPERIENCE\nFull-Stack Developer Intern, Acme AB");
    expect(safeFileName("Åsa Ö / CV: Dev@Co")).toBe("Asa-O-CV-Dev-Co");
  });
});

describe("exports", () => {
  const dir = mkdtempSync(join(tmpdir(), "cv-"));
  it("PDF contains real, extractable text including Swedish letters", async () => {
    const bytes = await cvToPdf(good, "Alex Test CV");
    const file = join(dir, "cv.pdf");
    writeFileSync(file, bytes);
    const text = execFileSync("python3", ["-c", "import sys,pypdf;print(''.join(p.extract_text() for p in pypdf.PdfReader(sys.argv[1]).pages))", file]).toString();
    expect(text).toContain("Alex Test");
    expect(text).toContain("Göteborg");
    expect(text).toContain("Developed web application features in Angular and TypeScript");
    expect(text).toContain("EDUCATION");
  });
  it("PDF tolerates characters standard fonts can't draw", async () => {
    expect(toWinAnsi("Dev 🚀 • “quoted” → x")).toBe('Dev  - "quoted"  x');
    await expect(cvToPdf({ ...good, summary: "Emoji 🚀 and Chinese 中文 are dropped" }, "t")).resolves.toBeInstanceOf(Uint8Array);
  });
  it("DOCX contains the CV text", async () => {
    const buf = await Packer.toBuffer(cvToDocxDocument(good, "Alex Test CV"));
    const file = join(dir, "cv.docx");
    writeFileSync(file, buf);
    const text = execFileSync("python3", ["-c", "import sys,docx;print('\\n'.join(p.text for p in docx.Document(sys.argv[1]).paragraphs))", file]).toString();
    expect(text).toContain("Alex Test");
    expect(text).toContain("Built REST APIs with Node.js");
    expect(text).toContain("Svenska (grundläggande)");
  });
});
