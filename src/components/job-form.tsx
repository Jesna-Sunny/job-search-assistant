"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import type { JobInput } from "@/lib/jobs";
import { Button } from "./ui";

export const EMPTY_JOB: JobInput = {
  title: "",
  company: "",
  location: "",
  description: "",
  jobUrl: "",
  applicationUrl: "",
};

const inputClass =
  "w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-accent aria-[invalid=true]:border-danger";

function Field({
  label,
  name,
  error,
  hint,
  children,
}: {
  label: string;
  name: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={name} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      {children}
      {hint && !error && <p className="mt-1 text-xs text-muted">{hint}</p>}
      {error && (
        <p id={`${name}-error`} className="mt-1 text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

export function JobForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial: JobInput;
  submitLabel: string;
  onSubmit: (v: JobInput) => Promise<Partial<Record<keyof JobInput, string>> | void>;
  onCancel?: () => void;
}) {
  const [values, setValues] = useState<JobInput>(initial);
  const [errors, setErrors] = useState<Partial<Record<keyof JobInput, string>>>({});
  const [busy, setBusy] = useState(false);

  function bind(name: keyof JobInput) {
    return {
      id: name,
      name,
      value: values[name],
      "aria-invalid": errors[name] ? true : undefined,
      "aria-describedby": errors[name] ? `${name}-error` : undefined,
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        setValues({ ...values, [name]: e.target.value }),
    };
  }

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          setErrors((await onSubmit(values)) ?? {});
        } finally {
          setBusy(false);
        }
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Job title" name="title" error={errors.title}>
          <input {...bind("title")} maxLength={300} className={inputClass} />
        </Field>
        <Field label="Company" name="company" error={errors.company}>
          <input {...bind("company")} maxLength={300} className={inputClass} />
        </Field>
        <Field label="Location" name="location" error={errors.location}>
          <input
            {...bind("location")}
            maxLength={300}
            placeholder="e.g. Gothenburg, Sweden (Hybrid)"
            className={inputClass}
          />
        </Field>
        <Field
          label="Job URL"
          name="jobUrl"
          error={errors.jobUrl}
          hint="The LinkedIn (or other) page for this job."
        >
          <input {...bind("jobUrl")} type="url" maxLength={2000} className={inputClass} />
        </Field>
      </div>
      <Field
        label="Application URL"
        name="applicationUrl"
        error={errors.applicationUrl}
        hint="Where you submit the application. Leave empty to use the job URL."
      >
        <input {...bind("applicationUrl")} type="url" maxLength={2000} className={inputClass} />
      </Field>
      <Field
        label="Job description"
        name="description"
        error={errors.description}
        hint="Paste the complete description, including requirements and responsibilities."
      >
        <textarea {...bind("description")} rows={14} className={`${inputClass} resize-y`} />
      </Field>
      <div className="flex gap-2">
        <Button type="submit" disabled={busy}>
          {busy && <Loader2 className="size-4 animate-spin" />}
          {submitLabel}
        </Button>
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
