// Transparent, deterministic CV match score out of 100.
// Claude only extracts what the job asks for (Phase 3). This file does all the
// counting, so the same CV and job always give the same score, and every point
// can be traced back to a requirement. It is an estimate of how well the CV text
// matches the job description, not an ATS score or a hiring prediction.

import type { AnalysisData, VerifiedCheck } from "./analysis";
import { textMentionsSkill } from "./skills";

export const WEIGHTS = { technical: 40, experience: 25, qualifications: 15, keywords: 20 } as const;

export type ComponentKey = keyof typeof WEIGHTS;

export interface ScoreItem {
  label: string;
  weight: number; // points this item is worth relative to others in its component
  earned: number; // 0..weight
  note: string;
}

export interface ScoreComponent {
  key: ComponentKey;
  title: string;
  maxPoints: number;
  /** null when nothing could be assessed for this part */
  points: number | null;
  method: string;
  items: ScoreItem[];
}

export interface MatchScore {
  total: number; // 0..100
  components: ScoreComponent[];
  /** Explains any parts left out of the total. */
  notes: string[];
}

function uniq(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const i = raw.trim();
    const k = i.toLowerCase();
    if (i && !seen.has(k)) {
      seen.add(k);
      out.push(i);
    }
  }
  return out;
}

function round1(n: number) {
  return Math.round(n * 10) / 10;
}

function component(
  key: ComponentKey,
  title: string,
  method: string,
  items: ScoreItem[],
): ScoreComponent {
  const totalWeight = items.reduce((s, i) => s + i.weight, 0);
  const earned = items.reduce((s, i) => s + i.earned, 0);
  return {
    key,
    title,
    maxPoints: WEIGHTS[key],
    points: totalWeight ? round1((earned / totalWeight) * WEIGHTS[key]) : null,
    method,
    items,
  };
}

function technical(req: AnalysisData["requirements"], cvText: string): ScoreComponent {
  const preferred = uniq(req.preferred_skills);
  const preferredLower = new Set(preferred.map((p) => p.toLowerCase()));
  const required = uniq([
    ...req.required_skills,
    ...req.programming_languages,
    ...req.frameworks,
    ...req.tools,
  ]).filter((r) => !preferredLower.has(r.toLowerCase()));

  const items: ScoreItem[] = [
    ...required.map((skill) => {
      const found = textMentionsSkill(cvText, skill);
      return { label: skill, weight: 2, earned: found ? 2 : 0, note: found ? "Required · in CV" : "Required · not in CV" };
    }),
    ...preferred.map((skill) => {
      const found = textMentionsSkill(cvText, skill);
      return { label: skill, weight: 1, earned: found ? 1 : 0, note: found ? "Preferred · in CV" : "Preferred · not in CV" };
    }),
  ];
  return component(
    "technical",
    "Technical skills",
    "Each required skill, language, framework or tool is worth 2 points and each preferred skill 1 point. A skill counts only when it is written in the CV.",
    items,
  );
}

const STATUS_VALUE = { met: 1, partial: 0.5, not_met: 0 } as const;
const STATUS_LABEL = { met: "Met", partial: "Partly met", not_met: "Not met" } as const;

function checksComponent(
  key: "experience" | "qualifications",
  checks: VerifiedCheck[],
  listed: string[],
): ScoreComponent {
  const type = key === "experience" ? "experience" : "education";
  const mine = checks.filter((c) => c.type === type);
  const items: ScoreItem[] = mine.map((c) => ({
    label: c.requirement,
    weight: 1,
    earned: STATUS_VALUE[c.effectiveStatus],
    note:
      c.status !== c.effectiveStatus
        ? `${STATUS_LABEL[c.status]} according to Claude, but its quote isn't in the CV, so counted as not met`
        : STATUS_LABEL[c.effectiveStatus],
  }));
  const comp = component(
    key,
    key === "experience" ? "Experience" : "Qualifications",
    `Each ${type} requirement counts equally: met = full, partly met = half, not met = zero. "Met" needs a quote from the CV that the app could find.`,
    items,
  );
  // The job lists no requirement of this kind: nothing to miss.
  if (!mine.length && !listed.length) {
    return {
      ...comp,
      points: WEIGHTS[key],
      method: `The job lists no ${type} requirements, so this part gets full points.`,
    };
  }
  return comp;
}

function keywords(req: AnalysisData["requirements"], cvText: string): ScoreComponent {
  const items: ScoreItem[] = uniq(req.keywords).map((k) => {
    const found = textMentionsSkill(cvText, k);
    return { label: k, weight: 1, earned: found ? 1 : 0, note: found ? "In CV" : "Not in CV" };
  });
  return component(
    "keywords",
    "Keywords",
    "Share of the job's important keywords that appear in the CV as whole words.",
    items,
  );
}

/**
 * Scores a CV text against an analysis. Experience and qualification checks come from the
 * analysis (verified against the original CV). Optimization may not change facts, so those
 * checks also apply to the optimized CV.
 */
export function scoreCv(
  requirements: AnalysisData["requirements"],
  checks: VerifiedCheck[],
  cvText: string,
): MatchScore {
  const components = [
    technical(requirements, cvText),
    checksComponent("experience", checks, requirements.experience),
    checksComponent("qualifications", checks, requirements.education),
    keywords(requirements, cvText),
  ];
  const assessed = components.filter((c) => c.points !== null);
  const maxAssessed = assessed.reduce((s, c) => s + c.maxPoints, 0);
  const earned = assessed.reduce((s, c) => s + (c.points ?? 0), 0);
  const notes: string[] = [];
  const skipped = components.filter((c) => c.points === null);
  if (skipped.length) {
    notes.push(
      `Not assessed: ${skipped.map((c) => c.title).join(", ")}. The total is scaled to the parts that could be assessed. ${
        skipped.some((c) => c.key === "experience" || c.key === "qualifications")
          ? "Run the analysis again to include experience and qualifications."
          : ""
      }`.trim(),
    );
  }
  return {
    total: maxAssessed ? Math.round((earned / maxAssessed) * 100) : 0,
    components,
    notes,
  };
}
