import { Suspense } from "react";
import { JobDetailView } from "@/components/job-detail-view";

export const metadata = { title: "Job" };

export default function JobPage() {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-surface-2" />}>
      <JobDetailView />
    </Suspense>
  );
}
