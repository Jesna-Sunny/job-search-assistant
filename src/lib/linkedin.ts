// Builds LinkedIn job-search URLs. The user opens them and browses LinkedIn normally;
// the app never scrapes or calls LinkedIn.

export type ExperienceLevel = "internship" | "entry" | "associate";
export type WorkplaceType = "onsite" | "remote" | "hybrid";
export type DatePosted = "any" | "day" | "week" | "month";

export interface LinkedInFilters {
  experience: ExperienceLevel[];
  workplace: WorkplaceType[];
  datePosted: DatePosted;
}

export const DEFAULT_FILTERS: LinkedInFilters = {
  experience: ["internship", "entry"],
  workplace: [],
  datePosted: "week",
};

const EXPERIENCE_CODES: Record<ExperienceLevel, string> = {
  internship: "1",
  entry: "2",
  associate: "3",
};
const WORKPLACE_CODES: Record<WorkplaceType, string> = { onsite: "1", remote: "2", hybrid: "3" };
const DATE_CODES: Record<Exclude<DatePosted, "any">, string> = {
  day: "r86400",
  week: "r604800",
  month: "r2592000",
};

export const LINKEDIN_JOBS_HOME = "https://www.linkedin.com/jobs/";

export function buildLinkedInSearchUrl(
  keywords: string,
  location: string,
  filters: LinkedInFilters,
): string {
  const url = new URL("https://www.linkedin.com/jobs/search/");
  const isRemoteLocation = /^remote$/i.test(location.trim());
  url.searchParams.set("keywords", keywords.trim());
  // "Remote" is a workplace type on LinkedIn, not a place.
  if (location.trim() && !isRemoteLocation) url.searchParams.set("location", location.trim());
  if (filters.experience.length) {
    url.searchParams.set("f_E", filters.experience.map((e) => EXPERIENCE_CODES[e]).join(","));
  }
  const workplace = new Set(filters.workplace);
  if (isRemoteLocation) workplace.add("remote");
  if (workplace.size) {
    url.searchParams.set("f_WT", [...workplace].map((w) => WORKPLACE_CODES[w]).sort().join(","));
  }
  if (filters.datePosted !== "any") url.searchParams.set("f_TPR", DATE_CODES[filters.datePosted]);
  return url.toString();
}

/** Turns LinkedIn job URLs (including search pages with currentJobId) into a stable /jobs/view/ URL. */
export function normalizeJobUrl(raw: string): string {
  try {
    const url = new URL(raw.trim());
    if (/(^|\.)linkedin\.com$/i.test(url.hostname)) {
      const fromParam = url.searchParams.get("currentJobId");
      const fromPath = url.pathname.match(/\/jobs\/view\/(?:[^/]*-)?(\d+)/)?.[1];
      const id = fromParam && /^\d+$/.test(fromParam) ? fromParam : fromPath;
      if (id) return `https://www.linkedin.com/jobs/view/${id}/`;
    }
    url.hash = "";
    return url.toString();
  } catch {
    return raw.trim();
  }
}

/** Only http(s) URLs may be stored or opened. */
export function isSafeHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}
