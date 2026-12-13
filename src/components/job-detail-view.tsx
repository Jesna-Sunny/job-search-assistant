"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import { ArrowLeft, Check, ExternalLink, FolderGit2, Pencil, Rocket, Sparkles, Trash2, Zap } from "lucide-react";
import { useState } from "react";
import { getDb } from "@/lib/db";
import { deleteJob, jobInputSchema, quickMatch } from "@/lib/jobs";
import { isSafeHttpUrl, normalizeJobUrl } from "@/lib/linkedin";
import type { Job } from "@/lib/types";
import { Badge, Button, buttonClass, Card, CardTitle, PageHeader } from "./ui";
import { JobForm } from "./job-form";
import { MatchPill, StatusSelect } from "./job-bits";
import { useCvContext } from "./saved-jobs-view";

export function JobDetailView() {
  const id = useSearchParams().get("id") ?? "";
  const result = useLiveQuery(async () => ({ job: await getDb().jobs.get(id) }), [id]);

  if (!result) return <div className="h-64 animate-pulse rounded-2xl bg-surface-2" />;
  if (!result.job) {
    return (
      <Card className="py-12 text-center">
        <p className="font-medium">Job not found</p>
        <Link href="/saved-jobs" className={buttonClass("secondary", "mt-4")}>
          Back to Saved Jobs
        </Link>
      </Card>
    );
  }
  return <JobDetail job={result.job} />;
}

function JobDetail({ job }: { job: Job }) {
  const router = useRouter();
  const cv = useCvContext();
  const [editing, setEditing] = useState(false);
  const [notes, setNotes] = useState(job.notes);
  const [notesSaved, setNotesSaved] = useState(true);
  const match = cv?.cvText ? quickMatch(job.description, cv.cvText, cv.skills) : null;

  async function saveNotes() {
    await getDb().jobs.update(job.id, { notes: notes.slice(0, 20_000), updatedAt: new Date().toISOString() });
    setNotesSaved(true);
  }

  async function remove() {
    if (!window.confirm(`Delete "${job.title}" at ${job.company}? Its CV versions are deleted too.`)) return;
    await deleteJob(job.id);
    router.push("/saved-jobs");
  }

  return (
    <>
      <Link href="/saved-jobs" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted hover:text-text">
        <ArrowLeft className="size-4" /> Saved Jobs
      </Link>
      <PageHeader
        title={job.title}
        description={[job.company, job.location].filter(Boolean).join(" · ")}
        actions={
          <>
            <StatusSelect id={job.id} status={job.status} />
            {job.jobUrl && isSafeHttpUrl(job.jobUrl) && (
              <a href={job.jobUrl} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary")}>
                <ExternalLink className="size-4" /> Job page
              </a>
            )}
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="flex flex-col gap-6">
          {editing ? (
            <Card>
              <CardTitle>Edit job</CardTitle>
              <JobForm
                initial={{
                  title: job.title,
                  company: job.company,
                  location: job.location,
                  description: job.description,
                  jobUrl: job.jobUrl,
                  applicationUrl: job.applicationUrl,
                }}
                submitLabel="Save changes"
                onCancel={() => setEditing(false)}
                onSubmit={async (values) => {
                  const parsed = jobInputSchema.safeParse(values);
                  if (!parsed.success) {
                    const errs: Record<string, string> = {};
                    for (const i of parsed.error.issues) errs[String(i.path[0])] ??= i.message;
                    return errs;
                  }
                  const jobUrl = parsed.data.jobUrl ? normalizeJobUrl(parsed.data.jobUrl) : "";
                  await getDb().jobs.update(job.id, {
                    ...parsed.data,
                    jobUrl,
                    applicationUrl: parsed.data.applicationUrl || jobUrl,
                    updatedAt: new Date().toISOString(),
                  });
                  setEditing(false);
                }}
              />
            </Card>
          ) : (
            <Card>
              <div className="mb-4 flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold tracking-tight">Job description</h2>
                <Button variant="ghost" onClick={() => setEditing(true)}>
                  <Pencil className="size-4" /> Edit
                </Button>
              </div>
              <div className="max-h-[32rem] overflow-auto whitespace-pre-wrap text-sm leading-relaxed">
                {job.description}
              </div>
            </Card>
          )}
        </div>

        <div className="flex flex-col gap-6">
          <Card>
            <CardTitle hint="Known skills from the job description found in your CV or confirmed skills. Computed in the app, no AI.">
              Quick keyword match
            </CardTitle>
            <MatchPill match={match} />
            {match && match.jobSkills.length > 0 && (
              <div className="mt-4 flex flex-col gap-3">
                {match.matched.length > 0 && (
                  <div>
                    <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted">In your CV</p>
                    <div className="flex flex-wrap gap-1.5">
                      {match.matched.map((s) => (
                        <span key={s} className="inline-flex items-center gap-1 rounded-full bg-success/10 px-2.5 py-0.5 text-xs text-success">
                          <Check className="size-3" /> {s}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                {match.missing.length > 0 && (
                  <div>
                    <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted">Not in your CV</p>
                    <div className="flex flex-wrap gap-1.5">
                      {match.missing.map((s) => (
                        <span key={s} className="rounded-full bg-surface-2 px-2.5 py-0.5 text-xs text-muted">
                          {s}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
            {!cv?.cvText && (
              <Link href="/cv" className={buttonClass("secondary", "mt-4")}>
                Upload your CV
              </Link>
            )}
            <Link href={`/prepare?job=${job.id}`} className={buttonClass("primary", "mt-5 w-full")}>
              <Zap className="size-4" /> Prepare with one prompt
            </Link>
            <Link href={`/analyzer?job=${job.id}`} className={buttonClass("secondary", "mt-2 w-full")}>
              <Sparkles className="size-4" /> Step by step: analyze
            </Link>
            <Link href={`/projects?job=${job.id}`} className={buttonClass("secondary", "mt-2 w-full")}>
              <FolderGit2 className="size-4" /> Project ideas
            </Link>
            <Link href={`/tracker/review?job=${job.id}`} className={buttonClass("secondary", "mt-2 w-full")}>
              <Rocket className="size-4" /> Review &amp; apply
            </Link>
          </Card>

          <Card>
            <CardTitle>Details</CardTitle>
            <dl className="flex flex-col gap-2 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Source</dt>
                <dd><Badge>{job.source === "jobtech" ? "JobTech" : job.source === "extension" ? "Extension" : "Pasted"}</Badge></dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Saved</dt>
                <dd>{new Date(job.createdAt).toLocaleDateString()}</dd>
              </div>
              {job.appliedAt && (
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">Applied</dt>
                  <dd>{new Date(job.appliedAt).toLocaleDateString()}</dd>
                </div>
              )}
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Application</dt>
                <dd className="min-w-0 truncate">
                  {job.applicationUrl && isSafeHttpUrl(job.applicationUrl) ? (
                    <a href={job.applicationUrl} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">
                      {new URL(job.applicationUrl).hostname}
                    </a>
                  ) : (
                    <span className="text-muted">Not set</span>
                  )}
                </dd>
              </div>
            </dl>
          </Card>

          <Card>
            <CardTitle>Notes</CardTitle>
            <textarea
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                setNotesSaved(false);
              }}
              onBlur={saveNotes}
              rows={5}
              maxLength={20_000}
              placeholder="Contacts, deadlines, thoughts…"
              aria-label="Notes"
              className="w-full resize-y rounded-xl border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-accent"
            />
            <p className="mt-1 text-xs text-muted">{notesSaved ? "Saved" : "Saves when you click outside the box"}</p>
          </Card>

          <Button variant="danger" onClick={remove}>
            <Trash2 className="size-4" /> Delete job
          </Button>
        </div>
      </div>
    </>
  );
}
