"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Circle,
  Download,
  ExternalLink,
  FileText,
  FolderGit2,
  Loader2,
  Rocket,
  Sparkles,
} from "lucide-react";
import { useMemo, useState } from "react";
import { getDb } from "@/lib/db";
import { verifyAnalysis } from "@/lib/analysis";
import { scoreCv } from "@/lib/scoring";
import { setJobStatus } from "@/lib/jobs";
import { applyUrl } from "@/lib/tracker";
import { downloadBlob, downloadCv } from "@/lib/export/download";
import type { CvDoc } from "@/lib/optimize";
import { SUBMITTED_STATUSES, type Job } from "@/lib/types";
import { Badge, Button, buttonClass, Card, CardTitle, PageHeader } from "./ui";
import { ScoreCard } from "./score-card";
import { CvPreview } from "./cv-preview";

const MANUAL_CHECKS = [
  "I've read the whole job description, and I meet the must-have requirements or can explain the gaps.",
  "I've opened the CV file I'll upload and checked my name, contact details and that every line is true.",
  "I've prepared anything else the application asks for (cover letter, references, portfolio or GitHub link).",
];

export function ReviewView() {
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
      projects: (await db.projects.where("jobId").equals(jobId).toArray()).filter((p) => p.status !== "suggested"),
    };
  }, [jobId]);

  const [checks, setChecks] = useState<boolean[]>(MANUAL_CHECKS.map(() => false));
  const [busy, setBusy] = useState<string | null>(null);
  const [opened, setOpened] = useState(false);
  const [showCv, setShowCv] = useState(false);

  const scores = useMemo(() => {
    if (!data?.job || !data.analysis || !data.cv) return null;
    const v = verifyAnalysis(data.analysis.data, data.cv.text, data.skills ?? []);
    return {
      original: scoreCv(v.requirements, v.checks, data.cv.text),
      optimized: data.version ? scoreCv(v.requirements, v.checks, data.version.content) : undefined,
    };
  }, [data]);

  if (!data) return <div className="h-64 animate-pulse rounded-2xl bg-surface-2" />;
  const { job } = data;
  if (!job) {
    return (
      <Card className="py-10 text-center">
        <p className="font-medium">Job not found</p>
        <Link href="/tracker" className="mt-3 inline-block text-sm text-accent underline">
          Back to the tracker
        </Link>
      </Card>
    );
  }

  const url = applyUrl(job);
  const doc = data.version?.doc as CvDoc | undefined;
  const submitted = SUBMITTED_STATUSES.includes(job.status);
  const allChecked = checks.every(Boolean);
  const preparing = !submitted && job.status !== "Ready to Apply";

  async function exportCv(kind: "pdf" | "docx") {
    if (!doc) return;
    setBusy(kind);
    try {
      await downloadCv(doc, job!, kind);
    } finally {
      setBusy(null);
    }
  }

  async function markApplied() {
    if (!window.confirm(`Mark "${job!.title}" at ${job!.company} as Applied?\n\nOnly do this if you have submitted the application on the employer's site.`)) return;
    await setJobStatus(job!.id, "Applied");
    setOpened(false);
  }

  return (
    <>
      <Link href="/tracker" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted hover:text-text">
        <ArrowLeft className="size-4" /> Application Tracker
      </Link>
      <PageHeader
        title="Final application review"
        description={`${job.title} · ${job.company}${job.location ? ` · ${job.location}` : ""}`}
        actions={<Badge tone={submitted ? "success" : "accent"}>{job.status}</Badge>}
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="flex flex-col gap-6">
          <Card>
            <CardTitle hint="Everything the app prepared for this application.">Checklist</CardTitle>
            <ul className="flex flex-col gap-3 text-sm">
              <Step done label="Job description saved">
                <Link href={`/saved-jobs/view?id=${job.id}`} className="text-accent underline">
                  View job
                </Link>
              </Step>
              <Step done={!!data.analysis} label={data.analysis ? "Job analyzed against your CV" : "Job not analyzed yet"}>
                <Link href={`/analyzer?job=${job.id}`} className="text-accent underline">
                  {data.analysis ? "Open analysis" : "Analyze now"}
                </Link>
              </Step>
              <Step
                done={!!doc}
                label={doc ? `Optimized CV ready (${new Date(data.version!.createdAt).toLocaleDateString()})` : "No optimized CV for this job"}
                warn={!doc}
              >
                <Link href={`/analyzer?job=${job.id}#optimize`} className="text-accent underline">
                  {doc ? "Open" : "Optimize CV"}
                </Link>
              </Step>
              <Step
                done={data.projects.length > 0}
                optional
                label={
                  data.projects.length
                    ? `Portfolio project: ${data.projects.map((p) => p.title).join(", ")}`
                    : "Portfolio project (optional)"
                }
              >
                <Link href={`/projects?job=${job.id}`} className="text-accent underline">
                  {data.projects.length ? "Open" : "Get ideas"}
                </Link>
              </Step>
            </ul>
          </Card>

          {scores && <ScoreCard original={scores.original} optimized={scores.optimized} />}

          <Card>
            <CardTitle hint="Upload this file on the employer's application page.">CV to send</CardTitle>
            {doc ? (
              <>
                <div className="flex flex-wrap gap-2">
                  <Button variant="secondary" onClick={() => exportCv("pdf")} disabled={busy !== null}>
                    {busy === "pdf" ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />} PDF
                  </Button>
                  <Button variant="secondary" onClick={() => exportCv("docx")} disabled={busy !== null}>
                    {busy === "docx" ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />} DOCX
                  </Button>
                  <Button variant="ghost" onClick={() => setShowCv(!showCv)}>
                    <FileText className="size-4" /> {showCv ? "Hide CV" : "Preview CV"}
                  </Button>
                </div>
                {showCv && (
                  <div className="mt-4">
                    <CvPreview cv={doc} />
                  </div>
                )}
              </>
            ) : data.cv ? (
              <>
                <p className="flex items-start gap-2 text-sm text-warning">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                  There&apos;s no optimized CV for this job. You can still send your original CV.
                </p>
                <Button
                  variant="secondary"
                  className="mt-3"
                  onClick={() => downloadBlob(data.cv!.file, data.cv!.fileName)}
                >
                  <Download className="size-4" /> Original CV ({data.cv.fileName})
                </Button>
              </>
            ) : (
              <p className="text-sm text-muted">
                No CV uploaded.{" "}
                <Link href="/cv" className="text-accent underline">
                  Upload your CV
                </Link>
              </p>
            )}
          </Card>

          {data.projects.some((p) => p.repoUrl) && (
            <Card>
              <CardTitle hint="Personal portfolio projects. Link them under Projects, not as work experience.">Project links</CardTitle>
              <ul className="flex flex-col gap-2 text-sm">
                {data.projects
                  .filter((p) => p.repoUrl)
                  .map((p) => (
                    <li key={p.id} className="flex items-center gap-2">
                      <FolderGit2 className="size-4 text-accent" />
                      <a href={p.repoUrl} target="_blank" rel="noopener noreferrer" className="text-accent underline">
                        {p.repoUrl}
                      </a>
                    </li>
                  ))}
              </ul>
            </Card>
          )}

          <Timeline job={job} />
        </div>

        {/* Apply panel */}
        <div className="flex flex-col gap-6">
          <Card className="h-fit border-accent/40 lg:sticky lg:top-6">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <Rocket className="size-5 text-accent" /> Apply
            </h2>
            {!submitted && (
              <ul className="mt-4 flex flex-col gap-2.5 text-sm">
                {MANUAL_CHECKS.map((c, i) => (
                  <li key={c}>
                    <label className="flex items-start gap-2">
                      <input
                        type="checkbox"
                        checked={checks[i]}
                        onChange={(e) => setChecks(checks.map((x, j) => (j === i ? e.target.checked : x)))}
                        className="mt-1"
                      />
                      <span>{c}</span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
            {preparing && (
              <Button
                variant="secondary"
                className="mt-4 w-full"
                disabled={!allChecked}
                onClick={() => setJobStatus(job.id, "Ready to Apply")}
              >
                <CheckCircle2 className="size-4" /> Mark as Ready to Apply
              </Button>
            )}
            {url ? (
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setOpened(true)}
                className={buttonClass("primary", "mt-3 w-full py-3 text-base")}
              >
                <ExternalLink className="size-5" /> OPEN APPLICATION
              </a>
            ) : (
              <p className="mt-4 text-sm text-warning">
                This job has no link.{" "}
                <Link href={`/saved-jobs/view?id=${job.id}`} className="underline">
                  Add the application link
                </Link>
              </p>
            )}
            <p className="mt-3 text-xs text-muted">
              Opens the employer&apos;s page in a new tab{url ? ` (${new URL(url).hostname})` : ""}. You fill in and submit the
              application yourself; this app never submits anything for you.
            </p>
            {opened && !submitted && (
              <div className="mt-4 rounded-xl bg-accent/10 p-3 text-sm">
                <p className="font-medium">Did you submit the application?</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button onClick={markApplied}>Yes, I submitted it</Button>
                  <Button variant="ghost" onClick={() => setOpened(false)}>
                    Not yet
                  </Button>
                </div>
              </div>
            )}
            {submitted && (
              <p className="mt-4 flex items-start gap-2 rounded-xl bg-success/10 px-3 py-2 text-sm text-success">
                <Sparkles className="mt-0.5 size-4 shrink-0" />
                {job.appliedAt ? `Applied on ${new Date(job.appliedAt).toLocaleDateString()}.` : `Status: ${job.status}.`} Track replies in the
                tracker.
              </p>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}

function Step({
  done,
  label,
  optional,
  warn,
  children,
}: {
  done: boolean;
  label: string;
  optional?: boolean;
  warn?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <li className="flex items-start justify-between gap-3">
      <span className="flex items-start gap-2">
        {done ? (
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" />
        ) : warn ? (
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
        ) : (
          <Circle className="mt-0.5 size-4 shrink-0 text-muted" />
        )}
        <span className={done || !optional ? "" : "text-muted"}>{label}</span>
      </span>
      <span className="shrink-0">{children}</span>
    </li>
  );
}

function Timeline({ job }: { job: Job }) {
  const history = job.statusHistory?.length ? job.statusHistory : [{ status: job.status, at: job.updatedAt }];
  return (
    <Card>
      <CardTitle>Timeline</CardTitle>
      <ol className="relative ml-2 border-l border-border">
        {[...history].reverse().map((h, i) => (
          <li key={`${h.at}-${i}`} className="mb-3 ml-4 text-sm last:mb-0">
            <span className="absolute -left-1.5 mt-1.5 size-3 rounded-full border-2 border-surface bg-accent" />
            <p className="font-medium">{h.status}</p>
            <p className="text-xs text-muted">{new Date(h.at).toLocaleString()}</p>
          </li>
        ))}
      </ol>
    </Card>
  );
}
