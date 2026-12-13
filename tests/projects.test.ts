import { describe, expect, it } from "vitest";
import { unzipSync, strFromU8 } from "fflate";
import {
  buildCodePrompt,
  buildIdeasPrompt,
  checkProject,
  DISCLAIMER,
  ensureDisclaimer,
  gapSkills,
  hasTests,
  isSafePath,
  isSecretFileName,
  parseCodeAnswer,
  parseIdeasAnswer,
  projectMetaSchema,
  scanSecrets,
  slugify,
  sortFiles,
  zipProject,
  type ProjectFile,
} from "@/lib/projects";

const meta = projectMetaSchema.parse({});

const goodFiles: ProjectFile[] = [
  { path: "README.md", content: `${DISCLAIMER}\n# Log analyzer\n` },
  { path: "SPEC.md", content: "# Spec\n" },
  { path: ".gitignore", content: "node_modules\n.env\n" },
  { path: "src/app.py", content: "import os\nKEY = os.environ.get('API_KEY')\n" },
  { path: "tests/test_app.py", content: "def test_ok():\n    assert True\n" },
];

describe("gapSkills", () => {
  it("uses analysis gaps and drops skills the CV or confirmed list shows", () => {
    expect(
      gapSkills({
        jobDescription: "",
        cvText: "I use Python and Angular.",
        confirmedSkills: ["Docker"],
        analysisMissing: ["Docker", "Kubernetes", "python", "AWS", "kubernetes"],
      }),
    ).toEqual(["Kubernetes", "AWS"]);
  });

  it("falls back to skill detection on the job text", () => {
    const gaps = gapSkills({
      jobDescription: "We use React, TypeScript and PostgreSQL.",
      cvText: "Skills: TypeScript",
      confirmedSkills: [],
    });
    expect(gaps).toContain("React");
    expect(gaps).toContain("PostgreSQL");
    expect(gaps).not.toContain("TypeScript");
  });
});

describe("prompts", () => {
  it("ideas prompt includes rules, gaps and CV", () => {
    const p = buildIdeasPrompt({
      jobTitle: "Junior Dev",
      company: "Acme",
      jobDescription: "Build things",
      cvText: "MY CV TEXT",
      confirmedSkills: [],
      gaps: ["Docker"],
    });
    expect(p).toContain("not work experience");
    expect(p).toContain("free and open-source");
    expect(p).toContain("Docker");
    expect(p).toContain("MY CV TEXT");
  });

  it("code prompt asks for the disclaimer, tests and no secrets", () => {
    const p = buildCodePrompt({
      idea: { title: "Pcap viewer", summary: "s", skills: ["Python"], stack: ["Python"], features: ["parse"], why: "", difficulty: "beginner", estimated_days: 5 },
    });
    expect(p).toContain(DISCLAIMER);
    expect(p).toContain("tests");
    expect(p).toContain(".env.example");
    expect(p).toContain("=====FILE: README.md=====");
  });
});

describe("parseIdeasAnswer", () => {
  it("parses a valid answer and tolerates odd values", () => {
    const r = parseIdeasAnswer(
      'Here you go\n```json\n{"ideas":[{"title":"A","summary":"B","difficulty":"hard","estimated_days":"10"}]}\n```',
    );
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.ideas[0].difficulty).toBe("intermediate");
      expect(r.ideas[0].estimated_days).toBe(10);
      expect(r.ideas[0].skills).toEqual([]);
    }
  });

  it("rejects missing or broken JSON", () => {
    expect(parseIdeasAnswer("no json").ok).toBe(false);
    expect(parseIdeasAnswer("```json\n{\"ideas\": [\n```").ok).toBe(false);
    expect(parseIdeasAnswer('```json\n{"ideas": []}\n```').ok).toBe(false);
  });
});

describe("parseCodeAnswer", () => {
  const answer = `Sure! Here it is.
=====META=====
{"summary":"Parses logs","run_command":"python src/app.py","test_command":"pytest","cv_bullets":["Built a log parser in Python"]}
=====END META=====
=====FILE: README.md=====
# Title

\`\`\`bash
pip install -r requirements.txt
\`\`\`
=====END FILE=====
=====FILE: src/app.py=====
print("hi")
=====END FILE=====
=====CONTINUE=====`;

  it("reads meta and files, including code fences inside files", () => {
    const r = parseCodeAnswer(answer);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.meta.run_command).toBe("python src/app.py");
    expect(r.files.map((f) => f.path)).toEqual(["README.md", "src/app.py"]);
    expect(r.files[0].content).toContain("```bash");
    expect(r.continued).toBe(true);
  });

  it("joins a continued second part", () => {
    const r = parseCodeAnswer(`${answer}\n\n=====FILE: tests/test_app.py=====\ndef test(): pass\n=====END FILE=====`);
    expect(r.ok && r.files.length).toBe(3);
    expect(r.ok && r.continued).toBe(false);
  });

  it("reports a cut-off file", () => {
    const r = parseCodeAnswer("=====FILE: a.py=====\nprint(1)\n");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("a.py");
  });

  it("handles CRLF and reports when no files exist", () => {
    expect(parseCodeAnswer("=====FILE: a.py=====\r\nx = 1\r\n=====END FILE=====\r\n").ok).toBe(true);
    expect(parseCodeAnswer("just text").ok).toBe(false);
  });
});

describe("paths and secrets", () => {
  it("validates paths", () => {
    expect(isSafePath("src/app.py")).toBe(true);
    expect(isSafePath(".gitignore")).toBe(true);
    expect(isSafePath(".github/workflows/ci.yml")).toBe(true);
    expect(isSafePath("../etc/passwd")).toBe(false);
    expect(isSafePath("/etc/passwd")).toBe(false);
    expect(isSafePath("src\\app.py")).toBe(false);
    expect(isSafePath("a//b")).toBe(false);
    expect(isSafePath("src/./a")).toBe(false);
    expect(isSafePath("")).toBe(false);
  });

  it("recognizes secret files", () => {
    expect(isSecretFileName(".env")).toBe(true);
    expect(isSecretFileName("backend/.env.local")).toBe(true);
    expect(isSecretFileName("server.pem")).toBe(true);
    expect(isSecretFileName(".env.example")).toBe(false);
    expect(isSecretFileName("src/env.ts")).toBe(false);
  });

  it("finds real-looking secrets but not placeholders", () => {
    expect(scanSecrets("key = 'AKIAABCDEFGHIJKLMNOP'")[0]).toMatchObject({ strong: true, line: 1 });
    expect(scanSecrets("x\ntoken: ghp_" + "a".repeat(36))[0]).toMatchObject({ strong: true, line: 2 });
    expect(scanSecrets("-----BEGIN RSA PRIVATE KEY-----")).toHaveLength(1);
    expect(scanSecrets('password = "hunter2hunter2"')[0]).toMatchObject({ strong: false });
    expect(scanSecrets('API_KEY="your-key-here"')).toHaveLength(0);
    expect(scanSecrets("api_key = os.environ['API_KEY']")).toHaveLength(0);
    expect(scanSecrets('password = "changeme123"')).toHaveLength(0);
  });
});

describe("checkProject", () => {
  it("passes a clean project", () => {
    expect(checkProject({ files: goodFiles, meta: { ...meta, cv_bullets: ["Built a log parser in Python with pytest tests"] } })).toEqual([]);
  });

  it("blocks secrets, secret files, unsafe paths and duplicates", () => {
    const issues = checkProject({
      files: [
        ...goodFiles,
        { path: ".env", content: "X=1\n" },
        { path: "../evil.sh", content: "" },
        { path: "src/config.js", content: 'const k = "sk-ant-' + "x".repeat(30) + '";\n' },
        { path: "src/APP.py", content: "" },
      ],
      meta,
    });
    const kinds = issues.map((i) => i.kind);
    expect(kinds).toEqual(expect.arrayContaining(["secret-file", "path", "secret", "duplicate"]));
    expect(issues.every((i) => i.blocker)).toBe(true);
    expect(issues.find((i) => i.kind === "secret")?.acceptable).toBe(false);
  });

  it("possible secrets can be confirmed as example values", () => {
    const files = [...goodFiles, { path: "src/db.py", content: 'password = "s3cretvalue1"\n' }];
    const issues = checkProject({ files, meta });
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ kind: "possible-secret", acceptable: true });
    expect(checkProject({ files, meta, accepted: new Set([issues[0].id]) })).toEqual([]);
  });

  it("flags CV bullets that sound like paid work, unmeasured numbers or the employer", () => {
    const issues = checkProject({
      files: goodFiles,
      company: "Volvo Cars",
      meta: {
        ...meta,
        cv_bullets: ["Delivered to a client in production", "Improved speed by 40%", "Built a dashboard for Volvo Cars", "Wrote a Python parser"],
      },
    });
    expect(issues.map((i) => [i.kind, i.target.type === "bullet" ? i.target.index : -1])).toEqual([
      ["employment", 0],
      ["metric", 1],
      ["company", 2],
    ]);
    expect(issues.find((i) => i.kind === "company")?.acceptable).toBe(false);
  });

  it("notes missing README, SPEC, tests and unfinished code without blocking", () => {
    const issues = checkProject({ files: [{ path: "main.py", content: "def f():\n    # TODO: implement\n" }], meta });
    expect(issues.map((i) => i.kind).sort()).toEqual(["incomplete", "missing", "missing", "missing", "missing"]);
    expect(issues.some((i) => i.blocker)).toBe(false);
  });
});

describe("helpers", () => {
  it("ensureDisclaimer adds the note once", () => {
    const withNote = ensureDisclaimer([{ path: "README.md", content: "# X\n" }], "X");
    expect(withNote[0].content.startsWith(`> ${DISCLAIMER}`)).toBe(true);
    expect(ensureDisclaimer(withNote, "X")).toBe(withNote);
    const created = ensureDisclaimer([{ path: "a.py", content: "" }], "My Tool");
    expect(created[0]).toMatchObject({ path: "README.md" });
    expect(created[0].content).toContain("# My Tool");
  });

  it("detects tests, sorts files and slugifies", () => {
    expect(hasTests([{ path: "src/app.test.ts", content: "" }])).toBe(true);
    expect(hasTests([{ path: "test_main.py", content: "" }])).toBe(true);
    expect(hasTests([{ path: "src/app.ts", content: "" }])).toBe(false);
    expect(sortFiles(goodFiles).map((f) => f.path)[0]).toBe("README.md");
    expect(slugify("Network Log Analyzer (Göteborg)!")).toBe("network-log-analyzer-goteborg");
  });

  it("zips files into a folder and skips unsafe paths", async () => {
    const bytes = await zipProject([...goodFiles, { path: "../x", content: "bad" }], "log-analyzer");
    const out = unzipSync(bytes);
    expect(Object.keys(out).sort()).toEqual(goodFiles.map((f) => `log-analyzer/${f.path}`).sort());
    expect(strFromU8(out["log-analyzer/src/app.py"])).toContain("os.environ");
  });
});
