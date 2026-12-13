import { PageHeader } from "@/components/ui";
import { CvManager } from "@/components/cv-manager";

export const metadata = { title: "My CV" };

export default function CvPage() {
  return (
    <>
      <PageHeader
        title="My CV"
        description="Upload your CV once. It's read inside your browser and stored only on this device. Every later analysis uses it as the source of truth."
      />
      <CvManager />
    </>
  );
}
