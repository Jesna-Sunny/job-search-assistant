import { Suspense } from "react";
import { PrepareView } from "@/components/prepare-view";

export const metadata = { title: "Prepare application" };

export default function PreparePage() {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-surface-2" />}>
      <PrepareView />
    </Suspense>
  );
}
