"use client";

import { Check, ClipboardCopy, ExternalLink, Wand2 } from "lucide-react";
import { useState } from "react";
import { Button, buttonClass, Card } from "./ui";

/** The copy-prompt → paste-answer steps used by every free (copy-paste) AI step. */
export function PromptSteps({
  title,
  description,
  prompt,
  copyLabel,
  answerLabel,
  placeholder,
  checkLabel,
  onCheck,
  onCancel,
  hint,
}: {
  title: string;
  description: React.ReactNode;
  prompt: string;
  copyLabel: string;
  answerLabel: string;
  placeholder: string;
  checkLabel: string;
  /** Returns an error message, or null when the answer was accepted. */
  onCheck: (answer: string) => string | null | Promise<string | null>;
  onCancel?: () => void;
  hint?: React.ReactNode;
}) {
  const [copied, setCopied] = useState(false);
  const [showPrompt, setShowPrompt] = useState(false);
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setShowPrompt(true);
    }
  }

  async function check() {
    setBusy(true);
    try {
      setError(await onCheck(answer));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
          <p className="mt-1 text-sm text-muted">{description}</p>
        </div>
        {onCancel && (
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <div>
          <p className="mb-2 text-sm font-medium">1. Copy the prompt into a new Claude chat</p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={copy}>
              {copied ? <Check className="size-4" /> : <ClipboardCopy className="size-4" />}
              {copied ? "Copied" : copyLabel}
            </Button>
            <a href="https://claude.ai/new" target="_blank" rel="noopener noreferrer" className={buttonClass("secondary")}>
              <ExternalLink className="size-4" /> Open claude.ai
            </a>
            <Button variant="ghost" onClick={() => setShowPrompt(!showPrompt)}>
              {showPrompt ? "Hide prompt" : "Show prompt"}
            </Button>
          </div>
          {showPrompt && (
            <textarea
              readOnly
              value={prompt}
              onFocus={(e) => e.currentTarget.select()}
              aria-label="Prompt"
              className="mt-3 h-60 w-full resize-y rounded-xl border border-border bg-surface-2 p-3 font-mono text-xs"
            />
          )}
          {hint && <div className="mt-3 text-xs text-muted">{hint}</div>}
        </div>
        <div>
          <p className="mb-2 text-sm font-medium">2. Paste Claude&apos;s answer</p>
          <textarea
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            rows={8}
            placeholder={placeholder}
            aria-label={answerLabel}
            className="w-full resize-y rounded-xl border border-border bg-surface px-3 py-2 font-mono text-xs outline-none focus:border-accent"
          />
          {error && (
            <p role="alert" className="mt-2 rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger">
              {error}
            </p>
          )}
          <Button className="mt-2" disabled={!answer.trim() || busy} onClick={check}>
            <Wand2 className="size-4" /> {checkLabel}
          </Button>
        </div>
      </div>
    </Card>
  );
}
