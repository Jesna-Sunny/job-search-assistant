import { describe, expect, it } from "vitest";
import { scoreCv } from "@/lib/scoring";
import type { AnalysisData, VerifiedCheck } from "@/lib/analysis";

const req: AnalysisData["requirements"] = {
  required_skills: ["Python", "Django"], preferred_skills: ["Kubernetes"], programming_languages: ["Python"],
  frameworks: [], tools: ["Docker"], education: ["BSc Computer Science"], experience: ["Internship experience"],
  responsibilities: [], keywords: ["Python", "REST", "microservices", "Agile"],
};
const check = (type: "experience" | "education", s: VerifiedCheck["effectiveStatus"], claimed = s): VerifiedCheck =>
  ({ requirement: type, type, status: claimed, evidence: "", evidenceFound: s !== "not_met", effectiveStatus: s });

describe("scoreCv", () => {
  const cvText = "Python developer. Built REST APIs with Docker. Agile team.";
  const s = scoreCv(req, [check("experience", "partial"), check("education", "met")], cvText);
  const by = Object.fromEntries(s.components.map((c) => [c.key, c]));
  it("weights required skills 2 and preferred 1, counting only what's written in the CV", () => {
    // Required: Python(2) Django(0) Docker(2) of 6; preferred Kubernetes 0 of 1 -> 4/7 of 40
    expect(by.technical.items.map((i) => `${i.label}:${i.earned}/${i.weight}`)).toEqual(["Python:2/2", "Django:0/2", "Docker:2/2", "Kubernetes:0/1"]);
    expect(by.technical.points).toBe(22.9);
  });
  it("scores experience and qualification checks", () => {
    expect(by.experience.points).toBe(12.5);
    expect(by.qualifications.points).toBe(15);
  });
  it("scores keywords as whole words", () => {
    expect(by.keywords.points).toBe(15); // 3 of 4
  });
  it("adds up to a total out of 100", () => {
    expect(s.total).toBe(Math.round(22.9 + 12.5 + 15 + 15));
    expect(s.notes).toEqual([]);
  });
  it("is deterministic and rises when the CV mentions more of the job's skills", () => {
    const better = scoreCv(req, [check("experience", "partial"), check("education", "met")], cvText + " Django, Kubernetes, microservices.");
    expect(better.total).toBe(88); // 40 + 12.5 + 15 + 20
    expect(scoreCv(req, [], cvText).total).toBe(scoreCv(req, [], cvText).total);
  });
  it("marks experience/education as not assessed for older analyses and scales the total", () => {
    const old = scoreCv(req, [], cvText);
    const exp = old.components.find((c) => c.key === "experience")!;
    expect(exp.points).toBeNull();
    expect(old.notes[0]).toMatch(/Not assessed: Experience, Qualifications/);
    expect(old.total).toBe(Math.round(((22.9 + 15) / 60) * 100));
  });
  it("gives full points when the job lists no requirement of a kind", () => {
    const none = scoreCv({ ...req, experience: [] }, [check("education", "met")], cvText);
    expect(none.components.find((c) => c.key === "experience")!.points).toBe(25);
  });
});
