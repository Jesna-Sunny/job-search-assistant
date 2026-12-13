import { Suspense } from "react";
import { ProjectDetailView } from "@/components/project-detail-view";

export const metadata = { title: "Project" };

export default function ProjectPage() {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-surface-2" />}>
      <ProjectDetailView />
    </Suspense>
  );
}
