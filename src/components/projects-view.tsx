"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import { ArrowLeft, Check, Clock, FolderGit2, Lightbulb, Plus, RotateCcw, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { getDb } from "@/lib/db";
import { verifyAnalysis } from "@/lib/analysis";
import { buildIdeasPrompt, gapSkills, parseIdeasAnswer } from "@/lib/projects";
import type { Job, OriginalCV, Project } from "@/lib/types";
import { Badge, Button, buttonClass, Card, PageHeader } from "./ui";
import { PromptSteps } from "./prompt-steps";

const STATUS_LABEL: Record<Project["status"], string> = {
  suggested: "Idea",
  approved: "Code not generated yet",
  generated: "Code ready",
  committed: "On GitHub",
};

export function ProjectsView() {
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
        <PageHeader title="Project Generator" />
        <Card className="py-10 text-center">
          <p className="font-medium">Upload your CV first</p>
          <p className="mt-1 text-sm text-muted">Project ideas are based on the gaps between a job and your CV.</p>
          <Link href="/cv" className={buttonClass("primary", "mt-4")}>
            Go to My CV
          </Link>
        </Card>
      </>
    );
  }

  if (jobId && ctx.job) return <IdeasWorkspace job={ctx.job} cv={ctx.cv} skills={ctx.skills} />;
  return <Overview notFound={!!jobId && !ctx.job} />;
}

/* ------------------------------------------------------------------ */

function Overview({ notFound }: { notFound: boolean }) {
  const data = useLiveQuery(async () => {
    const db = getDb();
    const projects = (await db.projects.orderBy("createdAt").reverse().toArray()).filter((p) => p.status !== "suggested");
    const jobs = await db.jobs.orderBy("createdAt").reverse().toArray();
    return { projects, jobs, jobById: new Map(jobs.map((j) => [j.id, j])) };
  }, []);
  const [picking, setPicking] = useState(false);

  return (
    <>
      <PageHeader
        title="Project Generator"
        description="Build a personal portfolio project that shows the skills a job asks for. Always presented as a personal project, never as work experience."
        actions={
          <Button onClick={() => setPicking(!picking)}>
            <Lightbulb className="size-4" /> Get project ideas
          </Button>
        }
      />
      {notFound && <p className="mb-4 rounded-xl bg-warning/10 px-4 py-3 text-sm text-warning">That job no longer exists.</p>}

      {(picking || (data && data.projects.length === 0)) && data && (
        <Card className="mb-6">
          <h2 className="text-base font-semibold">Which job is the project for?</h2>
          <p className="mt-1 text-sm text-muted">
            Ideas focus on the skills that job asks for and your CV doesn&apos;t show yet. Analyzing the job first gives better ideas.
          </p>
          {data.jobs.length === 0 ? (
            <Link href="/saved-jobs/new" className={buttonClass("primary", "mt-4")}>
              <Plus className="size-4" /> Add a job first
            </Link>
          ) : (
            <ul className="mt-4 flex flex-col gap-2">
              {data.jobs.map((job) => (
                <li key={job.id}>
                  <Link
                    href={`/projects?job=${job.id}`}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border p-3 transition-colors hover:border-accent"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{job.title}</span>
                      <span className="block truncate text-sm text-muted">{job.company}</span>
                    </span>
                    <Badge tone="accent">Choose</Badge>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {data && data.projects.length > 0 && (
        <ul className="grid gap-4 md:grid-cols-2">
          {data.projects.map((p) => {
            const job = p.jobId ? data.jobById.get(p.jobId) : undefined;
            return (
              <li key={p.id}>
                <Link
                  href={`/projects/view?id=${p.id}`}
                  className="animate-fade-up block h-full rounded-2xl border border-border bg-surface p-5 transition-colors hover:border-accent"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold">{p.title}</p>
                    <Badge tone={p.status === "approved" ? "warning" : "success"}>{STATUS_LABEL[p.status]}</Badge>
                  </div>
                  {p.idea && <p className="mt-2 line-clamp-2 text-sm text-muted">{p.idea.summary}</p>}
                  <p className="mt-3 text-xs text-muted">
                    {job ? `For ${job.title} · ${job.company}` : "Not linked to a job"}
                    {p.files ? ` · ${p.files.length} files` : ""}
                  </p>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */

function IdeasWorkspace({ job, cv, skills }: { job: Job; cv: OriginalCV; skills: string[] }) {
  const router = useRouter();
  const data = useLiveQuery(async () => {
    const db = getDb();
    const analysis = (await db.analyses.where("jobId").equals(job.id).sortBy("createdAt")).at(-1);
    const all = await db.projects.where("jobId").equals(job.id).toArray();
    return {
      analysis,
      ideas: all.filter((p) => p.status === "suggested").sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
      chosen: all.filter((p) => p.status !== "suggested"),
    };
  }, [job.id]);
  const [redo, setRedo] = useState(false);

  const gaps = useMemo(() => {
    if (!data) return [];
    const v = data.analysis ? verifyAnalysis(data.analysis.data, cv.text, skills) : null;
    return gapSkills({
      jobDescription: job.description,
      cvText: cv.text,
      confirmedSkills: skills,
      analysisMissing: v ? [...v.missingTechnicalSkills, ...v.missingKeywords] : undefined,
    }).slice(0, 15);
  }, [data, job.description, cv.text, skills]);

  const prompt = useMemo(
    () =>
      buildIdeasPrompt({
        jobTitle: job.title,
        company: job.company,
        jobDescription: job.description,
        cvText: cv.text,
        confirmedSkills: skills,
        gaps,
      }),
    [job, cv.text, skills, gaps],
  );

  async function saveIdeas(answer: string): Promise<string | null> {
    const r = parseIdeasAnswer(answer);
    if (!r.ok) return r.error;
    const db = getDb();
    const batchId = crypto.randomUUID();
    const now = Date.now();
    await db.transaction("rw", db.projects, async () => {
      await db.projects.where("jobId").equals(job.id).filter((p) => p.status === "suggested").delete();
      await db.projects.bulkPut(
        r.ideas.map((idea, i) => ({
          id: crypto.randomUUID(),
          jobId: job.id,
          batchId,
          title: idea.title,
          status: "suggested" as const,
          idea,
          createdAt: new Date(now + i).toISOString(),
        })),
      );
    });
    setRedo(false);
    return null;
  }

  async function choose(p: Project) {
    const db = getDb();
    const now = new Date().toISOString();
    await db.transaction("rw", db.projects, db.jobs, async () => {
      await db.projects.update(p.id, { status: "approved", updatedAt: now });
      // The other ideas of this batch are no longer needed.
      await db.projects.where("jobId").equals(job.id).filter((x) => x.status === "suggested").delete();
      const current = await db.jobs.get(job.id);
      if (current && ["Saved", "Analyzing", "CV Optimized"].includes(current.status)) {
        await db.jobs.update(job.id, { status: "Project In Progress", updatedAt: now });
      }
    });
    router.push(`/projects/view?id=${p.id}`);
  }

  if (!data) return <div className="h-64 animate-pulse rounded-2xl bg-surface-2" />;
  const showSteps = data.ideas.length === 0 || redo;

  return (
    <>
      <Link href="/projects" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted hover:text-text">
        <ArrowLeft className="size-4" /> All projects
      </Link>
      <PageHeader
        title="Project ideas"
        description={`For ${job.title} · ${job.company}. Personal portfolio projects you build yourself, using free tools only.`}
        actions={
          data.ideas.length > 0 && !redo ? (
            <Button variant="secondary" onClick={() => setRedo(true)}>
              <RotateCcw className="size-4" /> New ideas
            </Button>
          ) : undefined
        }
      />

      <Card className="mb-6">
        <h2 className="text-sm font-semibold">Skills to show</h2>
        <p className="mt-1 text-xs text-muted">
          {data.analysis
            ? "From your AI analysis: skills the job asks for that your CV doesn't show yet."
            : "Detected in the job description and missing from your CV. Analyze the job first for a more precise list."}
        </p>
        {gaps.length ? (
          <ul className="mt-3 flex flex-wrap gap-1.5">
            {gaps.map((g) => (
              <li key={g}>
                <Badge tone="warning">{g}</Badge>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-muted">No gaps found. Ideas will focus on the job&apos;s main technologies.</p>
        )}
        {!data.analysis && (
          <Link href={`/analyzer?job=${job.id}`} className={buttonClass("secondary", "mt-3")}>
            Analyze this job first
          </Link>
        )}
      </Card>

      {data.chosen.length > 0 && (
        <p className="mb-4 rounded-xl bg-accent/10 px-4 py-3 text-sm">
          You already chose a project for this job:{" "}
          {data.chosen.map((c, i) => (
            <span key={c.id}>
              {i > 0 && ", "}
              <Link href={`/projects/view?id=${c.id}`} className="font-medium text-accent underline">
                {c.title}
              </Link>
            </span>
          ))}
        </p>
      )}

      {showSteps && (
        <PromptSteps
          title="GET PROJECT IDEAS"
          description="Claude suggests 3 project ideas that fit this job and your CV. You choose one before any code is written."
          prompt={prompt}
          copyLabel="Copy ideas prompt"
          answerLabel="Claude's ideas answer"
          placeholder={"Paste the whole answer, including the ```json block"}
          checkLabel="Show ideas"
          onCheck={saveIdeas}
          onCancel={data.ideas.length ? () => setRedo(false) : undefined}
        />
      )}

      {!showSteps && (
        <ul className="grid gap-4 lg:grid-cols-3">
          {data.ideas.map((p) => (
            <IdeaCard key={p.id} project={p} onChoose={() => choose(p)} />
          ))}
        </ul>
      )}
    </>
  );
}

function IdeaCard({ project, onChoose }: { project: Project; onChoose: () => void }) {
  const idea = project.idea!;
  return (
    <li className="animate-fade-up flex flex-col rounded-2xl border border-border bg-surface p-5">
      <div className="flex items-start gap-2">
        <FolderGit2 className="mt-0.5 size-5 shrink-0 text-accent" />
        <h3 className="font-semibold">{idea.title}</h3>
      </div>
      <p className="mt-2 text-sm text-muted">{idea.summary}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted">
        <Badge>{idea.difficulty}</Badge>
        <span className="inline-flex items-center gap-1">
          <Clock className="size-3.5" /> about {idea.estimated_days} day{idea.estimated_days > 1 ? "s" : ""}
        </span>
      </div>
      {idea.skills.length > 0 && (
        <>
          <p className="mt-4 text-xs font-medium uppercase tracking-wide text-muted">Shows</p>
          <ul className="mt-1 flex flex-wrap gap-1.5">
            {idea.skills.map((s) => (
              <li key={s}>
                <Badge tone="accent">{s}</Badge>
              </li>
            ))}
          </ul>
        </>
      )}
      {idea.stack.length > 0 && (
        <p className="mt-3 text-xs text-muted">
          <span className="font-medium text-text">Stack:</span> {idea.stack.join(", ")}
        </p>
      )}
      {idea.features.length > 0 && (
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
          {idea.features.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      )}
      {idea.why && <p className="mt-3 text-sm text-muted">{idea.why}</p>}
      <div className="mt-auto flex gap-2 pt-5">
        <Button className="flex-1" onClick={onChoose}>
          <Check className="size-4" /> Choose this project
        </Button>
        <Button
          variant="ghost"
          aria-label={`Discard ${idea.title}`}
          onClick={() => getDb().projects.delete(project.id)}
        >
          <Trash2 className="size-4" />
        </Button>
      </div>
    </li>
  );
}
