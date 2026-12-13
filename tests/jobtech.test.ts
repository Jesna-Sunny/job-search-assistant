import { describe, expect, it } from "vitest";
import { buildJobTechUrl, normalizeJobTechResponse, searchParamsSchema } from "@/lib/jobtech";

// Shaped like the documented JobTech JobSearch /search response (trimmed, fictional values).
const sample = {
  total: { value: 2 },
  hits: [
    {
      id: "29999999",
      headline: "Junior Python-utvecklare",
      webpage_url: "https://arbetsformedlingen.se/platsbanken/annonser/29999999",
      publication_date: "2026-12-01T10:00:00",
      application_deadline: "2026-12-31T23:59:59",
      employer: { name: "Exempel AB", workplace: "Exempel AB Göteborg" },
      workplace_address: { municipality: "Göteborg", region: "Västra Götalands län", country: "Sverige" },
      description: { text: "Vi söker en junior utvecklare med Python och Django." },
      application_details: { url: "https://jobs.example.se/apply/1", email: null },
      employment_type: { label: "Vanlig anställning" },
      working_hours_type: { label: "Heltid" },
      extra_unknown_field: { anything: true },
    },
    { id: 123, headline: "Minimal ad", employer: null, workplace_address: null, description: null },
    { id: "bad", headline: "" },
    "not an object",
  ],
};

describe("normalizeJobTechResponse", () => {
  it("maps ads into the app's job shape", () => {
    const r = normalizeJobTechResponse(sample);
    expect(r.total).toBe(2);
    expect(r.jobs).toHaveLength(2);
    expect(r.jobs[0]).toEqual({
      id: "29999999",
      title: "Junior Python-utvecklare",
      company: "Exempel AB",
      location: "Göteborg, Västra Götalands län",
      description: "Vi söker en junior utvecklare med Python och Django.",
      jobUrl: "https://arbetsformedlingen.se/platsbanken/annonser/29999999",
      applicationUrl: "https://jobs.example.se/apply/1",
      publishedAt: "2026-12-01T10:00:00",
      deadline: "2026-12-31T23:59:59",
      employmentType: "Vanlig anställning · Heltid",
    });
  });
  it("fills safe defaults for missing fields", () => {
    const j = normalizeJobTechResponse(sample).jobs[1];
    expect(j.id).toBe("123");
    expect(j.jobUrl).toBe("https://arbetsformedlingen.se/platsbanken/annonser/123");
    expect(j.applicationUrl).toBe(j.jobUrl);
    expect(j.company).toBe("");
  });
  it("rejects responses that aren't search results", () => {
    expect(() => normalizeJobTechResponse("oops")).toThrow();
  });
  it("ignores non-http application links", () => {
    const r = normalizeJobTechResponse({ hits: [{ id: "1", headline: "X", application_details: { url: "javascript:alert(1)" } }] });
    expect(r.jobs[0].applicationUrl).toBe("https://arbetsformedlingen.se/platsbanken/annonser/1");
  });
});

describe("buildJobTechUrl", () => {
  it("puts the city in the free-text query and adds remote", () => {
    const u = new URL(buildJobTechUrl(searchParamsSchema.parse({ q: "Python Developer", location: "Göteborg", remote: true })));
    expect(u.hostname).toBe("jobsearch.api.jobtechdev.se");
    expect(u.pathname).toBe("/search");
    expect(u.searchParams.get("q")).toBe("Python Developer Göteborg");
    expect(u.searchParams.get("remote")).toBe("true");
    expect(u.searchParams.get("limit")).toBe("20");
  });
  it("validates input", () => {
    expect(searchParamsSchema.safeParse({ q: "" }).success).toBe(false);
    expect(searchParamsSchema.safeParse({ q: "x".repeat(201) }).success).toBe(false);
    expect(searchParamsSchema.safeParse({ q: "x", limit: 500 }).success).toBe(false);
  });
});
