"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { getDb } from "@/lib/db";
import { builtProjectsText } from "@/lib/prepare";

/** Text describing the projects the user marked as built ("" while loading or when none). */
export function useBuiltProjectsText(): string {
  return (
    useLiveQuery(async () => builtProjectsText(await getDb().projects.filter((p) => !!p.builtAt).toArray()), []) ?? ""
  );
}
