// JobTech JobSearch API (Arbetsförmedlingen, the Swedish Public Employment Service).
// Free and official: https://jobsearch.api.jobtechdev.se
// Responses are parsed defensively: unknown or missing fields never crash the app.

import { z } from "zod";

export const JOBTECH_BASE = "https://jobsearch.api.jobtechdev.se";

export const searchParamsSchema = z.object({
  q: z.string().trim().min(1).max(200),
  location: z.string().trim().max(100).optional().default(""),
  remote: z.boolean().optional().default(false),
  offset: z.number().int().min(0).max(1900).optional().default(0),
  limit: z.number().int().min(1).max(50).optional().default(20),
});

export type JobTechSearchParams = z.infer<typeof searchParamsSchema>;

const str = z.string().nullish();

const hitSchema = z.looseObject({
  id: z.union([z.string(), z.number()]).transform(String),
  headline: str,
  webpage_url: str,
  publication_date: str,
  application_deadline: str,
  employer: z.looseObject({ name: str, workplace: str }).nullish(),
  workplace_address: z
    .looseObject({ municipality: str, city: str, region: str, country: str })
    .nullish(),
  description: z.looseObject({ text: str }).nullish(),
  application_details: z.looseObject({ url: str, email: str }).nullish(),
  employment_type: z.looseObject({ label: str }).nullish(),
  working_hours_type: z.looseObject({ label: str }).nullish(),
});

const responseSchema = z.looseObject({
  total: z.looseObject({ value: z.number() }).nullish(),
  hits: z.array(z.unknown()).default([]),
});

export interface JobTechJob {
  id: string;
  title: string;
  company: string;
  location: string;
  description: string;
  jobUrl: string;
  applicationUrl: string;
  publishedAt: string | null;
  deadline: string | null;
  employmentType: string | null;
}

export interface JobTechResult {
  total: number;
  jobs: JobTechJob[];
}

function clean(s: string | null | undefined): string {
  return (s ?? "").trim();
}

function httpUrl(s: string | null | undefined): string {
  const v = clean(s);
  return /^https?:\/\//i.test(v) ? v : "";
}

export function buildJobTechUrl(p: JobTechSearchParams): string {
  const url = new URL("/search", JOBTECH_BASE);
  // Free-text search matches place names too, so the location goes into the query.
  const q = [p.q, p.location && !/^remote$/i.test(p.location) ? p.location : ""]
    .filter(Boolean)
    .join(" ");
  url.searchParams.set("q", q);
  if (p.remote || /^remote$/i.test(p.location)) url.searchParams.set("remote", "true");
  url.searchParams.set("offset", String(p.offset));
  url.searchParams.set("limit", String(p.limit));
  url.searchParams.set("sort", "pubdate-desc");
  return url.toString();
}

/** Converts a raw API response into the app's job shape. Skips hits that can't be read. */
export function normalizeJobTechResponse(raw: unknown): JobTechResult {
  const parsed = responseSchema.safeParse(raw);
  if (!parsed.success) throw new Error("Unexpected response from JobTech.");
  const jobs: JobTechJob[] = [];
  for (const h of parsed.data.hits) {
    const r = hitSchema.safeParse(h);
    if (!r.success) continue;
    const hit = r.data;
    const title = clean(hit.headline);
    if (!title) continue;
    const addr = hit.workplace_address;
    const location = [clean(addr?.municipality) || clean(addr?.city), clean(addr?.region)]
      .filter((v, i, a) => v && a.indexOf(v) === i)
      .join(", ");
    const jobUrl =
      httpUrl(hit.webpage_url) || `https://arbetsformedlingen.se/platsbanken/annonser/${hit.id}`;
    jobs.push({
      id: hit.id,
      title,
      company: clean(hit.employer?.name) || clean(hit.employer?.workplace),
      location: location || clean(addr?.country),
      description: clean(hit.description?.text),
      jobUrl,
      applicationUrl: httpUrl(hit.application_details?.url) || jobUrl,
      publishedAt: clean(hit.publication_date) || null,
      deadline: clean(hit.application_deadline) || null,
      employmentType:
        [clean(hit.employment_type?.label), clean(hit.working_hours_type?.label)]
          .filter(Boolean)
          .join(" · ") || null,
    });
  }
  return { total: parsed.data.total?.value ?? jobs.length, jobs };
}
