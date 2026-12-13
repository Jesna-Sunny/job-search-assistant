import { Suspense } from "react";
import { AnalyzerView } from "@/components/analyzer-view";

export const metadata = { title: "AI CV Analyzer" };

export default function AnalyzerPage() {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-surface-2" />}>
      <AnalyzerView />
    </Suspense>
  );
}
