import { PageHeader } from "@/components/ui";
import { NewJobView } from "@/components/new-job-view";

export const metadata = { title: "Add job" };

export default function NewJobPage() {
  return (
    <>
      <PageHeader
        title="Add a job"
        description="Paste the job details from LinkedIn or any job site. Fields sent by the Chrome extension are filled in for you to check."
      />
      <NewJobView />
    </>
  );
}
