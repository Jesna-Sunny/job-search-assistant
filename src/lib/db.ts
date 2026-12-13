import Dexie, { type EntityTable } from "dexie";
import type {
  ConfirmedSkill,
  CVVersion,
  Job,
  JobAnalysis,
  OriginalCV,
  Project,
  Settings,
} from "./types";
import { DEFAULT_TARGET_LOCATIONS, DEFAULT_TARGET_TITLES } from "./types";

export class JobAssistantDB extends Dexie {
  jobs!: EntityTable<Job, "id">;
  originalCv!: EntityTable<OriginalCV, "id">;
  cvVersions!: EntityTable<CVVersion, "id">;
  skills!: EntityTable<ConfirmedSkill, "name">;
  projects!: EntityTable<Project, "id">;
  settings!: EntityTable<Settings, "id">;
  analyses!: EntityTable<JobAnalysis, "id">;

  constructor(name = "job-search-assistant") {
    super(name);
    this.version(1).stores({
      jobs: "id, status, createdAt, company",
      originalCv: "id",
      cvVersions: "id, jobId, kind, createdAt",
      skills: "name, source",
      projects: "id, jobId, status",
      settings: "id",
    });
    this.version(2).stores({ analyses: "id, jobId, createdAt" });
    this.version(3).stores({ projects: "id, jobId, status, batchId, createdAt" });
  }
}

let _db: JobAssistantDB | null = null;

/** Lazily create the database (browser only). */
export function getDb(): JobAssistantDB {
  if (!_db) _db = new JobAssistantDB();
  return _db;
}

export async function getSettings(db = getDb()): Promise<Settings> {
  const s = await db.settings.get("settings");
  return (
    s ?? {
      id: "settings",
      name: "",
      targetTitles: [...DEFAULT_TARGET_TITLES],
      targetLocations: [...DEFAULT_TARGET_LOCATIONS],
    }
  );
}

export interface DashboardStats {
  jobsDiscovered: number;
  jobsSaved: number;
  cvsOptimized: number;
  projectsGenerated: number;
  applicationsSubmitted: number;
  interviewsReceived: number;
}

/** All counts come from real stored records; nothing is estimated. */
export async function computeStats(db = getDb()): Promise<DashboardStats> {
  const jobs = await db.jobs.toArray();
  const submitted = new Set(["Applied", "Interview", "Rejected", "Offer Received"]);
  return {
    jobsDiscovered: jobs.length,
    jobsSaved: jobs.filter((j) => j.status === "Saved").length,
    cvsOptimized: await db.cvVersions.where("kind").equals("optimized").count(),
    projectsGenerated: await db.projects
      .where("status")
      .anyOf("generated", "committed")
      .count(),
    applicationsSubmitted: jobs.filter((j) => submitted.has(j.status) || j.appliedAt).length,
    interviewsReceived: jobs.filter(
      (j) => j.status === "Interview" || j.status === "Offer Received",
    ).length,
  };
}
