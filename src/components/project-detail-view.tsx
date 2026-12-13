"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Download,
  FileCode2,
  Info,
  Loader2,
  Pencil,
  RotateCcw,
  ShieldCheck,
  Terminal,
  Trash2,
} from "lucide-react";
import { useMemo, useState } from "react";
import clsx from "clsx";
import { getDb } from "@/lib/db";
import {
  buildCodePrompt,
  checkProject,
  ensureDisclaimer,
  parseCodeAnswer,
  slugify,
  sortFiles,
  zipProject,
  type ProjectFile,
  type ProjectIssue,
  type ProjectMeta,
} from "@/lib/projects";
import { findSkillDef } from "@/lib/skills";
import type { Job, Project } from "@/lib/types";
import { Badge, Button, Card, CardTitle, PageHeader } from "./ui";
import { PromptSteps } from "./prompt-steps";
import { PublishCard } from "./publish-card";

export function ProjectDetailView() {
  const id = useSearchParams().get("id") ?? "";
  const data = useLiveQuery(async () => {
    const db = getDb();
    const project = await db.projects.get(id);
    return {
      project,
      job: project?.jobId ? await db.jobs.get(project.jobId) : undefined,
      skills: (await db.skills.toArray()).map((s) => s.name),
    };
  }, [id]);

  if (!data) return <div className="h-64 animate-pulse rounded-2xl bg-surface-2" />;
  if (!data.project || data.project.status === "suggested" || !data.project.idea) {
    return (
      <Card className="py-10 text-center">
        <p className="font-medium">Project not found</p>
        <Link href="/projects" className="mt-3 inline-block text-sm text-accent underline">
          Back to projects
        </Link>
      </Card>
    );
  }
  return <Detail key={data.project.id} project={data.project} job={data.job} skills={data.skills} />;
}

type Draft = { files: ProjectFile[]; meta: ProjectMeta; continued: boolean };

function Detail({ project, job, skills }: { project: Project; job?: Job; skills: string[] }) {
  const router = useRouter();
  const idea = project.idea!;
  const [regenerate, setRegenerate] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const prompt = useMemo(() => buildCodePrompt({ idea, jobTitle: job?.title }), [idea, job?.title]);

  async function remove() {
    if (!window.confirm(`Delete the project "${project.title}" and all its files from this device?`)) return;
    await getDb().projects.delete(project.id);
    router.push("/projects");
  }

  const hasFiles = !!project.files?.length;

  return (
    <>
      <Link href={job ? `/projects?job=${job.id}` : "/projects"} className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted hover:text-text">
        <ArrowLeft className="size-4" /> {job ? `Projects for ${job.title}` : "All projects"}
      </Link>
      <PageHeader
        title={project.title}
        description={job ? `Portfolio project for ${job.title} · ${job.company}` : "Portfolio project"}
        actions={
          <div className="flex flex-wrap gap-2">
            {hasFiles && !regenerate && !draft && (
              <Button variant="secondary" onClick={() => setRegenerate(true)}>
                <RotateCcw className="size-4" /> Generate code again
              </Button>
            )}
            <Button variant="danger" onClick={remove}>
              <Trash2 className="size-4" /> Delete
            </Button>
          </div>
        }
      />

      <p className="mb-6 flex items-start gap-2 rounded-xl bg-accent/10 px-4 py-3 text-sm">
        <Info className="mt-0.5 size-4 shrink-0 text-accent" />
        <span>
          <strong>Personal portfolio project.</strong> Put it under &quot;Projects&quot; on your CV, never under work experience,
          and only once you&apos;ve built it, run it and can explain the code.
        </span>
      </p>

      <IdeaSummary project={project} />

      {draft ? (
        <Workbench
          key="draft"
          mode="review"
          project={project}
          job={job}
          skills={skills}
          initial={{ files: draft.files, meta: draft.meta, accepted: [] }}
          continued={draft.continued}
          onDone={() => {
            setDraft(null);
            setRegenerate(false);
          }}
          onDiscard={() => setDraft(null)}
        />
      ) : !hasFiles || regenerate ? (
        <PromptSteps
          title="GENERATE THE CODE"
          description="Claude writes the specification, source code, tests and README. The app then checks every file for secrets and unsafe content before you save it."
          prompt={prompt}
          copyLabel="Copy code prompt"
          answerLabel="Claude's code answer"
          placeholder="Paste Claude's whole answer (use the Copy button under the reply). If Claude stopped and you said “continue”, paste each part one after another."
          checkLabel="Check project files"
          hint={
            <>
              Long projects may take Claude more than one reply. If it writes =====CONTINUE=====, type &quot;continue&quot; in
              the chat, then paste all the parts here together.
            </>
          }
          onCheck={(answer) => {
            const r = parseCodeAnswer(answer);
            if (!r.ok) return r.error;
            setDraft({ files: r.files, meta: r.meta, continued: r.continued });
            return null;
          }}
          onCancel={regenerate ? () => setRegenerate(false) : undefined}
        />
      ) : (
        <Workbench
          key={project.updatedAt ?? "saved"}
          mode="saved"
          project={project}
          job={job}
          skills={skills}
          initial={{ files: project.files!, meta: project.meta!, accepted: project.acceptedIssues ?? [] }}
        />
      )}
      {hasFiles && !draft && !regenerate && (
        <div className="mt-6">
          <PublishCard project={project} job={job} />
        </div>
      )}
    </>
  );
}

function IdeaSummary({ project }: { project: Project }) {
  const idea = project.idea!;
  return (
    <Card className="mb-6">
      <p className="text-sm">{idea.summary}</p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {idea.skills.map((s) => (
          <Badge key={s} tone="accent">
            {s}
          </Badge>
        ))}
      </div>
      {idea.features.length > 0 && (
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer text-muted">Features and stack</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {idea.features.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
          {idea.stack.length > 0 && <p className="mt-2 text-muted">Stack: {idea.stack.join(", ")}</p>}
        </details>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ */

function acceptLabel(issue: ProjectIssue): string {
  switch (issue.kind) {
    case "possible-secret":
      return "It's only an example value";
    case "employment":
      return "It's accurate";
    case "metric":
      return "I measured this myself";
    case "company":
      return "It's fine";
    default:
      return "Ignore";
  }
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function Workbench({
  mode,
  project,
  job,
  skills,
  initial,
  continued,
  onDone,
  onDiscard,
}: {
  mode: "review" | "saved";
  project: Project;
  job?: Job;
  skills: string[];
  initial: { files: ProjectFile[]; meta: ProjectMeta; accepted: string[] };
  continued?: boolean;
  onDone?: () => void;
  onDiscard?: () => void;
}) {
  const [files, setFiles] = useState(initial.files);
  const [meta, setMeta] = useState(initial.meta);
  const [accepted, setAccepted] = useState(() => new Set(initial.accepted));
  const [dirty, setDirty] = useState(mode === "review");
  const [selected, setSelected] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ path: string; text: string } | null>(null);
  const [editBullet, setEditBullet] = useState<{ index: number; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [zipping, setZipping] = useState(false);

  const issues = useMemo(
    () => checkProject({ files, meta, company: job?.company, accepted }),
    [files, meta, job?.company, accepted],
  );
  const blockers = issues.filter((i) => i.blocker);
  const warnings = issues.filter((i) => !i.blocker);
  const sorted = useMemo(() => sortFiles(files), [files]);
  const current = sorted.find((f) => f.path === selected) ?? sorted[0];

  const change = (fn: () => void) => {
    fn();
    setDirty(true);
  };
  const removeFile = (path: string) =>
    change(() => {
      setFiles((fs) => fs.filter((f) => f.path !== path));
      if (selected === path) setSelected(null);
    });
  const setBullets = (bullets: string[]) => change(() => setMeta((m) => ({ ...m, cv_bullets: bullets })));
  const accept = (id: string) => change(() => setAccepted((a) => new Set(a).add(id)));

  async function save() {
    if (blockers.length) return;
    setSaving(true);
    const finalFiles = ensureDisclaimer(files, project.title);
    const now = new Date().toISOString();
    await getDb().projects.update(project.id, {
      files: finalFiles,
      meta,
      acceptedIssues: [...accepted],
      status: project.status === "committed" ? "committed" : "generated",
      updatedAt: now,
    });
    setSaving(false);
    setDirty(false);
    onDone?.();
  }

  async function downloadZip() {
    setZipping(true);
    const folder = slugify(project.title);
    const bytes = await zipProject(ensureDisclaimer(files, project.title), folder);
    const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/zip" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${folder}.zip`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setZipping(false);
  }

  function openIssue(issue: ProjectIssue) {
    if (issue.target.type === "file") {
      setSelected(issue.target.path);
      document.getElementById("files")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {continued && (
        <p className="flex items-start gap-2 rounded-xl bg-warning/10 px-4 py-3 text-sm text-warning">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          Claude stopped with =====CONTINUE=====, so some files may be missing. Type &quot;continue&quot; in your Claude chat,
          then click Discard and paste all the parts together.
        </p>
      )}

      {/* Safety check */}
      <Card className={blockers.length ? "border-warning/50" : "border-success/50"}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold">
              {blockers.length ? (
                <>
                  <AlertTriangle className="size-5 text-warning" /> Safety check: {blockers.length} thing
                  {blockers.length > 1 ? "s" : ""} to fix
                </>
              ) : (
                <>
                  <ShieldCheck className="size-5 text-success" /> Safety check passed
                </>
              )}
            </h2>
            <p className="mt-1 text-sm text-muted">
              Checks for secrets and passwords, unsafe file paths, mentions of the employer, and CV bullets that sound like paid work.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {mode === "review" && onDiscard && (
              <Button variant="ghost" onClick={onDiscard}>
                Discard
              </Button>
            )}
            {mode === "saved" && !dirty && (
              <Button onClick={downloadZip} disabled={zipping || blockers.length > 0}>
                {zipping ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />} Download ZIP
              </Button>
            )}
            {dirty && (
              <Button onClick={save} disabled={saving || blockers.length > 0}>
                {saving ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
                {mode === "review" ? "Save project" : "Save changes"}
              </Button>
            )}
          </div>
        </div>
        {issues.length > 0 && (
          <ul className="mt-4 flex flex-col gap-2">
            {[...blockers, ...warnings].map((issue) => (
              <li key={issue.id} className="rounded-xl border border-border p-3 text-sm">
                <p className={clsx("font-medium", issue.blocker ? "text-warning" : "text-muted")}>
                  {issue.blocker ? "Must fix: " : "Note: "}
                  {issue.message}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {issue.target.type === "file" && (
                    <>
                      <Button variant="secondary" onClick={() => openIssue(issue)}>
                        <FileCode2 className="size-4" /> Open file
                      </Button>
                      <Button variant="secondary" onClick={() => removeFile((issue.target as { path: string }).path)}>
                        <Trash2 className="size-4" /> Remove file
                      </Button>
                    </>
                  )}
                  {issue.target.type === "bullet" && (
                    <>
                      <Button
                        variant="secondary"
                        onClick={() => {
                          const index = (issue.target as { index: number }).index;
                          setEditBullet({ index, text: meta.cv_bullets[index] });
                        }}
                      >
                        <Pencil className="size-4" /> Edit bullet
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={() => setBullets(meta.cv_bullets.filter((_, i) => i !== (issue.target as { index: number }).index))}
                      >
                        <Trash2 className="size-4" /> Remove bullet
                      </Button>
                    </>
                  )}
                  {issue.acceptable && (
                    <Button variant="ghost" onClick={() => accept(issue.id)}>
                      {acceptLabel(issue)}
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* Run */}
      {(meta.run_command || meta.test_command || meta.summary) && (
        <Card>
          <CardTitle>How to run it</CardTitle>
          {meta.summary && <p className="text-sm text-muted">{meta.summary}</p>}
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {meta.run_command && <Command label="Run" cmd={meta.run_command} />}
            {meta.test_command && <Command label="Test" cmd={meta.test_command} />}
          </div>
          <p className="mt-3 text-xs text-muted">See README.md for setup steps. Run the tests yourself before you publish or mention the project.</p>
        </Card>
      )}

      {/* Files */}
      <Card className="scroll-mt-6" >
        <div id="files" className="scroll-mt-6" />
        <CardTitle hint="Click a file to read it. Edits are checked again before saving.">
          Files ({files.length})
        </CardTitle>
        <div className="grid gap-4 lg:grid-cols-[240px_1fr]">
          <ul className="flex max-h-[28rem] flex-col gap-0.5 overflow-auto text-sm" aria-label="Project files">
            {sorted.map((f) => (
              <li key={f.path}>
                <button
                  onClick={() => {
                    setSelected(f.path);
                    setEditing(null);
                  }}
                  className={clsx(
                    "w-full truncate rounded-lg px-2 py-1.5 text-left font-mono text-xs",
                    current?.path === f.path ? "bg-accent/15 text-accent" : "hover:bg-surface-2",
                  )}
                >
                  {f.path}
                </button>
              </li>
            ))}
          </ul>
          {current && (
            <div className="min-w-0">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <p className="truncate font-mono text-sm font-medium">{current.path}</p>
                {editing?.path !== current.path && (
                  <div className="flex gap-1">
                    <Button variant="ghost" onClick={() => copyText(current.content)} aria-label="Copy file">
                      <ClipboardCopy className="size-4" />
                    </Button>
                    <Button variant="ghost" onClick={() => setEditing({ path: current.path, text: current.content })} aria-label="Edit file">
                      <Pencil className="size-4" />
                    </Button>
                    <Button variant="ghost" onClick={() => removeFile(current.path)} aria-label="Remove file">
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                )}
              </div>
              {editing?.path === current.path ? (
                <>
                  <textarea
                    value={editing.text}
                    onChange={(e) => setEditing({ ...editing, text: e.target.value })}
                    aria-label={`Edit ${current.path}`}
                    spellCheck={false}
                    className="h-[28rem] w-full resize-y rounded-xl border border-border bg-surface-2 p-3 font-mono text-xs outline-none focus:border-accent"
                  />
                  <div className="mt-2 flex gap-2">
                    <Button
                      onClick={() => {
                        const { path, text } = editing;
                        change(() => setFiles((fs) => fs.map((f) => (f.path === path ? { ...f, content: text } : f))));
                        setEditing(null);
                      }}
                    >
                      Apply edit
                    </Button>
                    <Button variant="ghost" onClick={() => setEditing(null)}>
                      Cancel
                    </Button>
                  </div>
                </>
              ) : (
                <pre tabIndex={0} aria-label={`Contents of ${current.path}`} className="max-h-[28rem] overflow-auto rounded-xl border border-border bg-surface-2 p-3 font-mono text-xs leading-relaxed">
                  {current.content.split("\n").map((line, i) => (
                    <div key={i} className="flex">
                      <span className="mr-3 w-8 shrink-0 select-none text-right text-muted">{i + 1}</span>
                      <span className="whitespace-pre">{line}</span>
                    </div>
                  ))}
                </pre>
              )}
            </div>
          )}
        </div>
      </Card>

      {/* CV entry */}
      <Card>
        <CardTitle hint="For the PROJECTS section of your CV. Add it only once you've built and tested the project yourself.">
          How to describe it on your CV
        </CardTitle>
        {meta.cv_bullets.length === 0 ? (
          <p className="text-sm text-muted">No CV bullets in Claude&apos;s answer.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {meta.cv_bullets.map((b, i) => (
              <li key={i} className="rounded-xl border border-border p-3 text-sm">
                {editBullet?.index === i ? (
                  <>
                    <textarea
                      value={editBullet.text}
                      onChange={(e) => setEditBullet({ ...editBullet, text: e.target.value })}
                      rows={2}
                      aria-label={`Edit CV bullet ${i + 1}`}
                      className="w-full rounded-lg border border-border bg-surface px-2 py-1.5 text-sm outline-none focus:border-accent"
                    />
                    <div className="mt-1 flex gap-2">
                      <Button
                        onClick={() => {
                          setBullets(meta.cv_bullets.map((x, j) => (j === i ? editBullet.text.trim() : x)).filter(Boolean));
                          setEditBullet(null);
                        }}
                      >
                        Apply
                      </Button>
                      <Button variant="ghost" onClick={() => setEditBullet(null)}>
                        Cancel
                      </Button>
                    </div>
                  </>
                ) : (
                  <div className="flex items-start justify-between gap-2">
                    <p>• {b}</p>
                    <Button variant="ghost" onClick={() => setEditBullet({ index: i, text: b })} aria-label={`Edit CV bullet ${i + 1}`}>
                      <Pencil className="size-4" />
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        {meta.cv_bullets.length > 0 && mode === "saved" && !dirty && blockers.length === 0 && (
          <Button
            variant="secondary"
            className="mt-3"
            onClick={() => copyText(`${project.title} (personal project)\n${meta.cv_bullets.map((b) => `• ${b}`).join("\n")}`)}
          >
            <ClipboardCopy className="size-4" /> Copy CV entry
          </Button>
        )}
      </Card>

      {mode === "saved" && <SkillsAfterBuilding project={project} skills={skills} />}
    </div>
  );
}

function Command({ label, cmd }: { label: string; cmd: string }) {
  return (
    <div className="rounded-xl border border-border bg-surface-2 p-3">
      <p className="flex items-center gap-1.5 text-xs font-medium text-muted">
        <Terminal className="size-3.5" /> {label}
      </p>
      <div className="mt-1 flex items-center justify-between gap-2">
        <code className="min-w-0 break-all font-mono text-xs">{cmd}</code>
        <Button variant="ghost" onClick={() => copyText(cmd)} aria-label={`Copy ${label.toLowerCase()} command`}>
          <ClipboardCopy className="size-4" />
        </Button>
      </div>
    </div>
  );
}

function SkillsAfterBuilding({ project, skills }: { project: Project; skills: string[] }) {
  const confirmed = new Set(skills.map((s) => s.toLowerCase()));
  const pending = (project.idea?.skills ?? []).filter((s) => !confirmed.has((findSkillDef(s)?.name ?? s).toLowerCase()));

  async function confirm(name: string) {
    if (
      !window.confirm(
        `Add "${name}" to your confirmed skills?\n\nOnly do this once you have built this project yourself and could explain how you used ${name} in an interview.`,
      )
    )
      return;
    await getDb().skills.put({ name: findSkillDef(name)?.name ?? name.slice(0, 60), source: "user", addedAt: new Date().toISOString() });
  }

  async function markBuilt() {
    if (
      !window.confirm(
        `Mark "${project.title}" as built?\n\nOnly do this if you have built and run it yourself and can explain the code. It will then be added to future optimized CVs, under Projects (never as work experience).`,
      )
    )
      return;
    await getDb().projects.update(project.id, { builtAt: new Date().toISOString() });
  }

  return (
    <Card>
      <CardTitle hint="Only projects you've really built are added to your CV, and only under Projects.">After you&apos;ve built it</CardTitle>
      {project.builtAt ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-success/10 px-4 py-3 text-sm text-success">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="size-4" /> Marked as built on {new Date(project.builtAt).toLocaleDateString()}. Included in future
            optimized CVs.
          </span>
          <Button variant="ghost" onClick={() => getDb().projects.update(project.id, { builtAt: undefined })}>
            Undo
          </Button>
        </div>
      ) : (
        <Button onClick={markBuilt}>
          <CheckCircle2 className="size-4" /> I&apos;ve built this project
        </Button>
      )}
      {pending.length > 0 && (
        <>
          <p className="mb-2 mt-4 text-sm text-muted">Skills you can now confirm (only the ones you really used):</p>
          <ul className="flex flex-wrap gap-2">
            {pending.map((s) => (
              <li key={s}>
                <Button variant="secondary" onClick={() => confirm(s)}>
                  I built it and can explain {s}
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}
