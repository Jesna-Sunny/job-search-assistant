import Link from "next/link";
import { Plus } from "lucide-react";
import { buttonClass, PageHeader } from "@/components/ui";
import { SavedJobsView } from "@/components/saved-jobs-view";

export const metadata = { title: "Saved Jobs" };

export default function SavedJobsPage() {
  return (
    <>
      <PageHeader
        title="Saved Jobs"
        description="Jobs you've captured. The keyword match is a quick check computed in the app without AI. The full match score comes with the AI analysis."
        actions={
          <Link href="/saved-jobs/new" className={buttonClass("primary")}>
            <Plus className="size-4" /> Add job
          </Link>
        }
      />
      <SavedJobsView />
    </>
  );
}
