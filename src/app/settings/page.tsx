import { PageHeader } from "@/components/ui";
import { SettingsView } from "@/components/settings-view";

export const metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" description="Job search targets, AI mode and your data." />
      <SettingsView />
    </>
  );
}
