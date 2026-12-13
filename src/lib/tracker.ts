import { isSafeHttpUrl } from "./linkedin";
import { APPLICATION_STATUSES, SUBMITTED_STATUSES, type ApplicationStatus, type Job } from "./types";

export const FOLLOW_UP_DAYS = 14;

/** Status groups shown as columns on the board. */
export const BOARD_COLUMNS: { title: string; statuses: ApplicationStatus[] }[] = [
  { title: "Saved", statuses: ["Saved"] },
  { title: "Preparing", statuses: ["Analyzing", "CV Optimized", "Project In Progress"] },
  { title: "Ready to Apply", statuses: ["Ready to Apply"] },
  { title: "Applied", statuses: ["Applied"] },
  { title: "Interview", statuses: ["Interview"] },
  { title: "Closed", statuses: ["Offer Received", "Rejected"] },
];

export function daysBetween(fromIso: string, to: Date): number {
  return Math.floor((to.getTime() - new Date(fromIso).getTime()) / 86_400_000);
}

/** When the job got its current status (from the history, else the last update). */
export function statusSince(job: Job): string {
  const last = job.statusHistory?.findLast((h) => h.status === job.status);
  return last?.at ?? job.updatedAt;
}

/** Applied a while ago with no reply recorded: a good moment to follow up. */
export function needsFollowUp(job: Job, now: Date): boolean {
  return job.status === "Applied" && daysBetween(job.appliedAt ?? statusSince(job), now) >= FOLLOW_UP_DAYS;
}

/** The link the OPEN APPLICATION button opens: the application page, else the job ad. */
export function applyUrl(job: Job): string | null {
  if (job.applicationUrl && isSafeHttpUrl(job.applicationUrl)) return job.applicationUrl;
  if (job.jobUrl && isSafeHttpUrl(job.jobUrl)) return job.jobUrl;
  return null;
}

export interface TrackerStats {
  byStatus: Record<ApplicationStatus, number>;
  submitted: number;
  /** Applications that got an interview or an offer, as a share of submitted ones (null with none submitted). */
  responseRate: number | null;
  followUps: number;
}

export function trackerStats(jobs: Job[], now: Date): TrackerStats {
  const byStatus = Object.fromEntries(APPLICATION_STATUSES.map((s) => [s, 0])) as Record<ApplicationStatus, number>;
  let submitted = 0;
  let responded = 0;
  let followUps = 0;
  for (const j of jobs) {
    byStatus[j.status]++;
    const wasSubmitted = SUBMITTED_STATUSES.includes(j.status) || !!j.appliedAt;
    if (wasSubmitted) submitted++;
    const gotResponse =
      j.status === "Interview" ||
      j.status === "Offer Received" ||
      !!j.statusHistory?.some((h) => h.status === "Interview" || h.status === "Offer Received");
    if (wasSubmitted && gotResponse) responded++;
    if (needsFollowUp(j, now)) followUps++;
  }
  return { byStatus, submitted, responseRate: submitted ? Math.round((responded / submitted) * 100) : null, followUps };
}

export function matchesSearch(job: Job, q: string): boolean {
  const s = q.trim().toLowerCase();
  if (!s) return true;
  return [job.title, job.company, job.location, job.notes].some((t) => t.toLowerCase().includes(s));
}
