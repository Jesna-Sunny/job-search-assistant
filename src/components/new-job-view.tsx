"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Puzzle } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { decodeCapture, type CapturePayload } from "@/lib/capture";
import { saveJob } from "@/lib/jobs";
import { Card } from "./ui";
import { EMPTY_JOB, JobForm } from "./job-form";

const noop = () => () => {};

export function NewJobView() {
  // The capture data lives in the URL fragment, which only exists in the browser.
  const isClient = useSyncExternalStore(noop, () => true, () => false);
  if (!isClient) return <div className="h-96 animate-pulse rounded-2xl bg-surface-2" />;
  return <NewJobForm />;
}

function NewJobForm() {
  const router = useRouter();
  const [capture] = useState<CapturePayload | null>(() => decodeCapture(window.location.hash));
  const [duplicateId, setDuplicateId] = useState<string | null>(null);

  // Remove the job data from the address bar and history once it has been read.
  useEffect(() => {
    if (window.location.hash) {
      history.replaceState(null, "", window.location.pathname + window.location.search);
    }
  }, []);

  const initial = capture
    ? {
        title: capture.title,
        company: capture.company,
        location: capture.location,
        description: capture.description,
        jobUrl: capture.jobUrl,
        applicationUrl: capture.applicationUrl,
      }
    : EMPTY_JOB;

  return (
    <div className="flex flex-col gap-4">
      {capture && (
        <div className="animate-fade-up flex items-start gap-3 rounded-2xl border border-accent/30 bg-accent-soft p-4 text-sm">
          <Puzzle className="mt-0.5 size-4 shrink-0 text-accent" />
          <p>
            Filled in from the Chrome extension. Check every field, because job pages change
            their layout often, then press <strong>Save job</strong>.
          </p>
        </div>
      )}
      {duplicateId && (
        <p role="status" className="rounded-xl bg-warning/10 px-4 py-3 text-sm text-warning">
          You already saved this job.{" "}
          <Link href={`/saved-jobs/view?id=${duplicateId}`} className="font-medium underline">
            Open it
          </Link>
        </p>
      )}
      <Card>
        <JobForm
          initial={initial}
          submitLabel="Save job"
          onCancel={() => router.push("/saved-jobs")}
          onSubmit={async (values) => {
            const res = await saveJob(values, capture ? "extension" : "manual");
            if (!res.ok) return res.errors;
            if (res.duplicate) {
              setDuplicateId(res.id);
              return;
            }
            router.push(`/saved-jobs/view?id=${res.id}`);
          }}
        />
      </Card>
    </div>
  );
}
