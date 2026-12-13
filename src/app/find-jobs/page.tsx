import { ExternalLink } from "lucide-react";
import { buttonClass, PageHeader } from "@/components/ui";
import { FindJobsView } from "@/components/find-jobs-view";
import { LINKEDIN_JOBS_HOME } from "@/lib/linkedin";

export const metadata = { title: "Find Jobs" };

export default function FindJobsPage() {
  return (
    <>
      <PageHeader
        title="Find Jobs"
        description="Search LinkedIn yourself, or browse real Swedish job ads, then save the ones you like."
        actions={
          <a
            href={LINKEDIN_JOBS_HOME}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonClass("primary")}
          >
            <ExternalLink className="size-4" /> OPEN LINKEDIN
          </a>
        }
      />
      <FindJobsView />
    </>
  );
}
