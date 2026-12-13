// Core data model. Everything is stored locally in the browser (IndexedDB).

export const APPLICATION_STATUSES = [
  "Saved",
  "Analyzing",
  "CV Optimized",
  "Project In Progress",
  "Ready to Apply",
  "Applied",
  "Interview",
  "Rejected",
  "Offer Received",
] as const;

export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

/** Statuses that mean an application was actually submitted by the user. */
export const SUBMITTED_STATUSES: ApplicationStatus[] = [
  "Applied",
  "Interview",
  "Rejected",
  "Offer Received",
];

export type JobSource = "manual" | "extension" | "jobtech";

export interface Job {
  id: string;
  title: string;
  company: string;
  location: string;
  description: string;
  jobUrl: string;
  applicationUrl: string;
  source: JobSource;
  status: ApplicationStatus;
  notes: string;
  createdAt: string; // ISO
  updatedAt: string; // ISO
  appliedAt?: string; // ISO, set when status first becomes "Applied"
  /** Every status change with its date, oldest first. */
  statusHistory?: { status: ApplicationStatus; at: string }[];
}

/** The original CV the user uploaded. Never modified after upload except by an explicit re-upload. */
export interface OriginalCV {
  id: "original"; // single record
  fileName: string;
  mimeType: string;
  size: number;
  file: Blob; // original bytes, kept unchanged
  text: string; // extracted text, user-reviewable
  uploadedAt: string;
  textEditedAt?: string;
}

export interface CVVersion {
  id: string;
  jobId: string;
  kind: "optimized";
  content: string; // plain-text rendering, used for scoring
  /** Structured CV used for PDF/DOCX export (Phase 4+). */
  doc?: import("./optimize").CvDoc;
  changes?: { what: string; why: string }[];
  createdAt: string;
}

/** A Claude answer pasted back into the app, validated against the schema in analysis.ts. */
export interface JobAnalysis {
  id: string;
  jobId: string;
  data: import("./analysis").AnalysisData;
  /** CV text the analysis was checked against, so stale analyses can be flagged. */
  cvText: string;
  createdAt: string;
}

export interface ConfirmedSkill {
  name: string; // primary key, canonical display name
  source: "cv" | "user"; // detected in CV, or confirmed manually by the user
  addedAt: string;
}

export interface ProjectIdeaData {
  title: string;
  summary: string;
  skills: string[];
  stack: string[];
  features: string[];
  why: string;
  difficulty: "beginner" | "intermediate" | "advanced";
  estimated_days: number;
}

export interface Project {
  id: string;
  jobId?: string;
  /** Ideas suggested together share a batch; the others are discarded on approval. */
  batchId?: string;
  title: string;
  /** suggested = an idea; approved = chosen, code not yet generated; generated = code saved; committed = pushed (Phase 6). */
  status: "suggested" | "approved" | "generated" | "committed";
  idea?: ProjectIdeaData;
  files?: { path: string; content: string }[];
  meta?: { summary: string; run_command: string; test_command: string; cv_bullets: string[] };
  /** Set when the user confirms they have built the project themselves; only then can it appear on a CV. */
  builtAt?: string;
  /** Check results the user confirmed as fine (for example a harmless example password). */
  acceptedIssues?: string[];
  repoUrl?: string;
  /** Where the project was last pushed (Phase 6). */
  github?: { owner: string; repo: string; branch: string; lastCommitSha: string; lastCommitUrl: string; pushedAt: string };
  createdAt: string;
  updatedAt?: string;
}

export interface Settings {
  id: "settings";
  name: string;
  targetTitles: string[];
  targetLocations: string[];
}

export const DEFAULT_TARGET_TITLES = [
  "Junior Software Engineer",
  "Junior Software Developer",
  "Python Developer",
  "Full-Stack Developer",
  "Frontend Developer",
  "Backend Developer",
  "Cybersecurity Engineer",
  "Network Security Engineer",
  "AI Engineer",
  "IT Security Analyst",
];

export const DEFAULT_TARGET_LOCATIONS = ["Gothenburg, Sweden", "Sweden", "Remote"];
