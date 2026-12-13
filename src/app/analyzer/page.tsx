import { ComingInPhase, PageHeader } from "@/components/ui";

export const metadata = { title: "AI CV Analyzer" };

export default function AnalyzerPage() {
  return (
    <>
      <PageHeader
        title="AI CV Analyzer"
        description="Compare a job description with your CV and tailor your CV to it."
      />
      <div className="grid gap-6 md:grid-cols-2">
        <ComingInPhase
          phase={3}
          title="Job and gap analysis"
          points={[
            "Copy a ready-made prompt into Claude and paste the answer back.",
            "Required and preferred skills, languages, frameworks, tools, education and experience.",
            "Matching skills, missing keywords and improvement ideas, each backed by text from your CV.",
          ]}
        />
        <ComingInPhase
          phase={4}
          title="OPTIMIZE MY CV and match score"
          points={[
            "A version of your CV tailored to the job and ATS-friendly. Your original stays unchanged.",
            "Every claim is checked against your CV and confirmed skills.",
            "Original vs optimized scores out of 100, with every point explained.",
            "Download as PDF and DOCX.",
          ]}
        />
      </div>
    </>
  );
}
