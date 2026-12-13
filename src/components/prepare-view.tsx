"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Download,
  FolderGit2,
  Loader2,
  RotateCcw,
  Rocket,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { getDb } from "@/lib/db";
import { verifyAnalysis, type VerifiedAnalysis } from "@/lib/analysis";
import { advanceJobStatus } from "@/lib/jobs";
import { cvDocToText, type CvDoc, type OptimizeAnswer } from "@/lib/optimize";
import { autoFixCv, buildPreparePrompt, factsText, parsePrepareAnswer } from "@/lib/prepare";
import { scoreCv } from "@/lib/scoring";
import { downloadCv } from "@/lib/export/download";
import type { CVVersion, Job, JobAnalysis, OriginalCV } from "@/lib/types";
import { Badge, Button, buttonClass, Card, CardTitle, PageHeader } from "./ui";
import { ScoreCard } from "./score-card";
import { Review } from "./optimize-section";
import { useBuiltProjectsText } from "./use-built-projects";

const REMOVED_PREFIX = "Removed automatically: ";

export function PrepareView() {
  const jobId = useSearchParams().get("job") ?? "";
  const data = useLiveQuery(async () => {
    const db = getDb();
    const job = await db.jobs.get(jobId);
    if (!job) return { job: undefined };
    return {
      job,
      cv: await db.originalCv.get("original"),
      skills: (await db.skills.toArray()).map((s) => s.name),
      analysis: (await db.analyses.where("jobId").equals(jobId).sortBy("createdAt")).at(-1),
      version: (await db.cvVersions.where("jobId").equals(jobId).sortBy("createdAt")).at(-1),
      ideas: await db.projects.where("jobId").equals(jobId).filter((p) => p.status === "suggested").count(),
    };
  }, [jobId]);

  if (!data) return <div className="h-64 animate-pulse rounded-2xl bg-surface-2" />;
  if (!data.job) {
    return (
      <Card className="py-10 text-center">
        <p className="font-medium">Job not found</p>
        <Link href="/saved-jobs" className="mt-3 inline-block text-sm text-accent underline">
          Back to saved jobs
        </Link>
      </Card>
    );
  }
  if (!data.cv) {
    return (
      <>
        <PageHeader title="Prepare application" />
        <Card className="py-10 text-center">
          <p className="font-medium">Upload your CV first</p>
          <Link href="/cv" className={buttonClass("primary", "mt-4")}>
            Go to My CV
          </Link>
        </Card>
      </>
    );
  }
  return (
    <Workspace
      key={data.job.id}
      job={data.job}
      cv={data.cv}
      skills={data.skills ?? []}
      analysis={data.analysis}
      version={data.version}
      ideas={data.ideas ?? 0}
    />
  );
}

type Mode = { kind: "auto" } | { kind: "steps" } | { kind: "review"; answer: OptimizeAnswer; analysis: VerifiedAnalysis; removed: number };

function Workspace({
  job,
  cv,
  skills,
  analysis,
  version,
  ideas,
}: {
  job: Job;
  cv: OriginalCV;
  skills: string[];
  analysis?: JobAnalysis;
  version?: CVVersion;
  ideas: number;
}) {
  const built = useBuiltProjectsText();
  // Prepared = an optimized CV saved after the latest analysis.
  const prepared = !!(analysis && version?.doc && version.createdAt >= analysis.createdAt);
  const [mode, setMode] = useState<Mode>({ kind: "auto" });
  const showSteps = mode.kind === "steps" || (mode.kind === "auto" && !prepared);

  async function process(answerText: string): Promise<string | null> {
    const r = parsePrepareAnswer(answerText);
    if (!r.ok) return r.error;
    const { analysis: a, optimized, projectIdeas } = r.data;
    const db = getDb();
    const now = Date.now();
    const iso = (offset: number) => new Date(now + offset).toISOString();

    // 1. Analysis
    const record: JobAnalysis = { id: crypto.randomUUID(), jobId: job.id, data: a, cvText: cv.text, createdAt: iso(0) };
    // 2. Project ideas (replace earlier unchosen ideas for this job)
    const batchId = crypto.randomUUID();
    await db.transaction("rw", db.analyses, db.jobs, db.projects, async () => {
      await db.analyses.put(record);
      await advanceJobStatus(job.id, ["Saved"], "Analyzing", db);
      if (projectIdeas.length) {
        await db.projects.where("jobId").equals(job.id).filter((p) => p.status === "suggested").delete();
        await db.projects.bulkPut(
          projectIdeas.map((idea, i) => ({
            id: crypto.randomUUID(),
            jobId: job.id,
            batchId,
            title: idea.title,
            status: "suggested" as const,
            idea,
            createdAt: iso(i),
          })),
        );
      }
    });

    // 3. CV: remove unsupported content automatically where safe
    const fix = autoFixCv(optimized.cv, factsText(cv.text, built), skills);
    const changes = [
      ...optimized.changes,
      ...fix.removed.map((x) => ({ what: `${REMOVED_PREFIX}"${x.value.slice(0, 200)}"`, why: x.message })),
    ];
    const verified = verifyAnalysis(a, cv.text, skills);
    if (fix.remaining.length) {
      // Something only the user can decide (for example an unknown employer name).
      setMode({ kind: "review", answer: { cv: fix.cv, changes }, analysis: verified, removed: fix.removed.length });
      return null;
    }
    await saveVersion(job, fix.cv, changes, iso(1));
    setMode({ kind: "auto" });
    return null;
  }

  if (mode.kind === "review") {
    return (
      <>
        <Header job={job} />
        <p className="mb-4 rounded-xl bg-warning/10 px-4 py-3 text-sm text-warning">
          Analysis and project ideas are saved.
          {mode.removed > 0 && ` ${mode.removed} unsupported item${mode.removed > 1 ? "s were" : " was"} removed from the CV automatically.`}{" "}
          The items below would remove a whole job, school or project, so please decide yourself.
        </p>
        <Review
          job={job}
          cv={cv}
          skills={skills}
          analysis={mode.analysis}
          answer={mode.answer}
          onCancel={() => setMode({ kind: "steps" })}
          onSaved={() => setMode({ kind: "auto" })}
        />
      </>
    );
  }

  return (
    <>
      <Header job={job} />
      {showSteps ? (
        <Steps
          job={job}
          cv={cv}
          skills={skills}
          built={built}
          onProcess={process}
          onCancel={prepared ? () => setMode({ kind: "auto" }) : undefined}
        />
      ) : (
        <Summary job={job} cv={cv} skills={skills} analysis={analysis!} version={version as CVVersion & { doc: CvDoc }} ideas={ideas} onAgain={() => setMode({ kind: "steps" })} />
      )}
    </>
  );
}

async function saveVersion(job: Job, doc: CvDoc, changes: { what: string; why: string }[], createdAt: string) {
  const db = getDb();
  await db.transaction("rw", db.cvVersions, db.jobs, async () => {
    await db.cvVersions.put({ id: crypto.randomUUID(), jobId: job.id, kind: "optimized", content: cvDocToText(doc), doc, changes, createdAt });
    await advanceJobStatus(job.id, ["Saved", "Analyzing"], "CV Optimized", db);
  });
}

function Header({ job }: { job: Job }) {
  return (
    <>
      <Link href={`/saved-jobs/view?id=${job.id}`} className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted hover:text-text">
        <ArrowLeft className="size-4" /> {job.title}
      </Link>
      <PageHeader title="Prepare application" description={`${job.title} · ${job.company}`} />
    </>
  );
}

function Steps({
  job,
  cv,
  skills,
  built,
  onProcess,
  onCancel,
}: {
  job: Job;
  cv: OriginalCV;
  skills: string[];
  built: string;
  onProcess: (answer: string) => Promise<string | null>;
  onCancel?: () => void;
}) {
  const prompt = useMemo(
    () =>
      buildPreparePrompt({
        jobTitle: job.title,
        company: job.company,
        jobDescription: job.description,
        cvText: cv.text,
        confirmedSkills: skills,
        builtProjects: built,
      }),
    [job, cv.text, skills, built],
  );
  const [copied, setCopied] = useState<"yes" | "failed" | null>(null);
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);

  async function copyAndOpen() {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied("yes");
    } catch {
      setCopied("failed");
    }
    window.open("https://claude.ai/new", "_blank", "noopener,noreferrer");
  }

  async function run(text: string) {
    if (!text.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const err = await onProcess(text);
      if (err) setError(err);
    } catch {
      setError("Something went wrong while saving. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="border-accent/40">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
            <Zap className="size-5 text-accent" /> ONE-CLICK PREPARE
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            One prompt does everything: job analysis, a CV rewritten for this job, and portfolio project ideas. The app then checks
            every skill, number and employer against your real CV, removes anything unsupported and scores the result. Your original
            CV is never changed.
          </p>
        </div>
        {onCancel && (
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>

      <ol className="mt-5 grid gap-5 lg:grid-cols-2">
        <li>
          <p className="mb-2 text-sm font-medium">1. Copy the prompt and paste it into Claude</p>
          <Button onClick={copyAndOpen} className="w-full py-3 text-base sm:w-auto">
            {copied === "yes" ? <Check className="size-5" /> : <ClipboardCopy className="size-5" />}
            {copied === "yes" ? "Copied: paste it in Claude" : "Copy prompt & open Claude"}
          </Button>
          {copied === "failed" && (
            <textarea
              readOnly
              value={prompt}
              onFocus={(e) => e.currentTarget.select()}
              aria-label="Prompt"
              className="mt-3 h-48 w-full rounded-xl border border-border bg-surface-2 p-3 font-mono text-xs"
            />
          )}
          <p className="mt-2 text-xs text-muted">
            In Claude, paste with Ctrl+V and send. When it&apos;s done, use the Copy button under Claude&apos;s reply.
          </p>
        </li>
        <li>
          <p className="mb-2 text-sm font-medium">2. Paste Claude&apos;s answer here</p>
          <textarea
            ref={area}
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            onPaste={(e) => {
              const text = e.clipboardData.getData("text");
              if (text.trim()) {
                e.preventDefault();
                setAnswer(text);
                void run(text);
              }
            }}
            rows={6}
            placeholder="Paste here: the app starts automatically"
            aria-label="Claude's answer"
            className="w-full resize-y rounded-xl border border-border bg-surface px-3 py-2 font-mono text-xs outline-none focus:border-accent"
          />
          {busy && (
            <p className="mt-2 flex items-center gap-2 text-sm text-muted">
              <Loader2 className="size-4 animate-spin" /> Checking the answer against your CV…
            </p>
          )}
          {error && (
            <p role="alert" className="mt-2 rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger">
              {error}
            </p>
          )}
          {answer.trim() && !busy && (
            <Button variant="secondary" className="mt-2" onClick={() => run(answer)}>
              <Sparkles className="size-4" /> Prepare everything
            </Button>
          )}
        </li>
      </ol>
    </Card>
  );
}

function Summary({
  job,
  cv,
  skills,
  analysis,
  version,
  ideas,
  onAgain,
}: {
  job: Job;
  cv: OriginalCV;
  skills: string[];
  analysis: JobAnalysis;
  version: CVVersion & { doc: CvDoc };
  ideas: number;
  onAgain: () => void;
}) {
  const v = useMemo(() => verifyAnalysis(analysis.data, cv.text, skills), [analysis, cv.text, skills]);
  const original = useMemo(() => scoreCv(v.requirements, v.checks, cv.text), [v, cv.text]);
  const optimized = useMemo(() => scoreCv(v.requirements, v.checks, version.content), [v, version.content]);
  const removed = (version.changes ?? []).filter((c) => c.what.startsWith(REMOVED_PREFIX));
  const edits = (version.changes ?? []).filter((c) => !c.what.startsWith(REMOVED_PREFIX));
  const [busy, setBusy] = useState<"pdf" | "docx" | null>(null);

  async function exportAs(kind: "pdf" | "docx") {
    setBusy(kind);
    try {
      await downloadCv(version.doc, job, kind);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <Card className="border-success/50">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <CheckCircle2 className="size-5 text-success" /> Application prepared
          </h2>
          <Button variant="ghost" onClick={onAgain}>
            <RotateCcw className="size-4" /> Prepare again
          </Button>
        </div>
        <ul className="mt-4 flex flex-col gap-2.5 text-sm">
          <li className="flex items-start justify-between gap-3">
            <span className="flex items-start gap-2">
              <Check className="mt-0.5 size-4 shrink-0 text-success" /> Job analyzed against your CV
            </span>
            <Link href={`/analyzer?job=${job.id}`} className="shrink-0 text-accent underline">
              Full analysis
            </Link>
          </li>
          <li className="flex items-start gap-2">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" />
            <span>
              CV optimized and fact-checked
              {removed.length > 0 ? `: ${removed.length} unsupported item${removed.length > 1 ? "s" : ""} removed automatically` : ": nothing had to be removed"}
            </span>
          </li>
          <li className="flex items-start justify-between gap-3">
            <span className="flex items-start gap-2">
              <FolderGit2 className="mt-0.5 size-4 shrink-0 text-success" />
              {ideas > 0 ? `${ideas} portfolio project idea${ideas > 1 ? "s" : ""} for your missing skills` : "No new project ideas"}
            </span>
            {ideas > 0 && (
              <Link href={`/projects?job=${job.id}`} className="shrink-0 text-accent underline">
                Choose a project
              </Link>
            )}
          </li>
        </ul>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link href={`/tracker/review?job=${job.id}`} className={buttonClass("primary")}>
            <Rocket className="size-4" /> Review &amp; apply
          </Link>
          <Button variant="secondary" onClick={() => exportAs("pdf")} disabled={busy !== null}>
            {busy === "pdf" ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />} CV as PDF
          </Button>
          <Button variant="secondary" onClick={() => exportAs("docx")} disabled={busy !== null}>
            {busy === "docx" ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />} CV as DOCX
          </Button>
        </div>
      </Card>

      <ScoreCard original={original} optimized={optimized} />

      {removed.length > 0 && (
        <Card>
          <CardTitle hint="Claude added these, but they aren't in your CV, confirmed skills or built projects, so the app took them out.">
            Removed automatically
          </CardTitle>
          <ul className="flex flex-col gap-2 text-sm">
            {removed.map((c, i) => (
              <li key={i} className="rounded-xl border border-border p-3">
                <p className="text-muted">{c.what.slice(REMOVED_PREFIX.length)}</p>
                <p className="mt-1 text-xs text-warning">{c.why}</p>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted">
            If one of these is really true, add it to your CV text or confirmed skills on My CV, then click Prepare again.
          </p>
        </Card>
      )}

      {edits.length > 0 && (
        <Card>
          <CardTitle>What Claude changed</CardTitle>
          <ul className="flex flex-col gap-2 text-sm">
            {edits.map((c, i) => (
              <li key={i}>
                <span className="font-medium">{c.what}</span> <span className="text-muted">· {c.why}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <p className="text-xs text-muted">
        <Badge>Tip</Badge> Projects you mark as built on their project page are added to future optimized CVs automatically, under
        Projects.
      </p>
    </div>
  );
}
