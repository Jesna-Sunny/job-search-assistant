import { ComingInPhase, PageHeader } from "@/components/ui";

export const metadata = { title: "Saved Jobs" };

export default function SavedJobsPage() {
  return (
    <>
      <PageHeader title="Saved Jobs" description="Jobs you've captured from LinkedIn or JobTech." />
      <ComingInPhase
        phase={2}
        title="Capture and save jobs"
        points={[
          "Paste a job description and save its title, company, location, job URL and application URL.",
          "Chrome extension: click once on a LinkedIn job you're viewing to send it here.",
          "Instant keyword match against your CV, computed in the app with no AI.",
        ]}
      />
    </>
  );
}
