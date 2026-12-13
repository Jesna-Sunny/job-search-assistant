import { ExternalLink } from "lucide-react";
import { buttonClass, ComingInPhase, PageHeader } from "@/components/ui";

export const metadata = { title: "Find Jobs" };

export default function FindJobsPage() {
  return (
    <>
      <PageHeader
        title="Find Jobs"
        description="Search LinkedIn yourself, then bring the jobs you like into the app."
        actions={
          <a
            href="https://www.linkedin.com/jobs/"
            target="_blank"
            rel="noopener noreferrer"
            className={buttonClass("primary")}
          >
            <ExternalLink className="size-4" /> OPEN LINKEDIN
          </a>
        }
      />
      <ComingInPhase
        phase={2}
        title="Job search dashboard"
        points={[
          "One-click LinkedIn searches for each of your target titles and locations, with filters for entry level, internships and remote work.",
          "Real Swedish job listings from the free, official JobTech (Arbetsförmedlingen) API, with Gothenburg first.",
          "Edit your titles and locations in Settings.",
        ]}
        link={{ href: "/settings", label: "Edit search targets" }}
      />
    </>
  );
}
