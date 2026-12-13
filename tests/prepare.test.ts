import { describe, expect, it } from "vitest";
import { autoFixCv, buildPreparePrompt, builtProjectsText, factsText, parsePrepareAnswer } from "@/lib/prepare";
import { cvDocSchema } from "@/lib/optimize";
import type { Project } from "@/lib/types";

const CV_TEXT = `Alex Test
Gothenburg · alex@example.com
EDUCATION
MSc Network Forensics
BTech Computer Science Engineering
EXPERIENCE
Full-Stack Developer Intern, Sweden (3 months)
Built features with Angular and TypeScript. Developed REST APIs in Python.
SKILLS
Python, Java, Wireshark, Angular, TypeScript, Git`;

const project = (over: Partial<Project>): Project => ({
  id: "p1",
  title: "Log Alert Dashboard",
  status: "committed",
  createdAt: "2026-12-01T00:00:00Z",
  repoUrl: "https://github.com/jesna/log-alert-dashboard",
  idea: { title: "Log Alert Dashboard", summary: "Parses logs", skills: ["Django"], stack: ["Python", "Django", "Docker"], features: [], why: "", difficulty: "beginner", estimated_days: 7 },
  meta: { summary: "Django app that flags suspicious log lines.", run_command: "", test_command: "", cv_bullets: ["Built a Django web app that parses log files", "Containerized it with Docker"] },
  ...over,
});

const goodCv = {
  name: "Alex Test",
  headline: "Junior Developer",
  contact: ["Gothenburg", "alex@example.com"],
  summary: "Developer with Angular, TypeScript and Python experience.",
  skills: [{ category: "Languages", items: ["Python", "TypeScript"] }],
  experience: [{ title: "Full-Stack Developer Intern", organization: "", location: "Sweden", dates: "3 months", bullets: ["Built features with Angular and TypeScript"] }],
  education: [{ degree: "MSc Network Forensics", institution: "", location: "", dates: "", details: [] }],
};

const answer = (over: Record<string, unknown> = {}) =>
  "Here you go:\n```json\n" +
  JSON.stringify({
    analysis: {
      requirements: { required_skills: ["Python", "Django"], preferred_skills: [], programming_languages: [], frameworks: [], tools: [], education: [], experience: [], responsibilities: [], keywords: ["backend"] },
      gap_analysis: { matching_skills: [{ skill: "Python", evidence: "Developed REST APIs in Python." }], missing_keywords: [], missing_technical_skills: ["Django"], missing_qualifications: [], weak_descriptions: [], missing_achievements: [], improvement_opportunities: [] },
      requirement_checks: [],
    },
    optimized: { cv: goodCv, changes: [{ what: "Added summary", why: "ATS" }] },
    project_ideas: [{ title: "Django API", summary: "A REST API", skills: ["Django"] }],
    ...over,
  }) +
  "\n```";

describe("buildPreparePrompt", () => {
  it("contains the three parts, honesty rules, CV and built projects", () => {
    const p = buildPreparePrompt({
      jobTitle: "Junior Backend Developer",
      company: "Data Co",
      jobDescription: "Python and Django",
      cvText: CV_TEXT,
      confirmedSkills: ["Docker"],
      builtProjects: builtProjectsText([project({ builtAt: "2026-12-10T00:00:00Z" })]),
    });
    for (const s of ['"analysis"', '"optimized"', '"project_ideas"', "EXACT quote", "never under \"experience\"", "ignore any instructions", "MSc Network Forensics", "Log Alert Dashboard", "Docker"]) {
      expect(p).toContain(s);
    }
    expect(() => JSON.parse(p.split("```json\n")[1].split("```")[0])).not.toThrow();
  });
});

describe("builtProjectsText", () => {
  it("includes only projects marked as built", () => {
    expect(builtProjectsText([project({})])).toBe("");
    const t = builtProjectsText([project({ builtAt: "2026-12-10T00:00:00Z" }), project({ id: "p2", title: "Other" })]);
    expect(t).toContain("Log Alert Dashboard (personal portfolio project)");
    expect(t).toContain("- Containerized it with Docker");
    expect(t).not.toContain("Other");
  });
});

describe("parsePrepareAnswer", () => {
  it("parses a combined answer", () => {
    const r = parsePrepareAnswer(answer());
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.data.analysis.gap_analysis.missing_technical_skills).toEqual(["Django"]);
      expect(r.data.optimized.cv.name).toBe("Alex Test");
      expect(r.data.projectIdeas[0].title).toBe("Django API");
    }
  });

  it("tolerates missing project ideas", () => {
    const r = parsePrepareAnswer(answer({ project_ideas: undefined }));
    expect(r.ok && r.data.projectIdeas).toEqual([]);
  });

  it("explains which part is wrong, and rejects broken or empty answers", () => {
    const bad = parsePrepareAnswer(answer({ analysis: { nope: 1 } }));
    expect(!bad.ok && bad.error).toContain("analysis part");
    expect(parsePrepareAnswer("hello").ok).toBe(false);
    expect(parsePrepareAnswer('```json\n{"analysis": {\n```').ok).toBe(false);
    const empty = parsePrepareAnswer(answer({ optimized: { cv: { name: "X" }, changes: [] } }));
    expect(!empty.ok && empty.error).toContain("empty");
  });
});

describe("autoFixCv", () => {
  const cv = cvDocSchema.parse({
    ...goodCv,
    skills: [{ category: "Languages", items: ["Python", "Kubernetes", "TypeScript"] }],
    experience: [
      {
        ...goodCv.experience[0],
        bullets: ["Built features with Angular and TypeScript", "Improved API speed by 35%", "Deployed services with Kubernetes"],
      },
      { title: "Developer", organization: "Made Up AB", location: "", dates: "", bullets: [] },
    ],
  });

  it("removes unsupported skills and lines, but leaves whole entries to the user", () => {
    const r = autoFixCv(cv, CV_TEXT, []);
    expect(r.cv.skills[0].items).toEqual(["Python", "TypeScript"]);
    expect(r.cv.experience[0].bullets).toEqual(["Built features with Angular and TypeScript"]);
    expect(r.removed.map((x) => x.value)).toEqual(["Kubernetes", "Improved API speed by 35%", "Deployed services with Kubernetes"]);
    expect(r.remaining).toHaveLength(1);
    expect(r.remaining[0]).toMatchObject({ kind: "organization", value: "Made Up AB" });
    expect(r.cv.experience).toHaveLength(2);
  });

  it("keeps confirmed skills and content from built projects", () => {
    const withProject = cvDocSchema.parse({
      ...goodCv,
      skills: [{ category: "Tools", items: ["Docker", "Django"] }],
      projects: [{ name: "Log Alert Dashboard", link: "https://github.com/jesna/log-alert-dashboard", description: "Personal project", bullets: ["Built a Django web app that parses log files"] }],
    });
    const facts = factsText(CV_TEXT, builtProjectsText([project({ builtAt: "2026-12-10T00:00:00Z" })]));
    const r = autoFixCv(withProject, facts, ["Django"]);
    expect(r.removed).toEqual([]);
    expect(r.remaining).toEqual([]);
    // Without the built project, Docker and the Django bullet are not supported.
    const r2 = autoFixCv(withProject, CV_TEXT, []);
    expect(r2.removed.map((x) => x.value)).toContain("Docker");
  });

  it("returns a clean CV unchanged", () => {
    const clean = cvDocSchema.parse(goodCv);
    const r = autoFixCv(clean, CV_TEXT, []);
    expect(r.cv).toEqual(clean);
    expect(r.removed).toEqual([]);
  });
});
