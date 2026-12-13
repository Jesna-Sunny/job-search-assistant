"use client";

import { useLiveQuery } from "dexie-react-hooks";
import Link from "next/link";
import { Check, ChevronDown, ExternalLink, Loader2, Plus, Search } from "lucide-react";
import { useState } from "react";
import clsx from "clsx";
import { getDb, getSettings } from "@/lib/db";
import {
  buildLinkedInSearchUrl,
  DEFAULT_FILTERS,
  normalizeJobUrl,
  type DatePosted,
  type ExperienceLevel,
  type LinkedInFilters,
  type WorkplaceType,
} from "@/lib/linkedin";
import type { JobTechJob, JobTechResult } from "@/lib/jobtech";
import { saveJob } from "@/lib/jobs";
import { Badge, Button, buttonClass, Card, CardTitle } from "./ui";

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={clsx(
        "inline-flex items-center gap-1 rounded-full border px-3 py-1 text-sm transition-colors",
        active
          ? "border-accent bg-accent-soft text-accent"
          : "border-border text-muted hover:bg-surface-2 hover:text-text",
      )}
    >
      {active && <Check className="size-3.5" />}
      {children}
    </button>
  );
}

function toggle<T>(list: T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

export function FindJobsView() {
  const settings = useLiveQuery(() => getSettings(), []);
  if (!settings) return <div className="h-64 animate-pulse rounded-2xl bg-surface-2" />;
  return (
    <div className="flex flex-col gap-6">
      <LinkedInCard titles={settings.targetTitles} locations={settings.targetLocations} />
      <JobTechCard titles={settings.targetTitles} />
    </div>
  );
}

function LinkedInCard({ titles, locations }: { titles: string[]; locations: string[] }) {
  const [filters, setFilters] = useState<LinkedInFilters>(DEFAULT_FILTERS);
  const [location, setLocation] = useState(locations[0] ?? "");
  const [custom, setCustom] = useState("");

  const experience: [ExperienceLevel, string][] = [
    ["internship", "Internship"],
    ["entry", "Entry level"],
    ["associate", "Associate"],
  ];
  const workplace: [WorkplaceType, string][] = [
    ["remote", "Remote"],
    ["hybrid", "Hybrid"],
    ["onsite", "On-site"],
  ];
  const dates: [DatePosted, string][] = [
    ["day", "Past 24 hours"],
    ["week", "Past week"],
    ["month", "Past month"],
    ["any", "Any time"],
  ];

  return (
    <Card>
      <CardTitle hint="Each link opens a LinkedIn search in a new tab. When you find a job you like, save it with the Chrome extension or paste it on the Saved Jobs page.">
        Search LinkedIn
      </CardTitle>

      <div className="grid gap-5 md:grid-cols-2">
        <div>
          <p className="mb-2 text-sm font-medium">Location</p>
          <div className="flex flex-wrap gap-2">
            {locations.map((l) => (
              <Chip key={l} active={location === l} onClick={() => setLocation(l)}>
                {l}
              </Chip>
            ))}
            <Chip active={location === ""} onClick={() => setLocation("")}>
              Anywhere
            </Chip>
          </div>
        </div>
        <div>
          <p className="mb-2 text-sm font-medium">Experience level</p>
          <div className="flex flex-wrap gap-2">
            {experience.map(([v, label]) => (
              <Chip
                key={v}
                active={filters.experience.includes(v)}
                onClick={() => setFilters({ ...filters, experience: toggle(filters.experience, v) })}
              >
                {label}
              </Chip>
            ))}
          </div>
        </div>
        <div>
          <p className="mb-2 text-sm font-medium">Workplace</p>
          <div className="flex flex-wrap gap-2">
            {workplace.map(([v, label]) => (
              <Chip
                key={v}
                active={filters.workplace.includes(v)}
                onClick={() => setFilters({ ...filters, workplace: toggle(filters.workplace, v) })}
              >
                {label}
              </Chip>
            ))}
          </div>
        </div>
        <div>
          <p className="mb-2 text-sm font-medium">Date posted</p>
          <div className="flex flex-wrap gap-2">
            {dates.map(([v, label]) => (
              <Chip
                key={v}
                active={filters.datePosted === v}
                onClick={() => setFilters({ ...filters, datePosted: v })}
              >
                {label}
              </Chip>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-6 grid gap-2 sm:grid-cols-2">
        {titles.map((t) => (
          <a
            key={t}
            href={buildLinkedInSearchUrl(t, location, filters)}
            target="_blank"
            rel="noopener noreferrer"
            className="group flex items-center justify-between gap-3 rounded-xl border border-border px-4 py-3 text-sm transition-colors hover:border-accent hover:bg-accent-soft"
          >
            <span className="font-medium">{t}</span>
            <ExternalLink className="size-4 shrink-0 text-muted group-hover:text-accent" />
          </a>
        ))}
      </div>

      <form
        className="mt-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (custom.trim()) {
            window.open(
              buildLinkedInSearchUrl(custom, location, filters),
              "_blank",
              "noopener,noreferrer",
            );
          }
        }}
      >
        <input
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          maxLength={200}
          placeholder="Search any other keyword…"
          aria-label="Custom LinkedIn search"
          className="min-w-0 flex-1 rounded-xl border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-accent"
        />
        <Button type="submit" variant="secondary" disabled={!custom.trim()}>
          <Search className="size-4" /> Search
        </Button>
      </form>
      <p className="mt-3 text-xs text-muted">
        Edit your job titles and locations in{" "}
        <Link href="/settings" className="underline underline-offset-2">
          Settings
        </Link>
        .
      </p>
    </Card>
  );
}

function JobTechCard({ titles }: { titles: string[] }) {
  const [q, setQ] = useState(titles[0] ?? "");
  const [location, setLocation] = useState("Göteborg");
  const [remote, setRemote] = useState(false);
  const [state, setState] = useState<
    | { kind: "idle" }
    | { kind: "loading" }
    | { kind: "error"; message: string }
    | { kind: "done"; result: JobTechResult; offset: number }
  >({ kind: "idle" });

  const savedUrls = useLiveQuery(
    async () => new Set((await getDb().jobs.toArray()).map((j) => j.jobUrl)),
    [],
  );

  async function search(offset = 0) {
    if (!q.trim()) return;
    setState({ kind: "loading" });
    try {
      const res = await fetch("/api/jobtech", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ q, location, remote, offset, limit: 20 }),
      });
      const data = await res.json();
      if (!res.ok) setState({ kind: "error", message: data.error ?? "Search failed." });
      else setState({ kind: "done", result: data, offset });
    } catch {
      setState({ kind: "error", message: "Search failed. Check your internet connection." });
    }
  }

  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <h2 className="text-base font-semibold tracking-tight">Swedish jobs from JobTech</h2>
        <Badge tone="success">Free official API</Badge>
      </div>
      <p className="-mt-2 mb-4 text-sm text-muted">
        Real job ads from Arbetsförmedlingen (Platsbanken). Ads are often in Swedish.
      </p>

      <form
        className="grid gap-2 sm:grid-cols-[1fr_180px_auto_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          void search(0);
        }}
      >
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          maxLength={200}
          list="jobtech-titles"
          placeholder="Job title or keyword"
          aria-label="Job title or keyword"
          className="min-w-0 rounded-xl border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-accent"
        />
        <datalist id="jobtech-titles">
          {titles.map((t) => (
            <option key={t} value={t} />
          ))}
        </datalist>
        <input
          value={location}
          onChange={(e) => setLocation(e.target.value)}
          maxLength={100}
          placeholder="City (optional)"
          aria-label="City"
          className="min-w-0 rounded-xl border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-accent"
        />
        <label className="flex items-center gap-2 px-1 text-sm">
          <input
            type="checkbox"
            checked={remote}
            onChange={(e) => setRemote(e.target.checked)}
            className="size-4 accent-[var(--accent)]"
          />
          Remote
        </label>
        <Button type="submit" disabled={!q.trim() || state.kind === "loading"}>
          {state.kind === "loading" ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Search className="size-4" />
          )}
          Search
        </Button>
      </form>

      {state.kind === "error" && (
        <p role="alert" className="mt-4 rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger">
          {state.message}
        </p>
      )}

      {state.kind === "done" && (
        <div className="mt-5">
          <p className="mb-3 text-sm text-muted">
            {state.result.total.toLocaleString()} ads found
            {state.result.total > 0 &&
              ` · showing ${state.offset + 1}–${state.offset + state.result.jobs.length}`}
          </p>
          <ul className="flex flex-col gap-2">
            {state.result.jobs.map((job) => (
              <JobTechRow
                key={job.id}
                job={job}
                saved={savedUrls?.has(normalizeJobUrl(job.jobUrl)) ?? false}
              />
            ))}
          </ul>
          <div className="mt-4 flex gap-2">
            {state.offset > 0 && (
              <Button variant="secondary" onClick={() => search(Math.max(0, state.offset - 20))}>
                Previous
              </Button>
            )}
            {state.offset + state.result.jobs.length < state.result.total && (
              <Button variant="secondary" onClick={() => search(state.offset + 20)}>
                Next
              </Button>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}

function JobTechRow({ job, saved }: { job: JobTechJob; saved: boolean }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setError(null);
    const res = await saveJob(
      {
        title: job.title,
        company: job.company || "Unknown company",
        location: job.location,
        description: job.description,
        jobUrl: job.jobUrl,
        applicationUrl: job.applicationUrl,
      },
      "jobtech",
    );
    if (!res.ok) setError(Object.values(res.errors)[0] ?? "Couldn't save this job.");
  }

  return (
    <li className="rounded-xl border border-border p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="font-medium">{job.title}</p>
          <p className="mt-0.5 text-sm text-muted">
            {[job.company, job.location, job.employmentType].filter(Boolean).join(" · ")}
          </p>
          <p className="mt-1 text-xs text-muted">
            {job.publishedAt && `Published ${new Date(job.publishedAt).toLocaleDateString()}`}
            {job.deadline && ` · Apply by ${new Date(job.deadline).toLocaleDateString()}`}
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <a
            href={job.jobUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonClass("ghost")}
          >
            <ExternalLink className="size-4" /> Ad
          </a>
          <Button variant={saved ? "secondary" : "primary"} onClick={save} disabled={saved}>
            {saved ? <Check className="size-4" /> : <Plus className="size-4" />}
            {saved ? "Saved" : "Save"}
          </Button>
        </div>
      </div>
      {job.description && (
        <button
          onClick={() => setOpen(!open)}
          className="mt-2 inline-flex items-center gap-1 text-xs text-accent"
          aria-expanded={open}
        >
          <ChevronDown className={clsx("size-3.5 transition-transform", open && "rotate-180")} />
          {open ? "Hide description" : "Show description"}
        </button>
      )}
      {open && (
        <p className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap rounded-lg bg-surface-2 p-3 text-sm">
          {job.description}
        </p>
      )}
      {error && <p className="mt-2 text-sm text-danger">{error}</p>}
    </li>
  );
}
