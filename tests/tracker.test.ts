import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { JobAssistantDB } from "@/lib/db";
import { advanceJobStatus, saveJob, setJobStatus } from "@/lib/jobs";
import { applyUrl, BOARD_COLUMNS, matchesSearch, needsFollowUp, statusSince, trackerStats } from "@/lib/tracker";
import { APPLICATION_STATUSES, type Job } from "@/lib/types";

let db: JobAssistantDB;
beforeEach(async () => {
  db = new JobAssistantDB(`tracker-${Math.random()}`);
  await db.open();
});

const NOW = new Date("2026-12-13T12:00:00Z");
const job = (over: Partial<Job>): Job => ({
  id: "1", title: "Junior Developer", company: "Acme AB", location: "Gothenburg", description: "d",
  jobUrl: "https://www.linkedin.com/jobs/view/1/", applicationUrl: "", source: "manual", status: "Saved",
  notes: "", createdAt: "2026-11-01T00:00:00Z", updatedAt: "2026-11-01T00:00:00Z", ...over,
});

describe("status history", () => {
  it("records each change, sets appliedAt once and ignores no-op changes", async () => {
    const r = await saveJob({ title: "Dev", company: "Acme", location: "", description: "x".repeat(60), jobUrl: "", applicationUrl: "" }, "manual", db);
    const id = r.ok ? r.id : "";
    await setJobStatus(id, "Ready to Apply", db);
    await setJobStatus(id, "Ready to Apply", db);
    await setJobStatus(id, "Applied", db);
    const applied = (await db.jobs.get(id))!.appliedAt;
    await setJobStatus(id, "Interview", db);
    await setJobStatus(id, "Applied", db);
    const j = (await db.jobs.get(id))!;
    expect(j.statusHistory!.map((h) => h.status)).toEqual(["Saved", "Ready to Apply", "Applied", "Interview", "Applied"]);
    expect(j.appliedAt).toBe(applied);
  });

  it("advances automatically only from earlier statuses", async () => {
    const r = await saveJob({ title: "Dev", company: "Acme", location: "", description: "x".repeat(60), jobUrl: "", applicationUrl: "" }, "manual", db);
    const id = r.ok ? r.id : "";
    await advanceJobStatus(id, ["Saved"], "Analyzing", db);
    expect((await db.jobs.get(id))!.status).toBe("Analyzing");
    await setJobStatus(id, "Applied", db);
    await advanceJobStatus(id, ["Saved", "Analyzing"], "CV Optimized", db);
    expect((await db.jobs.get(id))!.status).toBe("Applied");
  });
});

describe("tracker helpers", () => {
  it("board columns cover every status exactly once", () => {
    const all = BOARD_COLUMNS.flatMap((c) => c.statuses);
    expect([...all].sort()).toEqual([...APPLICATION_STATUSES].sort());
  });

  it("knows when the current status started", () => {
    const j = job({
      status: "Applied",
      statusHistory: [
        { status: "Saved", at: "2026-11-01T00:00:00Z" },
        { status: "Applied", at: "2026-11-20T00:00:00Z" },
      ],
    });
    expect(statusSince(j)).toBe("2026-11-20T00:00:00Z");
    expect(statusSince(job({}))).toBe("2026-11-01T00:00:00Z");
  });

  it("suggests a follow-up 14 days after applying", () => {
    expect(needsFollowUp(job({ status: "Applied", appliedAt: "2026-11-28T00:00:00Z" }), NOW)).toBe(true);
    expect(needsFollowUp(job({ status: "Applied", appliedAt: "2026-12-05T00:00:00Z" }), NOW)).toBe(false);
    expect(needsFollowUp(job({ status: "Interview", appliedAt: "2026-10-01T00:00:00Z" }), NOW)).toBe(false);
  });

  it("picks a safe application link", () => {
    expect(applyUrl(job({ applicationUrl: "https://jobs.acme.se/apply/1" }))).toBe("https://jobs.acme.se/apply/1");
    expect(applyUrl(job({}))).toBe("https://www.linkedin.com/jobs/view/1/");
    expect(applyUrl(job({ jobUrl: "javascript:alert(1)", applicationUrl: "" }))).toBeNull();
  });

  it("computes counts, response rate and follow-ups", () => {
    const s = trackerStats(
      [
        job({ id: "a" }),
        job({ id: "b", status: "Applied", appliedAt: "2026-11-01T00:00:00Z" }),
        job({ id: "c", status: "Interview", appliedAt: "2026-11-10T00:00:00Z" }),
        job({ id: "d", status: "Rejected", appliedAt: "2026-11-10T00:00:00Z", statusHistory: [{ status: "Interview", at: "2026-11-15T00:00:00Z" }] }),
        job({ id: "e", status: "Rejected", appliedAt: "2026-11-10T00:00:00Z" }),
      ],
      NOW,
    );
    expect(s.submitted).toBe(4);
    expect(s.responseRate).toBe(50);
    expect(s.followUps).toBe(1);
    expect(s.byStatus.Rejected).toBe(2);
    expect(trackerStats([job({})], NOW).responseRate).toBeNull();
  });

  it("searches title, company, location and notes", () => {
    const j = job({ notes: "Recruiter: Anna" });
    expect(matchesSearch(j, "acme")).toBe(true);
    expect(matchesSearch(j, "anna")).toBe(true);
    expect(matchesSearch(j, "volvo")).toBe(false);
    expect(matchesSearch(j, "  ")).toBe(true);
  });
});
