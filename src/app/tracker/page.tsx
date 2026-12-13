import { ComingInPhase, PageHeader } from "@/components/ui";
import { APPLICATION_STATUSES } from "@/lib/types";

export const metadata = { title: "Application Tracker" };

export default function TrackerPage() {
  return (
    <>
      <PageHeader title="Application Tracker" description="Follow every application from saved to offer." />
      <ComingInPhase
        phase={7}
        title="Application tracking"
        points={[
          `Statuses: ${APPLICATION_STATUSES.join(", ")}.`,
          "Job details, CV versions, scores, project links, dates and notes in one place.",
          "Final review screen with an OPEN APPLICATION button. You always submit applications yourself.",
        ]}
      />
    </>
  );
}
