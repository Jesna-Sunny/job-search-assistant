"use client";

import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { Briefcase, ExternalLink, Plus, Puzzle, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { getDb } from "@/lib/db";
import { quickMatch } from "@/lib/jobs";
import { APPLICATION_STATUSES, type ApplicationStatus } from "@/lib/types";
import { Badge, buttonClass, Card } from "./ui";
import { MatchPill, StatusSelect } from "./job-bits";

export function useCvContext() {
  return useLiveQuery(async () => {
    const db = getDb();
    const cv = await db.originalCv.get("original");
    const skills = (await db.skills.toArray()).map((s) => s.name);
    return { cvText: cv?.text ?? null, skills };
  }, []);
}

const SOURCE_LABEL = { manual: "Pasted", extension: "Extension", jobtech: "JobTech" } as const;

export function SavedJobsView() {
  const jobs = useLiveQuery(() => getDb().jobs.orderBy("createdAt").reverse().toArray(), []);
  const cv = useCvContext();
  const [filter, setFilter] = useState<ApplicationStatus | "All">("All");
  const [query, setQuery] = useState("");

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (jobs ?? []).filter(
      (j) =>
        (filter === "All" || j.status === filter) &&
        (!q || `${j.title} ${j.company} ${j.location}`.toLowerCase().includes(q)),
    );
  }, [jobs, filter, query]);

  if (!jobs) return <div className="h-64 animate-pulse rounded-2xl bg-surface-2" />;

  if (jobs.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <Card className="flex flex-col items-center py-12 text-center">
          <span className="grid size-12 place-items-center rounded-2xl bg-accent-soft text-accent">
            <Briefcase className="size-6" />
          </span>
          <h2 className="mt-4 text-lg font-semibold">No saved jobs yet</h2>
          <p className="mt-1 max-w-md text-sm text-muted">
            Find a job on LinkedIn, then paste its description here or send it with the Chrome
            extension. You can also save ads straight from the JobTech search.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link href="/saved-jobs/new" className={buttonClass("primary")}>
              <Plus className="size-4" /> Add a job
            </Link>
            <Link href="/find-jobs" className={buttonClass("secondary")}>
              <Search className="size-4" /> Find jobs
            </Link>
          </div>
        </Card>
        <ExtensionHint />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search title, company or location"
          aria-label="Search saved jobs"
          className="min-w-0 flex-1 rounded-xl border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-accent"
        />
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value as ApplicationStatus | "All")}
          aria-label="Filter by status"
          className="rounded-xl border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-accent"
        >
          <option value="All">All statuses ({jobs.length})</option>
          {APPLICATION_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s} ({jobs.filter((j) => j.status === s).length})
            </option>
          ))}
        </select>
      </div>

      {visible.length === 0 && <p className="py-6 text-center text-sm text-muted">No matching jobs.</p>}

      <ul className="flex flex-col gap-3">
        {visible.map((job) => {
          const match = cv?.cvText ? quickMatch(job.description, cv.cvText, cv.skills) : null;
          return (
            <li key={job.id} className="animate-fade-up rounded-2xl border border-border bg-surface p-4 sm:p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <Link href={`/saved-jobs/view?id=${job.id}`} className="group min-w-0">
                  <p className="font-medium group-hover:text-accent">{job.title}</p>
                  <p className="mt-0.5 text-sm text-muted">
                    {[job.company, job.location].filter(Boolean).join(" · ")}
                  </p>
                </Link>
                <StatusSelect id={job.id} status={job.status} />
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <MatchPill match={match} />
                <Badge>{SOURCE_LABEL[job.source]}</Badge>
                <span className="text-xs text-muted">
                  Saved {new Date(job.createdAt).toLocaleDateString()}
                </span>
                {job.jobUrl && (
                  <a
                    href={job.jobUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ml-auto inline-flex items-center gap-1 text-xs text-accent hover:underline"
                  >
                    Job page <ExternalLink className="size-3" />
                  </a>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <ExtensionHint />
    </div>
  );
}

function ExtensionHint() {
  return (
    <Card>
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent">
          <Puzzle className="size-4" />
        </span>
        <div className="text-sm">
          <p className="font-medium">Save jobs from LinkedIn in one click</p>
          <p className="mt-1 text-muted">
            The free Chrome extension reads the job you&apos;re looking at, only when you click
            it, and opens this app with the form already filled in. You check it and press
            Save. Setup steps are in the <code className="text-xs">extension/README.md</code>{" "}
            file in the project.
          </p>
        </div>
      </div>
    </Card>
  );
}
