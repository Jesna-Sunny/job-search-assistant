"use client";

import { ChevronDown, Info } from "lucide-react";
import { useState } from "react";
import clsx from "clsx";
import type { MatchScore, ScoreComponent } from "@/lib/scoring";
import { Card } from "./ui";

function tone(pct: number) {
  return pct >= 70 ? "text-success" : pct >= 45 ? "text-warning" : "text-danger";
}

function Bar({ value, max, muted }: { value: number; max: number; muted?: boolean }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-surface-2">
      <div
        className={clsx("h-full rounded-full transition-all duration-700", muted ? "bg-muted/40" : "gradient-bg")}
        style={{ width: `${Math.min(100, (value / max) * 100)}%` }}
      />
    </div>
  );
}

function Total({ label, score }: { label: string; score: MatchScore }) {
  return (
    <div className="flex-1 rounded-2xl border border-border p-4 text-center">
      <p className="text-xs font-medium uppercase tracking-wide text-muted">{label}</p>
      <p className={clsx("mt-1 text-4xl font-semibold tabular-nums", tone(score.total))}>
        {score.total}
        <span className="text-base text-muted">/100</span>
      </p>
    </div>
  );
}

function ComponentRow({ orig, opt }: { orig: ScoreComponent; opt?: ScoreComponent }) {
  const [open, setOpen] = useState(false);
  const shown = opt ?? orig;
  return (
    <li className="rounded-xl border border-border p-3">
      <button
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 text-left"
      >
        <span className="text-sm font-medium">{orig.title}</span>
        <span className="flex items-center gap-2 text-sm tabular-nums">
          {orig.points === null ? (
            <span className="text-muted">Not assessed</span>
          ) : (
            <>
              {opt && opt.points !== null && opt.points !== orig.points && (
                <span className="text-muted line-through">{orig.points}</span>
              )}
              <span className="font-semibold">{shown.points}</span>
              <span className="text-muted">/ {orig.maxPoints}</span>
            </>
          )}
          <ChevronDown className={clsx("size-4 text-muted transition-transform", open && "rotate-180")} />
        </span>
      </button>
      {orig.points !== null && (
        <div className="mt-2 flex flex-col gap-1">
          {opt && <Bar value={orig.points} max={orig.maxPoints} muted />}
          <Bar value={shown.points ?? 0} max={orig.maxPoints} />
        </div>
      )}
      {open && (
        <div className="mt-3 border-t border-border pt-3 text-sm">
          <p className="text-muted">{shown.method}</p>
          {shown.items.length > 0 && (
            <ul className="mt-2 flex flex-col gap-1">
              {shown.items.map((i, idx) => {
                const before = orig.items[idx];
                const improved = opt && before && before.label === i.label && i.earned > before.earned;
                return (
                  <li key={`${i.label}-${idx}`} className="flex items-start justify-between gap-3">
                    <span>
                      {i.label}
                      <span className="ml-2 text-xs text-muted">{i.note}</span>
                      {improved && <span className="ml-2 text-xs text-success">added by optimization</span>}
                    </span>
                    <span className="shrink-0 tabular-nums text-muted">
                      {i.earned}/{i.weight}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </li>
  );
}

export function ScoreCard({ original, optimized }: { original: MatchScore; optimized?: MatchScore }) {
  return (
    <Card>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold tracking-tight">Match score</h2>
          <p className="mt-1 text-sm text-muted">Click a part to see exactly how it was calculated.</p>
        </div>
      </div>
      <div className="flex gap-3">
        <Total label="Original CV" score={original} />
        {optimized && <Total label="Optimized CV" score={optimized} />}
      </div>
      <ul className="mt-4 flex flex-col gap-2">
        {original.components.map((c, i) => (
          <ComponentRow key={c.key} orig={c} opt={optimized?.components[i]} />
        ))}
      </ul>
      {original.notes.map((n) => (
        <p key={n} className="mt-3 text-xs text-warning">{n}</p>
      ))}
      <p className="mt-4 flex items-start gap-2 text-xs text-muted">
        <Info className="mt-0.5 size-3.5 shrink-0" />
        An estimate of how well your CV text matches this job description: technical skills 40,
        experience 25, qualifications 15, keywords 20. It is not an ATS score or a prediction of
        being hired. The optimized CV contains the same facts, so experience and qualifications
        stay the same; only how your real skills are written can change.
      </p>
    </Card>
  );
}
