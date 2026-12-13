import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { JobAssistantDB } from "@/lib/db";
import { deleteJob, quickMatch, saveJob, setJobStatus, type JobInput } from "@/lib/jobs";
import { decodeCapture, encodeCapture } from "@/lib/capture";
// The extension's own encoder must produce links the app can read.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const ext = require("../extension/extract.js");

let db: JobAssistantDB;
beforeEach(async () => {
  db = new JobAssistantDB(`jobs-${Math.random()}`);
  await db.open();
});

const valid: JobInput = {
  title: "Junior Developer", company: "Acme AB", location: "Gothenburg",
  description: "We are looking for a junior developer with Python, Angular and Docker experience.",
  jobUrl: "https://www.linkedin.com/jobs/search/?currentJobId=4011111111", applicationUrl: "",
};

describe("saveJob", () => {
  it("saves with a normalized URL and defaults the application URL", async () => {
    const r = await saveJob(valid, "manual", db);
    expect(r.ok && !r.duplicate).toBe(true);
    const job = (await db.jobs.toArray())[0];
    expect(job.jobUrl).toBe("https://www.linkedin.com/jobs/view/4011111111/");
    expect(job.applicationUrl).toBe(job.jobUrl);
    expect(job.status).toBe("Saved");
  });
  it("detects duplicates by job URL", async () => {
    await saveJob(valid, "manual", db);
    const r = await saveJob({ ...valid, jobUrl: "https://se.linkedin.com/jobs/view/4011111111/" }, "extension", db);
    expect(r.ok && r.duplicate).toBe(true);
    expect(await db.jobs.count()).toBe(1);
  });
  it("returns field errors for bad input", async () => {
    const r = await saveJob({ ...valid, title: " ", description: "too short", jobUrl: "javascript:alert(1)" }, "manual", db);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(Object.keys(r.errors).sort()).toEqual(["description", "jobUrl", "title"]);
    expect(await db.jobs.count()).toBe(0);
  });
});

describe("setJobStatus / deleteJob", () => {
  it("records the first applied date and deletes related CV versions", async () => {
    const r = await saveJob(valid, "manual", db);
    if (!r.ok) throw new Error();
    await setJobStatus(r.id, "Applied", db);
    const applied = (await db.jobs.get(r.id))!.appliedAt;
    expect(applied).toBeTruthy();
    await setJobStatus(r.id, "Interview", db);
    expect((await db.jobs.get(r.id))!.appliedAt).toBe(applied);
    await db.cvVersions.put({ id: "v", jobId: r.id, kind: "optimized", content: "", createdAt: "" });
    await deleteJob(r.id, db);
    expect(await db.jobs.count()).toBe(0);
    expect(await db.cvVersions.count()).toBe(0);
  });
});

describe("quickMatch", () => {
  it("counts matches from the CV text and confirmed skills", () => {
    const m = quickMatch(valid.description, "Developer with Python experience", ["Angular"]);
    expect(m.jobSkills.sort()).toEqual(["Angular", "Docker", "Python"]);
    expect(m.matched.sort()).toEqual(["Angular", "Python"]);
    expect(m.missing).toEqual(["Docker"]);
    expect(m.percent).toBe(67);
  });
  it("returns null percent when no known skills are found", () => {
    expect(quickMatch("Great team, nice office", "cv", []).percent).toBeNull();
  });
});

describe("capture handoff", () => {
  const payload = { v: 1 as const, title: "Utvecklare – Göteborg 🚀", company: "Åkerö AB", location: "Göteborg",
    description: "Beskrivning med åäö", jobUrl: "https://www.linkedin.com/jobs/view/1/", applicationUrl: "" };
  it("round-trips through the app's encoder", () => {
    expect(decodeCapture("#capture=" + encodeCapture(payload))).toEqual(payload);
  });
  it("reads links made by the extension's encoder", () => {
    expect(decodeCapture("#capture=" + ext.encodeCapture(payload))).toEqual(payload);
  });
  it("rejects garbage", () => {
    expect(decodeCapture("#capture=%%%")).toBeNull();
    expect(decodeCapture("#other=1")).toBeNull();
    expect(decodeCapture("#capture=" + encodeCapture({ ...payload, v: 2 } as never))).toBeNull();
  });
  it("extension only allows https or localhost app addresses", () => {
    expect(ext.isAllowedAppUrl("https://my-app.vercel.app")).toBe(true);
    expect(ext.isAllowedAppUrl("http://localhost:3000")).toBe(true);
    expect(ext.isAllowedAppUrl("http://evil.example.com")).toBe(false);
    expect(ext.isAllowedAppUrl("javascript:alert(1)")).toBe(false);
  });
});
