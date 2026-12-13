// Server-side proxy for the JobTech JobSearch API. Keeps the browser from calling a
// third-party API directly and validates every input. No API key is needed.

import { buildJobTechUrl, normalizeJobTechResponse, searchParamsSchema } from "@/lib/jobtech";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }
  const params = searchParamsSchema.safeParse(body);
  if (!params.success) {
    return Response.json({ error: "Enter a job title or keyword (max 200 characters)." }, { status: 400 });
  }

  try {
    const res = await fetch(buildJobTechUrl(params.data), {
      headers: { accept: "application/json", "user-agent": "job-search-assistant" },
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
    if (!res.ok) {
      return Response.json(
        { error: `JobTech returned an error (${res.status}). Try again in a minute.` },
        { status: 502 },
      );
    }
    return Response.json(normalizeJobTechResponse(await res.json()));
  } catch (e) {
    const timeout = e instanceof Error && e.name === "TimeoutError";
    return Response.json(
      { error: timeout ? "JobTech took too long to answer. Try again." : "Couldn't reach JobTech." },
      { status: 502 },
    );
  }
}
