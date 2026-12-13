import { describe, expect, it } from "vitest";
import { buildLinkedInSearchUrl, DEFAULT_FILTERS, isSafeHttpUrl, normalizeJobUrl } from "@/lib/linkedin";

describe("buildLinkedInSearchUrl", () => {
  it("builds a search with keywords, location and filters", () => {
    const u = new URL(buildLinkedInSearchUrl("Python Developer", "Gothenburg, Sweden", DEFAULT_FILTERS));
    expect(u.origin + u.pathname).toBe("https://www.linkedin.com/jobs/search/");
    expect(u.searchParams.get("keywords")).toBe("Python Developer");
    expect(u.searchParams.get("location")).toBe("Gothenburg, Sweden");
    expect(u.searchParams.get("f_E")).toBe("1,2");
    expect(u.searchParams.get("f_TPR")).toBe("r604800");
    expect(u.searchParams.has("f_WT")).toBe(false);
  });
  it("treats 'Remote' as a workplace filter, not a place", () => {
    const u = new URL(buildLinkedInSearchUrl("AI Engineer", "Remote", { experience: [], workplace: ["hybrid"], datePosted: "any" }));
    expect(u.searchParams.has("location")).toBe(false);
    expect(u.searchParams.get("f_WT")).toBe("2,3");
    expect(u.searchParams.has("f_E")).toBe(false);
    expect(u.searchParams.has("f_TPR")).toBe(false);
  });
});

describe("normalizeJobUrl", () => {
  it("normalizes LinkedIn job URLs", () => {
    expect(normalizeJobUrl("https://www.linkedin.com/jobs/search/?currentJobId=4012345678&keywords=x")).toBe("https://www.linkedin.com/jobs/view/4012345678/");
    expect(normalizeJobUrl("https://se.linkedin.com/jobs/view/junior-developer-at-acme-4012345678?trk=abc")).toBe("https://www.linkedin.com/jobs/view/4012345678/");
    expect(normalizeJobUrl("https://www.linkedin.com/jobs/view/4012345678/?refId=1")).toBe("https://www.linkedin.com/jobs/view/4012345678/");
  });
  it("keeps other URLs but drops the fragment", () => {
    expect(normalizeJobUrl("https://careers.example.com/job/1#apply")).toBe("https://careers.example.com/job/1");
  });
});

describe("isSafeHttpUrl", () => {
  it("allows only http and https", () => {
    expect(isSafeHttpUrl("https://example.com")).toBe(true);
    expect(isSafeHttpUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeHttpUrl("data:text/html,hi")).toBe(false);
    expect(isSafeHttpUrl("not a url")).toBe(false);
  });
});
