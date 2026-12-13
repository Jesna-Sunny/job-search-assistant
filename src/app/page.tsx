import { PageHeader } from "@/components/ui";
import { DashboardView } from "@/components/dashboard-view";

export const metadata = { title: "Dashboard" };

export default function DashboardPage() {
  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Your job search at a glance. Every number here is counted from records you saved. Nothing is estimated or made up."
      />
      <DashboardView />
    </>
  );
}
