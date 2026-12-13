"use client";

import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import {
  Briefcase,
  CalendarCheck,
  CheckCircle2,
  Circle,
  FileCheck2,
  FolderGit2,
  Search,
  Send,
} from "lucide-react";
import { computeStats, getDb } from "@/lib/db";
import { buttonClass, Card, CardTitle, StatCard } from "./ui";

const STEPS = [
  { label: "Upload your CV", href: "/cv", phase: 1 },
  { label: "Find a job on LinkedIn or JobTech", href: "/find-jobs", phase: 2 },
  { label: "Save the job description", href: "/saved-jobs", phase: 2 },
  { label: "Analyze the job against your CV", href: "/analyzer", phase: 3 },
  { label: "Optimize your CV and check the score", href: "/analyzer", phase: 4 },
  { label: "Build a portfolio project if needed", href: "/projects", phase: 5 },
  { label: "Push the project to GitHub", href: "/github", phase: 6 },
  { label: "Review and open the application", href: "/tracker", phase: 7 },
];

export function DashboardView() {
  const stats = useLiveQuery(() => computeStats(), []);
  const hasCv = useLiveQuery(async () => (await getDb().originalCv.count()) > 0, []);
  const analyzed = useLiveQuery(() => getDb().analyses.count(), []) ?? 0;
  const pushed = useLiveQuery(() => getDb().projects.where("status").equals("committed").count(), []) ?? 0;

  const cards = [
    { label: "Jobs discovered", value: stats?.jobsDiscovered, icon: Search },
    { label: "Jobs saved", value: stats?.jobsSaved, icon: Briefcase },
    { label: "CVs optimized", value: stats?.cvsOptimized, icon: FileCheck2 },
    { label: "Projects generated", value: stats?.projectsGenerated, icon: FolderGit2 },
    { label: "Applications submitted", value: stats?.applicationsSubmitted, icon: Send },
    { label: "Interviews received", value: stats?.interviewsReceived, icon: CalendarCheck },
  ];

  return (
    <div className="flex flex-col gap-6">
      {hasCv === false && (
        <Card className="relative overflow-hidden">
          <div className="gradient-bg absolute inset-x-0 top-0 h-1" />
          <h2 className="text-lg font-semibold">Start by uploading your CV</h2>
          <p className="mt-1 max-w-xl text-sm text-muted">
            Your CV is the source of truth for every analysis. It is read and stored only in
            this browser on this device.
          </p>
          <Link href="/cv" className={buttonClass("primary", "mt-4")}>
            Upload CV
          </Link>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
        {cards.map((c) => (
          <StatCard key={c.label} label={c.label} value={c.value ?? null} icon={c.icon} />
        ))}
      </div>

      <Card>
        <CardTitle hint="Steps that aren't built yet show the phase they arrive in.">
          Your workflow
        </CardTitle>
        <ol className="grid gap-2 sm:grid-cols-2">
          {STEPS.map((s, i) => {
            const done =
              i === 0 ? hasCv : i <= 2 ? (stats?.jobsDiscovered ?? 0) > 0 : i === 3 ? analyzed > 0 : i === 4 ? (stats?.cvsOptimized ?? 0) > 0 : i === 5 ? (stats?.projectsGenerated ?? 0) > 0 : i === 6 ? pushed > 0 : (stats?.applicationsSubmitted ?? 0) > 0;
            const available = s.phase <= 7;
            return (
              <li key={s.label}>
                <Link
                  href={s.href}
                  className="flex items-center gap-3 rounded-xl border border-border px-3 py-2.5 text-sm transition-colors hover:bg-surface-2"
                >
                  {done ? (
                    <CheckCircle2 className="size-4 shrink-0 text-success" aria-label="Done" />
                  ) : (
                    <Circle className="size-4 shrink-0 text-muted" aria-hidden />
                  )}
                  <span className="flex-1">
                    {i + 1}. {s.label}
                  </span>
                  {!available && (
                    <span className="text-xs text-muted">Phase {s.phase}</span>
                  )}
                </Link>
              </li>
            );
          })}
        </ol>
      </Card>
    </div>
  );
}
