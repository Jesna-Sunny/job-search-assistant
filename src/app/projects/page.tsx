import { ComingInPhase, PageHeader } from "@/components/ui";

export const metadata = { title: "Project Generator" };

export default function ProjectsPage() {
  return (
    <>
      <PageHeader
        title="Project Generator"
        description="Portfolio projects that fill the gaps a job description reveals."
      />
      <ComingInPhase
        phase={5}
        title="Portfolio project generator"
        points={[
          "Project ideas based on the skills a job asks for that your CV doesn't show yet.",
          "After you approve one: specification, source code, tests, README and install steps.",
          "Always presented as a personal portfolio project, never as work experience.",
        ]}
      />
    </>
  );
}
