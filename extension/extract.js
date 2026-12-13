// Runs inside the job page ONLY when the user clicks the extension.
// Reads what's visible on the current page; it never follows links or loads other pages.
// Must stay self-contained: Chrome serializes this function into the page.
function extractJobFromPage() {
  const text = (el) => (el ? (el.innerText || el.textContent || "").replace(/\s+\n/g, "\n").trim() : "");
  const first = (selectors) => {
    for (const s of selectors) {
      const el = document.querySelector(s);
      const t = text(el);
      if (t) return t;
    }
    return "";
  };
  const stripHtml = (html) => {
    const div = document.createElement("div");
    div.innerHTML = String(html || "").replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|li|h\d)>/gi, "\n");
    return (div.textContent || "").replace(/\n{3,}/g, "\n\n").trim();
  };

  const result = { title: "", company: "", location: "", description: "", jobUrl: location.href, applicationUrl: "", method: [] };

  // 1. Structured data (schema.org JobPosting), used by many job sites.
  for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const data = JSON.parse(s.textContent || "");
      const items = [].concat(data, data && data["@graph"] ? data["@graph"] : []);
      const job = items.find((i) => i && (i["@type"] === "JobPosting" || (Array.isArray(i["@type"]) && i["@type"].includes("JobPosting"))));
      if (job) {
        result.title = String(job.title || "").trim();
        const org = job.hiringOrganization;
        result.company = String((org && (org.name || org)) || "").trim();
        const locs = [].concat(job.jobLocation || []);
        const addr = locs[0] && locs[0].address;
        if (addr) result.location = [addr.addressLocality, addr.addressRegion, addr.addressCountry && (addr.addressCountry.name || addr.addressCountry)].filter(Boolean).join(", ");
        if (job.jobLocationType === "TELECOMMUTE") result.location = (result.location ? result.location + " · " : "") + "Remote";
        result.description = stripHtml(job.description);
        if (job.url) result.jobUrl = String(job.url);
        result.method.push("structured data");
        break;
      }
    } catch (e) { /* ignore invalid JSON-LD */ }
  }

  // 2. LinkedIn job pages (logged-in and public layouts).
  if (/(^|\.)linkedin\.com$/.test(location.hostname)) {
    const t = first([".job-details-jobs-unified-top-card__job-title h1", ".job-details-jobs-unified-top-card__job-title", ".jobs-unified-top-card__job-title", "h1.top-card-layout__title", "h1.topcard__title"]);
    const c = first([".job-details-jobs-unified-top-card__company-name a", ".job-details-jobs-unified-top-card__company-name", ".jobs-unified-top-card__company-name", "a.topcard__org-name-link", ".topcard__flavor"]);
    const l = first([".job-details-jobs-unified-top-card__primary-description-container", ".job-details-jobs-unified-top-card__bullet", ".jobs-unified-top-card__bullet", ".topcard__flavor--bullet"]);
    const d = first(["#job-details", ".jobs-description__content", ".jobs-box__html-content", ".show-more-less-html__markup", ".description__text"]);
    if (t) result.title = t;
    if (c) result.company = c.split("\n")[0].trim();
    if (l) result.location = l.split("·")[0].split("\n")[0].trim();
    if (d) result.description = d.replace(/^About the job\s*/i, "");
    if (t || d) result.method.push("LinkedIn page");
    const id = new URL(location.href).searchParams.get("currentJobId") || (location.pathname.match(/\/jobs\/view\/(?:[^/]*-)?(\d+)/) || [])[1];
    if (id && /^\d+$/.test(id)) result.jobUrl = "https://www.linkedin.com/jobs/view/" + id + "/";
  }

  // 3. Fallbacks for any other page.
  if (!result.title) result.title = first(["h1"]) || document.title;

  // 4. If the user selected text, that is their explicit choice of description.
  const selection = String(window.getSelection ? window.getSelection() : "").trim();
  if (selection.length > 100) {
    result.description = selection;
    result.method.push("your selected text");
  }

  const cap = (s, n) => String(s || "").slice(0, n);
  return {
    title: cap(result.title, 300),
    company: cap(result.company, 300),
    location: cap(result.location, 300),
    description: cap(result.description, 100000),
    jobUrl: /^https?:\/\//.test(result.jobUrl) ? cap(result.jobUrl, 2000) : "",
    applicationUrl: "",
    method: result.method,
  };
}

// Same encoding the app uses: base64url of UTF-8 JSON.
function encodeCapture(payload) {
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function isAllowedAppUrl(raw) {
  try {
    const u = new URL(raw);
    return u.protocol === "https:" || (u.protocol === "http:" && (u.hostname === "localhost" || u.hostname === "127.0.0.1"));
  } catch (e) {
    return false;
  }
}

if (typeof module !== "undefined") module.exports = { extractJobFromPage, encodeCapture, isAllowedAppUrl };
