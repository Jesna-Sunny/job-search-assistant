import { Suspense } from "react";
import { ReviewView } from "@/components/review-view";

export const metadata = { title: "Final review" };

export default function ReviewPage() {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-surface-2" />}>
      <ReviewView />
    </Suspense>
  );
}
