"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ClipboardCopy,
  ExternalLink,
  FolderGit2,
  Loader2,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useMemo, useState } from "react";
import clsx from "clsx";
import { getDb } from "@/lib/db";
import {
  buildAnalysisPrompt,
  parseAnalysisAnswer,
  verifyAnalysis,
  type VerifiedAnalysis,
} from "@/lib/analysis";
import { findSkillDef } from "@/lib/skills";
import type { Job, JobAnalysis, OriginalCV } from "@/lib/types";
import { Badge, Button, buttonClass, Card, CardTitle, PageHeader } from "./ui";
import { OptimizeSection } from "./optimize-section";

export function AnalyzerView() {
  const jobId = useSearchParams().get("job");
  const ctx = useLiveQuery(async () => {
    const db = getDb();
    return {
      cv: await db.originalCv.get("original"),
      skills: (await db.skills.toArray()).map((s) => s.name),
      job: jobId ? await db.jobs.get(jobId) : undefined,
    };
  }, [jobId]);

  if (!ctx) return <div className="h-64 animate-pulse rounded-2xl bg-surface-2" />;

  if (!ctx.cv) {
    return (
      <>
        <PageHeader title="AI CV Analyzer" />
        <Card className="py-10 text-center">
          <p className="font-medium">Upload your CV first</p>
          <p className="mt-1 text-sm text-muted">The analysis compares each job with your CV.</p>
          <Link href="/cv" className={buttonClass("primary", "mt-4")}>
            Go to My CV
          </Link>
        </Card>
      </>
    );
  }

  if (!jobId || !ctx.job) return <JobPicker notFound={!!jobId && !ctx.job} />;
  return <Workspace job={ctx.job} cv={ctx.cv} skills={ctx.skills} />;
}

function JobPicker({ notFound }: { notFound: boolean }) {
  const data = useLiveQuery(async () => {
    const db = getDb();
    const jobs = await db.jobs.orderBy("createdAt").reverse().toArray();
    const analyzed = new Set((await db.analyses.toArray()).map((a) => a.jobId));
    return { jobs, analyzed };
  }, []);

  return (
    <>
      <PageHeader
        title="AI CV Analyzer"
        description="Pick a saved job. The app prepares a prompt for your Claude chat, then checks Claude's answer against your real CV."
      />
      {notFound && (
        <p className="mb-4 rounded-xl bg-warning/10 px-4 py-3 text-sm text-warning">That job no longer exists.</p>
      )}
      {data && data.jobs.length === 0 ? (
        <Card className="py-10 text-center">
          <p className="font-medium">No saved jobs yet</p>
          <Link href="/saved-jobs/new" className={buttonClass("primary", "mt-4")}>
            <Plus className="size-4" /> Add a job
          </Link>
        </Card>
      ) : (
        <ul className="flex flex-col gap-3">
          {data?.jobs.map((job) => (
            <li key={job.id}>
              <Link
                href={`/analyzer?job=${job.id}`}
                className="animate-fade-up flex items-center justify-between gap-3 rounded-2xl border border-border bg-surface p-4 transition-colors hover:border-accent"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium">{job.title}</p>
                  <p className="truncate text-sm text-muted">{[job.company, job.location].filter(Boolean).join(" · ")}</p>
                </div>
                {data.analyzed.has(job.id) ? <Badge tone="success">Analyzed</Badge> : <Badge tone="accent">Analyze</Badge>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function Workspace({ job, cv, skills }: { job: Job; cv: OriginalCV; skills: string[] }) {
  const latest = useLiveQuery(
    async () => ({
      analysis: (await getDb().analyses.where("jobId").equals(job.id).sortBy("createdAt")).at(-1),
    }),
    [job.id],
  );
  const [redo, setRedo] = useState(false);

  const showSteps = latest && (!latest.analysis || redo);

  return (
    <>
      <Link
        href={`/saved-jobs/view?id=${job.id}`}
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted hover:text-text"
      >
        <ArrowLeft className="size-4" /> {job.title}
      </Link>
      <PageHeader
        title="AI job analysis"
        description={`${job.title} · ${job.company}. The app checks every claim against your CV, so nothing is invented.`}
        actions={
          latest?.analysis && !redo ? (
            <Button variant="secondary" onClick={() => setRedo(true)}>
              <RotateCcw className="size-4" /> Analyze again
            </Button>
          ) : undefined
        }
      />
      {!latest && <div className="h-64 animate-pulse rounded-2xl bg-surface-2" />}
      {showSteps && (
        <Steps job={job} cv={cv} skills={skills} onDone={() => setRedo(false)} onCancel={latest.analysis ? () => setRedo(false) : undefined} />
      )}
      {latest?.analysis && !redo && <Results job={job} analysis={latest.analysis} cv={cv} skills={skills} />}
    </>
  );
}

function Steps({
  job,
  cv,
  skills,
  onDone,
  onCancel,
}: {
  job: Job;
  cv: OriginalCV;
  skills: string[];
  onDone: () => void;
  onCancel?: () => void;
}) {
  const prompt = useMemo(
    () =>
      buildAnalysisPrompt({
        jobTitle: job.title,
        company: job.company,
        jobDescription: job.description,
        cvText: cv.text,
        confirmedSkills: skills,
      }),
    [job, cv.text, skills],
  );
  const [copied, setCopied] = useState(false);
  const [showPrompt, setShowPrompt] = useState(false);
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setShowPrompt(true); // clipboard blocked: let the user copy by hand
    }
  }

  async function check() {
    setError(null);
    setBusy(true);
    try {
      const res = parseAnalysisAnswer(answer);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      const db = getDb();
      const record: JobAnalysis = {
        id: crypto.randomUUID(),
        jobId: job.id,
        data: res.data,
        cvText: cv.text,
        createdAt: new Date().toISOString(),
      };
      await db.transaction("rw", db.analyses, db.jobs, async () => {
        await db.analyses.put(record);
        const current = await db.jobs.get(job.id);
        if (current?.status === "Saved") {
          await db.jobs.update(job.id, { status: "Analyzing", updatedAt: record.createdAt });
        }
      });
      setAnswer("");
      onDone();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <StepTitle n={1}>Copy the prompt into Claude</StepTitle>
        <p className="text-sm text-muted">
          It contains this job description, your CV, your confirmed skills and strict rules: no
          invented skills, and every match must quote your CV.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button onClick={copy}>
            {copied ? <Check className="size-4" /> : <ClipboardCopy className="size-4" />}
            {copied ? "Copied" : "Copy AI prompt"}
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
            aria-label="AI prompt"
            className="mt-4 h-72 w-full resize-y rounded-xl border border-border bg-surface-2 p-3 font-mono text-xs"
          />
        )}
        <p className="mt-4 flex items-start gap-2 text-xs text-muted">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" />
          You paste this into your own Claude account. The app itself sends your CV nowhere.
          Start a new chat for each job.
        </p>
      </Card>

      <Card>
        <StepTitle n={2}>Paste Claude&apos;s answer</StepTitle>
        <textarea
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          rows={10}
          placeholder={'Paste the whole answer here, including the ```json block'}
          aria-label="Claude's answer"
          className="w-full resize-y rounded-xl border border-border bg-surface px-3 py-2 font-mono text-xs outline-none focus:border-accent"
        />
        {error && (
          <p role="alert" className="mt-3 rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger">
            {error}
          </p>
        )}
        <div className="mt-3 flex gap-2">
          <Button onClick={check} disabled={!answer.trim() || busy}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
            Check answer
          </Button>
          {onCancel && (
            <Button variant="ghost" onClick={onCancel}>
              Cancel
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}

function StepTitle({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <div className="mb-3 flex items-center gap-3">
      <span className="gradient-bg grid size-7 place-items-center rounded-full text-sm font-semibold text-white">{n}</span>
      <h2 className="text-base font-semibold tracking-tight">{children}</h2>
    </div>
  );
}

function Chips({ items, tone = "neutral" }: { items: string[]; tone?: "neutral" | "warning" }) {
  if (!items.length) return <p className="text-sm text-muted">None listed</p>;
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((i) => (
        <span
          key={i}
          className={clsx(
            "rounded-full px-2.5 py-0.5 text-sm",
            tone === "warning" ? "bg-warning/10 text-warning" : "bg-surface-2",
          )}
        >
          {i}
        </span>
      ))}
    </div>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-sm font-medium">{title}</p>
      {hint && <p className="mb-2 text-xs text-muted">{hint}</p>}
      <div className={hint ? "" : "mt-2"}>{children}</div>
    </div>
  );
}

function Results({ job, analysis, cv, skills }: { job: Job; analysis: JobAnalysis; cv: OriginalCV; skills: string[] }) {
  const v: VerifiedAnalysis = useMemo(() => verifyAnalysis(analysis.data, cv.text, skills), [analysis, cv.text, skills]);
  const r = v.requirements;
  const stale = analysis.cvText !== cv.text;
  const verified = v.matching.filter((m) => m.status !== "unverified");
  const unverified = v.matching.filter((m) => m.status === "unverified");
  const confirmedLower = new Set(skills.map((s) => s.toLowerCase()));

  async function confirmSkill(name: string) {
    if (!window.confirm(`Add "${name}" to your confirmed skills?\n\nOnly do this if you really have this skill and could talk about it in an interview.`)) return;
    const canonical = findSkillDef(name)?.name ?? name.slice(0, 60);
    await getDb().skills.put({ name: canonical, source: "user", addedAt: new Date().toISOString() });
  }

  return (
    <div className="flex flex-col gap-6">
      {stale && (
        <p className="flex items-start gap-2 rounded-xl bg-warning/10 px-4 py-3 text-sm text-warning">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          Your CV changed after this analysis. Click &quot;Analyze again&quot; for up-to-date results.
        </p>
      )}

      {!stale && (
        <a href="#optimize" className={buttonClass("primary", "self-start")}>
          <Sparkles className="size-4" /> Match score and OPTIMIZE MY CV
        </a>
      )}

      <Card>
        <CardTitle hint="What the job asks for, as read by Claude.">Job requirements</CardTitle>
        <div className="grid gap-5 sm:grid-cols-2">
          <Section title="Required skills"><Chips items={r.required_skills} /></Section>
          <Section title="Preferred skills"><Chips items={r.preferred_skills} /></Section>
          <Section title="Programming languages"><Chips items={r.programming_languages} /></Section>
          <Section title="Frameworks"><Chips items={r.frameworks} /></Section>
          <Section title="Tools and technologies"><Chips items={r.tools} /></Section>
          <Section title="Important keywords"><Chips items={r.keywords} /></Section>
          <Section title="Education"><BulletList items={r.education} /></Section>
          <Section title="Experience"><BulletList items={r.experience} /></Section>
        </div>
        <div className="mt-5">
          <Section title="Responsibilities"><BulletList items={r.responsibilities} /></Section>
        </div>
      </Card>

      <Card>
        <CardTitle hint="Each match was checked against your CV text by the app.">Matching skills ({verified.length})</CardTitle>
        {verified.length === 0 ? (
          <p className="text-sm text-muted">No verified matches.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {verified.map((m) => (
              <li key={m.skill} className="rounded-xl border border-border p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Check className="size-4 text-success" />
                  <span className="font-medium">{m.skill}</span>
                  <Badge tone="success">{m.status === "quoted" ? "Found in CV" : "Confirmed skill"}</Badge>
                </div>
                {m.evidence && m.status === "quoted" && (
                  <p className="mt-1.5 pl-6 text-sm italic text-muted">&ldquo;{m.evidence}&rdquo;</p>
                )}
              </li>
            ))}
          </ul>
        )}
        {unverified.length > 0 && (
          <div className="mt-4 rounded-xl bg-warning/10 p-3 text-sm text-warning">
            <p className="flex items-center gap-2 font-medium">
              <AlertTriangle className="size-4" /> Claude listed these as matches, but they aren&apos;t in your CV
            </p>
            <p className="mt-1">Not counted as matches: {unverified.map((m) => m.skill).join(", ")}.</p>
          </div>
        )}
        {v.missingButFound.length > 0 && (
          <div className="mt-4 rounded-xl bg-success/10 p-3 text-sm text-success">
            <p className="font-medium">Good news, corrected by the app</p>
            <p className="mt-1">
              Claude said these were missing, but they are in your CV or confirmed skills: {v.missingButFound.join(", ")}.
            </p>
          </div>
        )}
      </Card>

      <Card>
        <CardTitle hint="Only confirm a skill if you really have it. Learning gaps are what the Project Generator (Phase 5) is for.">
          Gaps
        </CardTitle>
        <div className="flex flex-col gap-5">
          <Section title="Missing technical skills">
            {v.missingTechnicalSkills.length === 0 ? (
              <p className="text-sm text-muted">None listed</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {v.missingTechnicalSkills.map((s) =>
                  confirmedLower.has((findSkillDef(s)?.name ?? s).toLowerCase()) ? null : (
                    <button
                      key={s}
                      onClick={() => confirmSkill(s)}
                      title="I really have this skill: add it to my confirmed skills"
                      className="inline-flex items-center gap-1 rounded-full bg-warning/10 px-2.5 py-0.5 text-sm text-warning hover:bg-warning/20"
                    >
                      {s} <Plus className="size-3.5" />
                    </button>
                  ),
                )}
              </div>
            )}
          </Section>
          <Section title="Missing keywords"><Chips items={v.missingKeywords} tone="warning" /></Section>
          <Section title="Missing qualifications"><BulletList items={v.missingQualifications} /></Section>
        </div>
        {v.missingTechnicalSkills.length > 0 && (
          <Link href={`/projects?job=${job.id}`} className={buttonClass("secondary", "mt-5")}>
            <FolderGit2 className="size-4" /> Build a portfolio project for these gaps
          </Link>
        )}
      </Card>

      <Card>
        <CardTitle hint="Placeholders like [number] mean: fill in a real detail, or leave it out.">
          Weak descriptions in your CV
        </CardTitle>
        {v.weakDescriptions.length === 0 ? (
          <p className="text-sm text-muted">None listed</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {v.weakDescriptions.map((w, i) => (
              <li key={i} className="rounded-xl border border-border p-4 text-sm">
                <p className="italic text-muted">&ldquo;{w.cvText}&rdquo;</p>
                {!w.found && (
                  <p className="mt-1 text-xs text-warning">This exact text wasn&apos;t found in your CV. Check it.</p>
                )}
                <p className="mt-2"><span className="font-medium">Issue:</span> {w.issue}</p>
                <p className="mt-1"><span className="font-medium">Suggestion:</span> {w.suggestion}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardTitle>Missing relevant achievements</CardTitle>
          <BulletList items={v.missingAchievements} />
        </Card>
        <Card>
          <CardTitle>Improvement opportunities</CardTitle>
          <BulletList items={v.improvementOpportunities} />
        </Card>
      </div>

      <p className="text-xs text-muted">Analyzed {new Date(analysis.createdAt).toLocaleString()}.</p>

      {stale ? (
        <Card>
          <p className="text-sm text-muted">
            Analyze the job again with your current CV to see the match score and optimize your CV.
          </p>
        </Card>
      ) : (
        <OptimizeSection job={job} cv={cv} skills={skills} analysis={v} />
      )}
    </div>
  );
}

function BulletList({ items }: { items: string[] }) {
  if (!items.length) return <p className="text-sm text-muted">None listed</p>;
  return (
    <ul className="list-disc space-y-1 pl-5 text-sm">
      {items.map((i) => (
        <li key={i}>{i}</li>
      ))}
    </ul>
  );
}
