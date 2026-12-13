import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { computeStats, JobAssistantDB } from "@/lib/db";
import { deleteAllData, exportBackup, parseBackup, restoreBackup } from "@/lib/backup";
import type { ApplicationStatus, Job } from "@/lib/types";

let db: JobAssistantDB;
let n = 0;

function job(status: ApplicationStatus, extra: Partial<Job> = {}): Job {
  const now = new Date().toISOString();
  return {
    id: `job-${n++}`, title: "Dev", company: "Acme", location: "Gothenburg", description: "x",
    jobUrl: "", applicationUrl: "", source: "manual", status, notes: "", createdAt: now, updatedAt: now,
    ...extra,
  };
}

beforeEach(async () => {
  db = new JobAssistantDB(`test-${Math.random()}`);
  await db.open();
});

describe("computeStats", () => {
  it("is all zeros on an empty database", async () => {
    expect(await computeStats(db)).toEqual({
      jobsDiscovered: 0, jobsSaved: 0, cvsOptimized: 0, projectsGenerated: 0,
      applicationsSubmitted: 0, interviewsReceived: 0,
    });
  });
  it("counts only real records", async () => {
    await db.jobs.bulkPut([job("Saved"), job("Saved"), job("Applied"), job("Interview"), job("Offer Received"), job("Rejected")]);
    await db.cvVersions.put({ id: "v1", jobId: "job-0", kind: "optimized", content: "cv", createdAt: "" });
    await db.projects.bulkPut([
      { id: "p1", title: "A", status: "suggested", createdAt: "" },
      { id: "p2", title: "B", status: "committed", createdAt: "" },
    ]);
    expect(await computeStats(db)).toEqual({
      jobsDiscovered: 6, jobsSaved: 2, cvsOptimized: 1, projectsGenerated: 1,
      applicationsSubmitted: 4, interviewsReceived: 2,
    });
  });
});

describe("backup", () => {
  it("round-trips all data including the CV file", async () => {
    const bytes = new TextEncoder().encode("%PDF-1.7 hello");
    await db.originalCv.put({
      id: "original", fileName: "cv.pdf", mimeType: "application/pdf", size: bytes.length,
      file: new Blob([bytes]), text: "Python developer", uploadedAt: new Date().toISOString(),
    });
    await db.skills.put({ name: "Python", source: "cv", addedAt: new Date().toISOString() });
    await db.jobs.put(job("Applied"));

    const json = JSON.stringify(await exportBackup(db));
    await deleteAllData(db);
    expect(await db.jobs.count()).toBe(0);

    const parsed = parseBackup(json);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    await restoreBackup(db, parsed.backup);

    const cv = await db.originalCv.get("original");
    expect(cv?.text).toBe("Python developer");
    expect(new Uint8Array(await cv!.file.arrayBuffer())).toEqual(bytes);
    expect(await db.skills.count()).toBe(1);
    expect(await db.jobs.count()).toBe(1);
  });
  it("rejects invalid files", () => {
    expect(parseBackup("not json").ok).toBe(false);
    expect(parseBackup(JSON.stringify({ format: "other" })).ok).toBe(false);
  });
});
