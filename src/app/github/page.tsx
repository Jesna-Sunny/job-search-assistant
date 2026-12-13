import { ComingInPhase, PageHeader } from "@/components/ui";

export const metadata = { title: "GitHub Projects" };

export default function GithubPage() {
  return (
    <>
      <PageHeader title="GitHub Projects" description="Publish your portfolio projects to GitHub." />
      <ComingInPhase
        phase={6}
        title="GitHub integration"
        points={[
          "Connect your GitHub account securely.",
          "Create or pick a repository, review every file and change.",
          "Nothing is committed or pushed until you approve it. Secrets are blocked automatically.",
        ]}
      />
    </>
  );
}
