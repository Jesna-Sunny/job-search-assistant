"use client";

import { useLiveQuery } from "dexie-react-hooks";
import {
  Check,
  Download,
  FileText,
  Loader2,
  Plus,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { getDb } from "@/lib/db";
import { validateCvFile } from "@/lib/file-validation";
import { extractCvText } from "@/lib/cv-parse";
import { categoryOf, detectSkills, findSkillDef } from "@/lib/skills";
import type { OriginalCV } from "@/lib/types";
import { Badge, Button, Card, CardTitle } from "./ui";

function formatBytes(n: number) {
  return n < 1024 * 1024 ? `${Math.round(n / 1024)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export function CvManager() {
  // Wrapped in an object so `undefined` means "still loading" and `{ cv: undefined }` means "no CV".
  const result = useLiveQuery(
    async () => ({ cv: await getDb().originalCv.get("original") }),
    [],
  );
  const loaded = result !== undefined;
  const cv = result?.cv;

  return (
    <div className="flex flex-col gap-6">
      {loaded ? (
        <UploadCard existing={cv ?? null} />
      ) : (
        <div className="h-64 animate-pulse rounded-2xl bg-surface-2" aria-label="Loading" />
      )}
      {cv && (
        <>
          <ExtractedTextCard cv={cv} />
          <SkillsCard cvText={cv.text} />
        </>
      )}
      {!cv && loaded && (
        <p className="text-sm text-muted">
          After you upload, you&apos;ll review the extracted text and confirm your skills.
        </p>
      )}
    </div>
  );
}

function UploadCard({ existing }: { existing: OriginalCV | null }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  async function handleFile(file: File) {
    setError(null);
    if (
      existing &&
      !window.confirm(
        "Replace your current CV with this file? Your confirmed skills are kept. Optimized CV versions you create later are never affected.",
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      const buf = await file.arrayBuffer();
      const result = validateCvFile(file.name, file.size, new Uint8Array(buf));
      if (!result.ok) {
        setError(result.error);
        return;
      }
      const text = await extractCvText(result.kind, buf);
      if (text.replace(/\s/g, "").length < 50) {
        setError(
          "Almost no text could be read from this file. It may be a scanned image. Export your CV as a text-based PDF or DOCX and try again.",
        );
        return;
      }
      const record: OriginalCV = {
        id: "original",
        fileName: file.name,
        mimeType:
          result.kind === "pdf"
            ? "application/pdf"
            : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        size: file.size,
        file: new Blob([buf], { type: file.type || undefined }),
        text,
        uploadedAt: new Date().toISOString(),
      };
      await getDb().originalCv.put(record);
    } catch (e) {
      console.error(e);
      setError("The file could not be read. Make sure it isn't password-protected, then try again.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  function downloadOriginal() {
    if (!existing) return;
    const url = URL.createObjectURL(existing.file);
    const a = document.createElement("a");
    a.href = url;
    a.download = existing.fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function remove() {
    if (!window.confirm("Delete your CV from this device? Confirmed skills are deleted too.")) return;
    const db = getDb();
    await db.transaction("rw", db.originalCv, db.skills, async () => {
      await db.originalCv.delete("original");
      await db.skills.clear();
    });
  }

  return (
    <Card>
      <CardTitle>Original CV</CardTitle>
      {existing && (
        <div className="mb-4 flex flex-col gap-3 rounded-xl border border-border bg-surface-2 p-4 sm:flex-row sm:items-center">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent">
            <FileText className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{existing.fileName}</p>
            <p className="text-xs text-muted">
              {formatBytes(existing.size)} · uploaded {formatDate(existing.uploadedAt)}
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={downloadOriginal}>
              <Download className="size-4" /> Original
            </Button>
            <Button variant="danger" onClick={remove} aria-label="Delete CV">
              <Trash2 className="size-4" />
            </Button>
          </div>
        </div>
      )}

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const f = e.dataTransfer.files?.[0];
          if (f) void handleFile(f);
        }}
        className={clsx(
          "flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors",
          dragging ? "border-accent bg-accent-soft" : "border-border",
        )}
      >
        {busy ? (
          <Loader2 className="size-7 animate-spin text-accent" />
        ) : (
          <Upload className="size-7 text-accent" />
        )}
        <div>
          <p className="text-sm font-medium">
            {busy ? "Reading your CV…" : existing ? "Upload a new version" : "Drop your CV here"}
          </p>
          <p className="mt-1 text-xs text-muted">PDF or DOCX, up to 5 MB</p>
        </div>
        <Button onClick={() => inputRef.current?.click()} disabled={busy}>
          Choose file
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleFile(f);
          }}
        />
      </div>

      {error && (
        <p role="alert" className="mt-4 rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger">
          {error}
        </p>
      )}

      <p className="mt-4 flex items-start gap-2 text-xs text-muted">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" />
        Your file is read inside this browser and saved only on this device. Nothing is uploaded
        to a server.
      </p>
    </Card>
  );
}

function ExtractedTextCard({ cv }: { cv: OriginalCV }) {
  const [draft, setDraft] = useState<string | null>(null);
  const editing = draft !== null;

  async function save() {
    if (draft === null) return;
    await getDb().originalCv.update("original", {
      text: draft.trim(),
      textEditedAt: new Date().toISOString(),
    });
    setDraft(null);
  }

  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold tracking-tight">Extracted text</h2>
          <p className="mt-1 text-sm text-muted">
            Check that this matches your CV. Fix anything the reader got wrong (for example,
            jumbled columns). The original file stays unchanged.
          </p>
        </div>
        {!editing ? (
          <Button variant="secondary" onClick={() => setDraft(cv.text)}>
            Edit text
          </Button>
        ) : (
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => setDraft(null)}>
              Cancel
            </Button>
            <Button onClick={save}>
              <Check className="size-4" /> Save
            </Button>
          </div>
        )}
      </div>
      {editing ? (
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          className="h-96 w-full resize-y rounded-xl border border-border bg-surface-2 p-4 font-mono text-[13px] leading-relaxed outline-none focus:border-accent"
          aria-label="CV text"
        />
      ) : (
        <pre tabIndex={0} aria-label="Extracted CV text" className="max-h-96 overflow-auto whitespace-pre-wrap rounded-xl bg-surface-2 p-4 font-mono text-[13px] leading-relaxed">
          {cv.text}
        </pre>
      )}
      <p className="mt-3 text-xs text-muted">
        {cv.text.split(/\s+/).filter(Boolean).length} words
        {cv.textEditedAt && ` · text edited ${formatDate(cv.textEditedAt)}`}
      </p>
    </Card>
  );
}

function SkillsCard({ cvText }: { cvText: string }) {
  const confirmed = useLiveQuery(() => getDb().skills.toArray(), []) ?? [];
  const [custom, setCustom] = useState("");
  const detected = useMemo(() => detectSkills(cvText), [cvText]);

  const confirmedNames = new Set(confirmed.map((s) => s.name.toLowerCase()));
  const suggestions = detected.filter((d) => !confirmedNames.has(d.toLowerCase()));

  async function confirm(names: string[], source: "cv" | "user") {
    const now = new Date().toISOString();
    await getDb().skills.bulkPut(names.map((name) => ({ name, source, addedAt: now })));
  }

  async function addCustom(e: React.FormEvent) {
    e.preventDefault();
    const raw = custom.trim().replace(/\s+/g, " ");
    if (!raw || raw.length > 60) return;
    const name = findSkillDef(raw)?.name ?? raw;
    if (!confirmedNames.has(name.toLowerCase())) {
      await confirm([name], detected.includes(name) ? "cv" : "user");
    }
    setCustom("");
  }

  const grouped = new Map<string, typeof confirmed>();
  for (const s of [...confirmed].sort((a, b) => a.name.localeCompare(b.name))) {
    const cat = categoryOf(s.name);
    grouped.set(cat, [...(grouped.get(cat) ?? []), s]);
  }

  return (
    <Card>
      <CardTitle hint="Only skills on this list (or written in your CV) may appear in an optimized CV. That's how the app avoids claiming skills you don't have.">
        Confirmed skills
      </CardTitle>

      {suggestions.length > 0 && (
        <div className="mb-6 rounded-xl border border-border p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium">
              Found in your CV <span className="text-muted">· click a skill to confirm it</span>
            </p>
            <Button variant="secondary" onClick={() => confirm(suggestions, "cv")}>
              <Check className="size-4" /> Confirm all {suggestions.length}
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            {suggestions.map((s) => (
              <button
                key={s}
                onClick={() => confirm([s], "cv")}
                className="inline-flex items-center gap-1 rounded-full border border-dashed border-accent/50 px-3 py-1 text-sm text-accent transition-colors hover:bg-accent-soft"
              >
                <Plus className="size-3.5" /> {s}
              </button>
            ))}
          </div>
        </div>
      )}

      {confirmed.length === 0 ? (
        <p className="text-sm text-muted">No confirmed skills yet.</p>
      ) : (
        <div className="flex flex-col gap-4">
          {[...grouped.entries()].map(([cat, skills]) => (
            <div key={cat}>
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">{cat}</p>
              <div className="flex flex-wrap gap-2">
                {skills.map((s) => (
                  <span
                    key={s.name}
                    className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft py-1 pl-3 pr-1.5 text-sm text-accent"
                  >
                    {s.name}
                    {s.source === "user" && <Badge>added by you</Badge>}
                    <button
                      onClick={() => getDb().skills.delete(s.name)}
                      className="rounded-full p-0.5 hover:bg-accent/15"
                      aria-label={`Remove ${s.name}`}
                    >
                      <X className="size-3.5" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <form onSubmit={addCustom} className="mt-6 flex gap-2">
        <input
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          maxLength={60}
          placeholder="Add a skill you really have (e.g. Angular)"
          className="min-w-0 flex-1 rounded-xl border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-accent"
          aria-label="Add a skill"
        />
        <Button type="submit" variant="secondary" disabled={!custom.trim()}>
          <Plus className="size-4" /> Add
        </Button>
      </form>
      <p className="mt-2 text-xs text-muted">
        Add only skills you can talk about in an interview. Skills you add are labelled
        &quot;added by you&quot;.
      </p>
    </Card>
  );
}
