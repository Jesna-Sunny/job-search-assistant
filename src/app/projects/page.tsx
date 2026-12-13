import { Suspense } from "react";
import { ProjectsView } from "@/components/projects-view";

export const metadata = { title: "Project Generator" };

export default function ProjectsPage() {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-surface-2" />}>
      <ProjectsView />
    </Suspense>
  );
}
