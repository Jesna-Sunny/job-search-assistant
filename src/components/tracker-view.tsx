"use client";

import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { BellRing, Briefcase, CalendarCheck, ClipboardCheck, ExternalLink, Plus, Search, Send, TrendingUp } from "lucide-react";
import { useMemo, useState } from "react";
import clsx from "clsx";
import { getDb } from "@/lib/db";
import { applyUrl, BOARD_COLUMNS, daysBetween, matchesSearch, needsFollowUp, statusSince, trackerStats } from "@/lib/tracker";
import type { Job } from "@/lib/types";
import { Badge, buttonClass, PageHeader, StatCard } from "./ui";
import { StatusSelect } from "./job-bits";

const PREPARING = new Set(["Saved", "Analyzing", "CV Optimized", "Project In Progress", "Ready to Apply"]);

export function TrackerView() {
  // "now" is read with the data, in the browser only (never while pre-rendering).
  const data = useLiveQuery(async () => ({ jobs: (await getDb().jobs.toArray()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), now: new Date() }), []);
  const jobs = data?.jobs;
  const now = data?.now;
  const [q, setQ] = useState("");

  const stats = useMemo(() => (jobs && now ? trackerStats(jobs, now) : null), [jobs, now]);
  const visible = useMemo(() => (jobs ?? []).filter((j) => matchesSearch(j, q)), [jobs, q]);

  return (
    <>
      <PageHeader
        title="Application Tracker"
        description="Every application from saved to offer. You always submit applications yourself; the app only keeps track."
        actions={
          <Link href="/saved-jobs/new" className={buttonClass("secondary")}>
            <Plus className="size-4" /> Add job
          </Link>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard label="Ready to apply" value={stats?.byStatus["Ready to Apply"]} icon={ClipboardCheck} />
        <StatCard label="Applications submitted" value={stats?.submitted} icon={Send} />
        <StatCard label="Interviews" value={stats?.byStatus.Interview} icon={CalendarCheck} />
        <StatCard
          label="Response rate"
          value={stats ? (stats.responseRate === null ? "–" : `${stats.responseRate}%`) : undefined}
          icon={TrendingUp}
        />
        <StatCard label="Follow-ups due" value={stats?.followUps} icon={BellRing} />
      </div>

      {!jobs ? (
        <div className="h-64 animate-pulse rounded-2xl bg-surface-2" />
      ) : jobs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-10 text-center">
          <Briefcase className="mx-auto size-8 text-muted" />
          <p className="mt-3 font-medium">No applications yet</p>
          <p className="mt-1 text-sm text-muted">Save a job to start tracking it.</p>
          <Link href="/find-jobs" className={buttonClass("primary", "mt-4")}>
            Find jobs
          </Link>
        </div>
      ) : (
        <>
          <label className="mb-4 flex max-w-sm items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2 focus-within:border-accent">
            <Search className="size-4 text-muted" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search title, company or notes"
              aria-label="Search applications"
              className="w-full bg-transparent text-sm outline-none"
            />
          </label>
          <div className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-4 sm:mx-0 sm:px-0" aria-label="Application board">
            {BOARD_COLUMNS.map((col) => {
              const items = visible.filter((j) => col.statuses.includes(j.status));
              return (
                <section
                  key={col.title}
                  aria-label={col.title}
                  className="flex w-[85vw] shrink-0 snap-start flex-col rounded-2xl bg-surface-2 p-3 sm:w-72"
                >
                  <h2 className="mb-3 flex items-center justify-between px-1 text-sm font-semibold">
                    {col.title}
                    <span className="rounded-full bg-surface px-2 py-0.5 text-xs tabular-nums text-muted">{items.length}</span>
                  </h2>
                  <ul className="flex flex-col gap-2">
                    {items.map((job) => (
                      <TrackerCard key={job.id} job={job} now={now!} showStatus={col.statuses.length > 1} />
                    ))}
                    {items.length === 0 && <li className="px-1 py-4 text-center text-xs text-muted">Nothing here</li>}
                  </ul>
                </section>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}

function TrackerCard({ job, now, showStatus }: { job: Job; now: Date; showStatus: boolean }) {
  const since = statusSince(job);
  const days = Math.max(0, daysBetween(since, now));
  const followUp = needsFollowUp(job, now);
  const url = applyUrl(job);

  return (
    <li className="animate-fade-up rounded-xl border border-border bg-surface p-3">
      <Link href={`/saved-jobs/view?id=${job.id}`} className="block font-medium leading-snug hover:text-accent">
        {job.title}
      </Link>
      <p className="mt-0.5 truncate text-sm text-muted">{[job.company, job.location].filter(Boolean).join(" · ")}</p>
      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
        {showStatus && <Badge tone="accent">{job.status}</Badge>}
        {followUp && <Badge tone="warning">Follow up?</Badge>}
        <span className="text-muted">
          {job.status === "Applied" && job.appliedAt
            ? `Applied ${days === 0 ? "today" : `${days} day${days > 1 ? "s" : ""} ago`}`
            : days === 0
              ? "Since today"
              : `For ${days} day${days > 1 ? "s" : ""}`}
        </span>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <StatusSelect id={job.id} status={job.status} />
        {PREPARING.has(job.status) ? (
          <Link
            href={`/tracker/review?job=${job.id}`}
            className={clsx(buttonClass(job.status === "Ready to Apply" ? "primary" : "secondary"), "!px-2.5 !py-1.5 text-xs")}
          >
            Review &amp; apply
          </Link>
        ) : (
          url && (
            <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-accent">
              Job page <ExternalLink className="size-3" />
            </a>
          )
        )}
      </div>
    </li>
  );
}
