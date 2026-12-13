// Export/import all local data as a single JSON file (the CV file is embedded as base64).

import { z } from "zod";
import type { JobAssistantDB } from "./db";
import { APPLICATION_STATUSES } from "./types";
import { analysisSchema } from "./analysis";
import { cvDocSchema } from "./optimize";
import { projectIdeaSchema, projectMetaSchema } from "./projects";

export const BACKUP_FORMAT = "job-search-assistant-backup";
export const BACKUP_VERSION = 1;
export const MAX_BACKUP_BYTES = 20 * 1024 * 1024;

const iso = z.string().max(40);

const jobSchema = z.object({
  id: z.string().max(100),
  title: z.string().max(300),
  company: z.string().max(300),
  location: z.string().max(300),
  description: z.string().max(100_000),
  jobUrl: z.string().max(2000),
  applicationUrl: z.string().max(2000),
  source: z.enum(["manual", "extension", "jobtech"]),
  status: z.enum(APPLICATION_STATUSES),
  notes: z.string().max(20_000),
  createdAt: iso,
  updatedAt: iso,
  appliedAt: iso.optional(),
  statusHistory: z.array(z.object({ status: z.enum(APPLICATION_STATUSES), at: iso })).max(500).optional(),
});

const backupSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.literal(BACKUP_VERSION),
  exportedAt: iso,
  originalCv: z
    .object({
      fileName: z.string().max(300),
      mimeType: z.enum([
        "application/pdf",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      ]),
      size: z.number().int().nonnegative(),
      fileBase64: z.string().max(10_000_000),
      text: z.string().max(200_000),
      uploadedAt: iso,
      textEditedAt: iso.optional(),
    })
    .nullable(),
  skills: z.array(
    z.object({ name: z.string().max(60), source: z.enum(["cv", "user"]), addedAt: iso }),
  ),
  jobs: z.array(jobSchema),
  cvVersions: z.array(
    z.object({
      id: z.string().max(100),
      jobId: z.string().max(100),
      kind: z.literal("optimized"),
      content: z.string().max(200_000),
      doc: cvDocSchema.optional(),
      changes: z.array(z.object({ what: z.string().max(500), why: z.string().max(500) })).max(30).optional(),
      createdAt: iso,
    }),
  ),
  projects: z.array(
    z.object({
      id: z.string().max(100),
      jobId: z.string().max(100).optional(),
      title: z.string().max(300),
      batchId: z.string().max(100).optional(),
      status: z.enum(["suggested", "approved", "generated", "committed"]),
      // Added in Phase 5; optional so older backups still restore.
      idea: projectIdeaSchema.optional(),
      files: z
        .array(z.object({ path: z.string().max(200), content: z.string().max(300_000) }))
        .max(80)
        .optional(),
      meta: projectMetaSchema.optional(),
      acceptedIssues: z.array(z.string().max(1000)).max(200).optional(),
      builtAt: iso.optional(),
      repoUrl: z.string().max(2000).optional(),
      github: z
        .object({
          owner: z.string().max(100),
          repo: z.string().max(100),
          branch: z.string().max(100),
          lastCommitSha: z.string().max(64),
          lastCommitUrl: z.string().max(500),
          pushedAt: iso,
        })
        .optional(),
      createdAt: iso,
      updatedAt: iso.optional(),
    }),
  ),
  // Added in Phase 3; optional so older backups still restore.
  analyses: z
    .array(
      z.object({
        id: z.string().max(100),
        jobId: z.string().max(100),
        data: analysisSchema,
        cvText: z.string().max(200_000),
        createdAt: iso,
      }),
    )
    .optional()
    .default([]),
  settings: z
    .object({
      name: z.string().max(200),
      targetTitles: z.array(z.string().max(100)).max(50),
      targetLocations: z.array(z.string().max(100)).max(50),
    })
    .nullable(),
});

export type Backup = z.infer<typeof backupSchema>;
type CvMime = NonNullable<Backup["originalCv"]>["mimeType"];

function bytesToBase64(bytes: Uint8Array): string {
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function exportBackup(db: JobAssistantDB): Promise<Backup> {
  const cv = await db.originalCv.get("original");
  const settings = await db.settings.get("settings");
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    originalCv: cv
      ? {
          fileName: cv.fileName,
          mimeType: cv.mimeType as CvMime,
          size: cv.size,
          fileBase64: bytesToBase64(new Uint8Array(await cv.file.arrayBuffer())),
          text: cv.text,
          uploadedAt: cv.uploadedAt,
          textEditedAt: cv.textEditedAt,
        }
      : null,
    skills: await db.skills.toArray(),
    jobs: await db.jobs.toArray(),
    cvVersions: await db.cvVersions.toArray(),
    projects: await db.projects.toArray(),
    analyses: await db.analyses.toArray(),
    settings: settings
      ? {
          name: settings.name,
          targetTitles: settings.targetTitles,
          targetLocations: settings.targetLocations,
        }
      : null,
  };
}

export type ParseResult = { ok: true; backup: Backup } | { ok: false; error: string };

export function parseBackup(json: string): ParseResult {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return { ok: false, error: "This file is not valid JSON." };
  }
  const result = backupSchema.safeParse(data);
  if (!result.success) {
    return { ok: false, error: "This file is not a valid Job Search Assistant backup." };
  }
  return { ok: true, backup: result.data };
}

/** Replaces all local data with the backup's contents. */
export async function restoreBackup(db: JobAssistantDB, b: Backup): Promise<void> {
  await db.transaction(
    "rw",
    [db.originalCv, db.skills, db.jobs, db.cvVersions, db.projects, db.settings, db.analyses],
    async () => {
      await Promise.all([
        db.analyses.clear(),
        db.originalCv.clear(),
        db.skills.clear(),
        db.jobs.clear(),
        db.cvVersions.clear(),
        db.projects.clear(),
        db.settings.clear(),
      ]);
      if (b.originalCv) {
        const { fileBase64, ...rest } = b.originalCv;
        await db.originalCv.put({
          id: "original",
          ...rest,
          file: new Blob([base64ToBytes(fileBase64)], { type: rest.mimeType }),
        });
      }
      await db.skills.bulkPut(b.skills);
      await db.jobs.bulkPut(b.jobs);
      await db.cvVersions.bulkPut(b.cvVersions);
      await db.projects.bulkPut(b.projects);
      await db.analyses.bulkPut(b.analyses);
      if (b.settings) await db.settings.put({ id: "settings", ...b.settings });
    },
  );
}

export async function deleteAllData(db: JobAssistantDB): Promise<void> {
  await db.transaction(
    "rw",
    [db.originalCv, db.skills, db.jobs, db.cvVersions, db.projects, db.settings, db.analyses],
    async () => {
      await Promise.all(db.tables.map((t) => t.clear()));
    },
  );
}
