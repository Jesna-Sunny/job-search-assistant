"use client";

import { useLiveQuery } from "dexie-react-hooks";
import {
  AlertTriangle,
  Check,
  ClipboardCopy,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Pencil,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Wand2,
} from "lucide-react";
import { useMemo, useState } from "react";
import { getDb } from "@/lib/db";
import type { VerifiedAnalysis } from "@/lib/analysis";
import {
  buildOptimizePrompt,
  checkCvFacts,
  cvDocToText,
  editAt,
  getTextAt,
  isEditablePath,
  parseOptimizeAnswer,
  removeAt,
  safeFileName,
  type CvDoc,
  type Issue,
  type OptimizeAnswer,
} from "@/lib/optimize";
import { scoreCv } from "@/lib/scoring";
import { findSkillDef } from "@/lib/skills";
import type { CVVersion, Job, OriginalCV } from "@/lib/types";
import { Badge, Button, buttonClass, Card, CardTitle } from "./ui";
import { ScoreCard } from "./score-card";
import { CvPreview } from "./cv-preview";

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function OptimizeSection({
  job,
  cv,
  skills,
  analysis,
}: {
  job: Job;
  cv: OriginalCV;
  skills: string[];
  analysis: VerifiedAnalysis;
}) {
  const versions = useLiveQuery(
    () => getDb().cvVersions.where("jobId").equals(job.id).sortBy("createdAt"),
    [job.id],
  );
  const [mode, setMode] = useState<"view" | "new">("view");
  const [draft, setDraft] = useState<OptimizeAnswer | null>(null);

  const originalScore = useMemo(
    () => scoreCv(analysis.requirements, analysis.checks, cv.text),
    [analysis, cv.text],
  );
  const latest = versions?.at(-1);

  if (!versions) return null;

  if (draft) {
    return (
      <Review
        job={job}
        cv={cv}
        skills={skills}
        analysis={analysis}
        answer={draft}
        onCancel={() => setDraft(null)}
        onSaved={() => {
          setDraft(null);
          setMode("view");
        }}
      />
    );
  }

  return (
    <div id="optimize" className="flex scroll-mt-6 flex-col gap-6">
      {latest?.doc && mode === "view" ? (
        <VersionView
          job={job}
          version={latest as CVVersion & { doc: CvDoc }}
          originalScore={originalScore}
          analysis={analysis}
          count={versions.length}
          onNew={() => setMode("new")}
        />
      ) : (
        <>
          <ScoreCard original={originalScore} />
          <OptimizeSteps
            job={job}
            cv={cv}
            skills={skills}
            analysis={analysis}
            onParsed={setDraft}
            onCancel={latest?.doc ? () => setMode("view") : undefined}
          />
        </>
      )}
    </div>
  );
}

function OptimizeSteps({
  job,
  cv,
  skills,
  analysis,
  onParsed,
  onCancel,
}: {
  job: Job;
  cv: OriginalCV;
  skills: string[];
  analysis: VerifiedAnalysis;
  onParsed: (a: OptimizeAnswer) => void;
  onCancel?: () => void;
}) {
  const prompt = useMemo(
    () =>
      buildOptimizePrompt({
        jobTitle: job.title,
        company: job.company,
        jobDescription: job.description,
        cvText: cv.text,
        confirmedSkills: skills,
        analysis,
      }),
    [job, cv.text, skills, analysis],
  );
  const [copied, setCopied] = useState(false);
  const [showPrompt, setShowPrompt] = useState(false);
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setShowPrompt(true);
    }
  }

  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">OPTIMIZE MY CV</h2>
          <p className="mt-1 text-sm text-muted">
            Claude rewrites your CV for this job. The app then checks every skill, number and
            employer against your original CV. Your original CV is never changed.
          </p>
        </div>
        {onCancel && (
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <div>
          <p className="mb-2 text-sm font-medium">1. Copy the prompt into a new Claude chat</p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={copy}>
              {copied ? <Check className="size-4" /> : <ClipboardCopy className="size-4" />}
              {copied ? "Copied" : "Copy CV prompt"}
            </Button>
            <a href="https://claude.ai/new" target="_blank" rel="noopener noreferrer" className={buttonClass("secondary")}>
              <ExternalLink className="size-4" /> Open claude.ai
            </a>
            <Button variant="ghost" onClick={() => setShowPrompt(!showPrompt)}>
              {showPrompt ? "Hide prompt" : "Show prompt"}
            </Button>
          </div>
          {showPrompt && (
            <textarea
              readOnly
              value={prompt}
              onFocus={(e) => e.currentTarget.select()}
              aria-label="CV prompt"
              className="mt-3 h-60 w-full resize-y rounded-xl border border-border bg-surface-2 p-3 font-mono text-xs"
            />
          )}
        </div>
        <div>
          <p className="mb-2 text-sm font-medium">2. Paste Claude&apos;s answer</p>
          <textarea
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            rows={7}
            placeholder={'Paste the whole answer, including the ```json block'}
            aria-label="Claude's CV answer"
            className="w-full resize-y rounded-xl border border-border bg-surface px-3 py-2 font-mono text-xs outline-none focus:border-accent"
          />
          {error && (
            <p role="alert" className="mt-2 rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger">
              {error}
            </p>
          )}
          <Button
            className="mt-2"
            disabled={!answer.trim()}
            onClick={() => {
              const r = parseOptimizeAnswer(answer);
              if (!r.ok) setError(r.error);
              else {
                setError(null);
                onParsed(r.data);
              }
            }}
          >
            <Wand2 className="size-4" /> Check optimized CV
          </Button>
        </div>
      </div>
    </Card>
  );
}

function issuePlace(cv: CvDoc, path: Issue["path"]): string {
  switch (path.section) {
    case "summary":
      return "Summary";
    case "skills":
      return `Skills · ${cv.skills[path.group]?.category || "list"}`;
    case "experience":
      return `Experience · ${cv.experience[path.entry]?.organization || cv.experience[path.entry]?.title || ""}`;
    case "projects":
      return `Projects · ${cv.projects[path.entry]?.name ?? ""}`;
    case "education":
      return `Education · ${cv.education[path.entry]?.institution ?? ""}`;
    case "certifications":
      return "Certifications";
    case "languages":
      return "Languages";
    case "other_sections":
      return cv.other_sections[path.group]?.title || "Other";
  }
}

function Review({
  job,
  cv,
  skills,
  analysis,
  answer,
  onCancel,
  onSaved,
}: {
  job: Job;
  cv: OriginalCV;
  skills: string[];
  analysis: VerifiedAnalysis;
  answer: OptimizeAnswer;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const [doc, setDoc] = useState<CvDoc>(answer.cv);
  const [accepted, setAccepted] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const issues = useMemo(() => checkCvFacts(doc, cv.text, skills, accepted), [doc, cv.text, skills, accepted]);
  const text = useMemo(() => cvDocToText(doc), [doc]);
  const original = useMemo(() => scoreCv(analysis.requirements, analysis.checks, cv.text), [analysis, cv.text]);
  const optimized = useMemo(() => scoreCv(analysis.requirements, analysis.checks, text), [analysis, text]);

  async function confirmSkill(name: string) {
    if (!window.confirm(`Add "${name}" to your confirmed skills?\n\nOnly do this if you really have this skill.`)) return;
    await getDb().skills.put({ name: findSkillDef(name)?.name ?? name.slice(0, 60), source: "user", addedAt: new Date().toISOString() });
  }

  async function save() {
    if (issues.length) return;
    setSaving(true);
    const db = getDb();
    const now = new Date().toISOString();
    await db.transaction("rw", db.cvVersions, db.jobs, async () => {
      await db.cvVersions.put({ id: crypto.randomUUID(), jobId: job.id, kind: "optimized", content: text, doc, changes: answer.changes, createdAt: now });
      const current = await db.jobs.get(job.id);
      if (current && (current.status === "Saved" || current.status === "Analyzing")) {
        await db.jobs.update(job.id, { status: "CV Optimized", updatedAt: now });
      }
    });
    setSaving(false);
    onSaved();
  }

  return (
    <div className="flex flex-col gap-6">
      <Card className={issues.length ? "border-warning/50" : "border-success/50"}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold">
              {issues.length ? (
                <>
                  <AlertTriangle className="size-5 text-warning" /> Fact check: {issues.length} thing{issues.length > 1 ? "s" : ""} to resolve
                </>
              ) : (
                <>
                  <ShieldCheck className="size-5 text-success" /> Fact check passed
                </>
              )}
            </h2>
            <p className="mt-1 text-sm text-muted">
              {issues.length
                ? "These parts aren't backed by your original CV or confirmed skills. Remove or fix each one before saving."
                : "Every skill, number and organization in this CV comes from your original CV or confirmed skills."}
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onCancel}>
              Discard
            </Button>
            <Button onClick={save} disabled={issues.length > 0 || saving}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />} Save optimized CV
            </Button>
          </div>
        </div>

        {issues.length > 0 && (
          <ul className="mt-4 flex flex-col gap-2">
            {issues.map((issue) => (
              <li key={issue.id} className="rounded-xl border border-border p-3 text-sm">
                <p className="text-xs text-muted">{issuePlace(doc, issue.path)}</p>
                <p className="mt-0.5 font-medium text-warning">{issue.message}</p>
                {editing?.id === issue.id ? (
                  <div className="mt-2">
                    <textarea
                      value={editing.text}
                      onChange={(e) => setEditing({ ...editing, text: e.target.value })}
                      rows={3}
                      aria-label="Edit text"
                      className="w-full rounded-lg border border-border bg-surface px-2 py-1.5 text-sm outline-none focus:border-accent"
                    />
                    <div className="mt-1 flex gap-2">
                      <Button
                        onClick={() => {
                          setDoc(editAt(doc, issue.path, editing.text));
                          setEditing(null);
                        }}
                      >
                        Save edit
                      </Button>
                      <Button variant="ghost" onClick={() => setEditing(null)}>
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                  <p className="mt-1 text-muted">&ldquo;{issue.value}&rdquo;</p>
                )}
                {editing?.id !== issue.id && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Button variant="secondary" onClick={() => setDoc(removeAt(doc, issue.path))}>
                      <Trash2 className="size-4" />
                      {issue.kind === "skill" || isEditablePath(issue.path) ? "Remove" : "Remove whole entry"}
                    </Button>
                    {isEditablePath(issue.path) && (
                      <Button variant="secondary" onClick={() => setEditing({ id: issue.id, text: getTextAt(doc, issue.path) })}>
                        <Pencil className="size-4" /> Edit
                      </Button>
                    )}
                    {issue.kind === "skill" && (
                      <Button variant="ghost" onClick={() => confirmSkill(issue.value)}>
                        I really have this skill
                      </Button>
                    )}
                    {(issue.kind === "number" || issue.kind === "organization") && (
                      <Button variant="ghost" onClick={() => setAccepted(new Set(accepted).add(issue.id))}>
                        It&apos;s correct (same fact as my CV)
                      </Button>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      {issues.length ? (
        <>
          <p className="text-sm text-muted">
            The optimized score appears once the fact check passes, so unsupported content is never counted.
          </p>
          <ScoreCard original={original} />
        </>
      ) : (
        <ScoreCard original={original} optimized={optimized} />
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <CvPreview cv={doc} />
        <Changes changes={answer.changes} />
      </div>
    </div>
  );
}

function Changes({ changes }: { changes: { what: string; why: string }[] }) {
  return (
    <Card className="self-start">
      <CardTitle hint="Claude's own description of its edits.">What changed</CardTitle>
      {changes.length === 0 ? (
        <p className="text-sm text-muted">No changes listed.</p>
      ) : (
        <ul className="flex flex-col gap-3 text-sm">
          {changes.map((c, i) => (
            <li key={i}>
              <p className="font-medium">{c.what}</p>
              <p className="text-muted">{c.why}</p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function VersionView({
  job,
  version,
  originalScore,
  analysis,
  count,
  onNew,
}: {
  job: Job;
  version: CVVersion & { doc: CvDoc };
  originalScore: ReturnType<typeof scoreCv>;
  analysis: VerifiedAnalysis;
  count: number;
  onNew: () => void;
}) {
  const optimizedScore = useMemo(() => scoreCv(analysis.requirements, analysis.checks, version.content), [analysis, version.content]);
  const [busy, setBusy] = useState<"pdf" | "docx" | null>(null);
  const base = `${safeFileName(version.doc.name || "CV")}_${safeFileName(job.company)}_${safeFileName(job.title)}`;
  const title = `${version.doc.name} – CV – ${job.title}`;

  async function pdf() {
    setBusy("pdf");
    try {
      const { cvToPdf } = await import("@/lib/export/pdf");
      const bytes = await cvToPdf(version.doc, title);
      download(new Blob([bytes as BlobPart], { type: "application/pdf" }), `${base}.pdf`);
    } finally {
      setBusy(null);
    }
  }
  async function docx() {
    setBusy("docx");
    try {
      const { cvToDocxBlob } = await import("@/lib/export/docx");
      download(await cvToDocxBlob(version.doc, title), `${base}.docx`);
    } finally {
      setBusy(null);
    }
  }
  async function remove() {
    if (!window.confirm("Delete this optimized CV version? Your original CV is not affected.")) return;
    await getDb().cvVersions.delete(version.id);
  }

  return (
    <>
      <ScoreCard original={originalScore} optimized={optimizedScore} />
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-accent-soft text-accent">
              <FileText className="size-5" />
            </span>
            <div>
              <p className="font-semibold">Optimized CV</p>
              <p className="text-xs text-muted">
                Saved {new Date(version.createdAt).toLocaleString()} · fact-checked
                {count > 1 && ` · version ${count}`}
              </p>
            </div>
            <Badge tone="success">Original unchanged</Badge>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={pdf} disabled={!!busy}>
              {busy === "pdf" ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />} PDF
            </Button>
            <Button variant="secondary" onClick={docx} disabled={!!busy}>
              {busy === "docx" ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />} DOCX
            </Button>
            <Button variant="ghost" onClick={onNew}>
              <RotateCcw className="size-4" /> Optimize again
            </Button>
            <Button variant="ghost" onClick={remove} aria-label="Delete optimized CV">
              <Trash2 className="size-4" />
            </Button>
          </div>
        </div>
      </Card>
      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <CvPreview cv={version.doc} />
        <Changes changes={version.changes ?? []} />
      </div>
    </>
  );
}
