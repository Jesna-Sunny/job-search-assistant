import { z } from "zod";
import { getDb, type JobAssistantDB } from "./db";
import { isSafeHttpUrl, normalizeJobUrl } from "./linkedin";
import { detectSkills, textMentionsSkill } from "./skills";
import type { ApplicationStatus, Job, JobSource } from "./types";

export const jobInputSchema = z.object({
  title: z.string().trim().min(1, "Job title is required.").max(300),
  company: z.string().trim().min(1, "Company is required.").max(300),
  location: z.string().trim().max(300),
  description: z
    .string()
    .trim()
    .min(50, "Paste the full job description (at least 50 characters).")
    .max(100_000, "The job description is too long."),
  jobUrl: z
    .string()
    .trim()
    .max(2000)
    .refine((v) => v === "" || isSafeHttpUrl(v), "Job URL must start with http:// or https://"),
  applicationUrl: z
    .string()
    .trim()
    .max(2000)
    .refine((v) => v === "" || isSafeHttpUrl(v), "Application URL must start with http:// or https://"),
});

export type JobInput = z.infer<typeof jobInputSchema>;

export type SaveResult =
  | { ok: true; id: string; duplicate: false }
  | { ok: true; id: string; duplicate: true }
  | { ok: false; errors: Partial<Record<keyof JobInput, string>> };

export async function saveJob(
  input: JobInput,
  source: JobSource,
  db: JobAssistantDB = getDb(),
): Promise<SaveResult> {
  const parsed = jobInputSchema.safeParse(input);
  if (!parsed.success) {
    const errors: Partial<Record<keyof JobInput, string>> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] as keyof JobInput;
      errors[key] ??= issue.message;
    }
    return { ok: false, errors };
  }
  const data = parsed.data;
  const jobUrl = data.jobUrl ? normalizeJobUrl(data.jobUrl) : "";

  if (jobUrl) {
    const existing = await db.jobs.filter((j) => j.jobUrl === jobUrl).first();
    if (existing) return { ok: true, id: existing.id, duplicate: true };
  }

  const now = new Date().toISOString();
  const job: Job = {
    id: crypto.randomUUID(),
    ...data,
    jobUrl,
    applicationUrl: data.applicationUrl || jobUrl,
    source,
    status: "Saved",
    notes: "",
    createdAt: now,
    updatedAt: now,
    statusHistory: [{ status: "Saved", at: now }],
  };
  await db.jobs.put(job);
  return { ok: true, id: job.id, duplicate: false };
}

export async function setJobStatus(
  id: string,
  status: ApplicationStatus,
  db: JobAssistantDB = getDb(),
): Promise<void> {
  const job = await db.jobs.get(id);
  if (!job || job.status === status) return;
  const now = new Date().toISOString();
  await db.jobs.update(id, {
    status,
    updatedAt: now,
    statusHistory: [...(job.statusHistory ?? []), { status, at: now }],
    ...(status === "Applied" && !job.appliedAt ? { appliedAt: now } : {}),
  });
}

/**
 * Moves a job forward automatically (for example Saved → Analyzing after an analysis),
 * but only from the listed earlier statuses, so a status the user set is never overwritten.
 */
export async function advanceJobStatus(
  id: string,
  from: ApplicationStatus[],
  to: ApplicationStatus,
  db: JobAssistantDB = getDb(),
): Promise<void> {
  const job = await db.jobs.get(id);
  if (job && from.includes(job.status)) await setJobStatus(id, to, db);
}

export async function deleteJob(id: string, db: JobAssistantDB = getDb()): Promise<void> {
  await db.transaction("rw", [db.jobs, db.cvVersions, db.projects, db.analyses], async () => {
    await db.jobs.delete(id);
    await db.analyses.where("jobId").equals(id).delete();
    await db.cvVersions.where("jobId").equals(id).delete();
    await db.projects.where("jobId").equals(id).modify({ jobId: undefined });
  });
}

export interface QuickMatch {
  /** Known skills found in the job description. */
  jobSkills: string[];
  matched: string[];
  missing: string[];
  /** Percentage of job skills found in the CV or confirmed skills, or null if none detected. */
  percent: number | null;
}

/**
 * Instant keyword overlap, computed without AI. It only looks at skills the app knows by name,
 * so it's a quick sorting aid, not the full match score.
 */
export function quickMatch(
  description: string,
  cvText: string,
  confirmedSkills: string[],
): QuickMatch {
  const jobSkills = detectSkills(description);
  const matched: string[] = [];
  const missing: string[] = [];
  const confirmed = new Set(confirmedSkills.map((s) => s.toLowerCase()));
  for (const skill of jobSkills) {
    if (confirmed.has(skill.toLowerCase()) || textMentionsSkill(cvText, skill)) matched.push(skill);
    else missing.push(skill);
  }
  return {
    jobSkills,
    matched,
    missing,
    percent: jobSkills.length ? Math.round((matched.length / jobSkills.length) * 100) : null,
  };
}
