"use client";

import { setJobStatus } from "@/lib/jobs";
import { APPLICATION_STATUSES, type ApplicationStatus } from "@/lib/types";
import type { QuickMatch } from "@/lib/jobs";
import clsx from "clsx";

export function StatusSelect({ id, status }: { id: string; status: ApplicationStatus }) {
  return (
    <select
      value={status}
      onChange={(e) => setJobStatus(id, e.target.value as ApplicationStatus)}
      aria-label="Application status"
      className="rounded-lg border border-border bg-surface px-2 py-1.5 text-sm outline-none focus:border-accent"
    >
      {APPLICATION_STATUSES.map((s) => (
        <option key={s} value={s}>
          {s}
        </option>
      ))}
    </select>
  );
}

export function MatchPill({ match }: { match: QuickMatch | null }) {
  if (!match || match.percent === null) {
    return (
      <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-xs text-muted">
        {match ? "No known skills found" : "Upload CV to match"}
      </span>
    );
  }
  const tone =
    match.percent >= 70
      ? "bg-success/10 text-success"
      : match.percent >= 40
        ? "bg-warning/10 text-warning"
        : "bg-danger/10 text-danger";
  return (
    <span
      className={clsx("rounded-full px-2.5 py-0.5 text-xs font-medium tabular-nums", tone)}
      title={`${match.matched.length} of ${match.jobSkills.length} known skills in the job description appear in your CV or confirmed skills`}
    >
      Keywords {match.percent}% · {match.matched.length}/{match.jobSkills.length}
    </span>
  );
}
