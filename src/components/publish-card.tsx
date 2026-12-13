"use client";

import Link from "next/link";
import { AlertTriangle, CheckCircle2, ExternalLink, FilePlus2, FileDiff, GitCommitHorizontal, Loader2, Search, UploadCloud } from "lucide-react";
import { useMemo, useState } from "react";
import clsx from "clsx";
import { getDb } from "@/lib/db";
import {
  GitHubClient,
  GitHubError,
  lineDiff,
  newRepoUrl,
  parseRepoInput,
  planChanges,
  type FileChange,
  type RepoInfo,
  type RepoRef,
} from "@/lib/github";
import { useGitHubConnection } from "@/lib/github-token";
import { checkProject, slugify } from "@/lib/projects";
import type { Job, Project } from "@/lib/types";
import { Badge, Button, buttonClass, Card } from "./ui";

interface Review {
  ref: RepoRef;
  info: RepoInfo;
  head: string | null;
  changes: FileChange[];
  remoteOnly: string[];
  truncated: boolean;
}

export function PublishCard({ project, job }: { project: Project; job?: Job }) {
  const conn = useGitHubConnection();
  const slug = slugify(project.title);
  const [repoInput, setRepoInput] = useState(project.github ? `${project.github.owner}/${project.github.repo}` : "");
  const [review, setReview] = useState<Review | null>(null);
  const [busy, setBusy] = useState<"check" | "push" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState(project.github ? `Update ${project.title}` : `Add ${project.title} (personal portfolio project)`);
  const [approved, setApproved] = useState(false);
  const [done, setDone] = useState<{ url: string; sha: string } | null>(null);

  const files = useMemo(() => project.files ?? [], [project.files]);
  const issues = useMemo(
    () => checkProject({ files, meta: project.meta!, company: job?.company, accepted: new Set(project.acceptedIssues ?? []) }),
    [files, project.meta, project.acceptedIssues, job?.company],
  );
  const blockers = issues.filter((i) => i.blocker);
  const tokenLeak = !!conn && files.some((f) => f.content.includes(conn.token));

  const client = useMemo(() => (conn ? new GitHubClient(conn.token) : null), [conn]);
  const repoValue = repoInput || (conn ? `${conn.login}/${slug}` : "");

  async function check() {
    if (!client) return;
    const ref = parseRepoInput(repoValue);
    if (!ref) {
      setError('Enter the repository as "owner/name", for example "your-name/log-alert-dashboard".');
      return;
    }
    setBusy("check");
    setError(null);
    setReview(null);
    setApproved(false);
    setDone(null);
    try {
      const info = await client.getRepo(ref);
      if (!info.canPush) throw new GitHubError("The token can read this repository but not write to it. Give it \"Contents: Read and write\".", 403);
      const remote = await client.getTree(ref, info.defaultBranch);
      const plan = await planChanges(files, remote);
      setReview({ ref, info, head: remote?.commitSha ?? null, ...plan, truncated: !!remote?.truncated });
    } catch (e) {
      setError(e instanceof GitHubError ? e.message : "Couldn't check the repository.");
    } finally {
      setBusy(null);
    }
  }

  async function push() {
    if (!client || !review || !approved || blockers.length || tokenLeak) return;
    const changed = review.changes.filter((c) => c.kind !== "unchanged");
    setBusy("push");
    setError(null);
    try {
      const result = await client.pushFiles({
        ref: review.ref,
        branch: review.info.defaultBranch,
        files: changed.map((c) => ({ path: c.path, content: c.content })),
        message: message.trim(),
        expectedHead: review.head,
      });
      const now = new Date().toISOString();
      await getDb().projects.update(project.id, {
        status: "committed",
        repoUrl: review.info.htmlUrl,
        github: {
          owner: review.ref.owner,
          repo: review.ref.repo,
          branch: review.info.defaultBranch,
          lastCommitSha: result.sha,
          lastCommitUrl: result.url,
          pushedAt: now,
        },
        updatedAt: now,
      });
      setDone({ url: result.url, sha: result.sha });
      setReview(null);
      setApproved(false);
    } catch (e) {
      setError(e instanceof GitHubError ? e.message : "The push failed. Nothing was changed on GitHub unless it says so there.");
    } finally {
      setBusy(null);
    }
  }

  const changed = review?.changes.filter((c) => c.kind !== "unchanged") ?? [];
  const unchangedCount = (review?.changes.length ?? 0) - changed.length;

  return (
    <Card className="scroll-mt-6">
      <div id="publish" className="scroll-mt-6" />
      <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
        <UploadCloud className="size-5 text-accent" /> PUBLISH TO GITHUB
      </h2>
      <p className="mt-1 text-sm text-muted">
        Publishes the saved version of this project. You review every change and approve it before anything is committed or pushed.
      </p>

      {project.github && !done && (
        <p className="mt-3 text-sm">
          Last pushed to{" "}
          <a href={project.repoUrl} target="_blank" rel="noopener noreferrer" className="text-accent underline">
            {project.github.owner}/{project.github.repo}
          </a>{" "}
          on {new Date(project.github.pushedAt).toLocaleString()} (
          <a href={project.github.lastCommitUrl} target="_blank" rel="noopener noreferrer" className="font-mono text-accent underline">
            {project.github.lastCommitSha.slice(0, 7)}
          </a>
          ).
        </p>
      )}

      {done && (
        <p className="mt-4 flex flex-wrap items-center gap-2 rounded-xl bg-success/10 px-4 py-3 text-sm text-success">
          <CheckCircle2 className="size-4" /> Pushed and confirmed by GitHub: commit{" "}
          <a href={done.url} target="_blank" rel="noopener noreferrer" className="font-mono underline">
            {done.sha.slice(0, 7)}
          </a>
        </p>
      )}

      {conn === undefined ? null : !conn ? (
        <p className="mt-4 text-sm">
          <Link href="/github" className={buttonClass("secondary")}>
            Connect GitHub first
          </Link>
        </p>
      ) : blockers.length > 0 ? (
        <p className="mt-4 flex items-start gap-2 rounded-xl bg-warning/10 px-4 py-3 text-sm text-warning">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" /> Fix the safety check above before publishing.
        </p>
      ) : (
        <>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-end">
            <label className="flex-1 text-sm">
              <span className="font-medium">Repository</span>
              <input
                value={repoValue}
                onChange={(e) => {
                  setRepoInput(e.target.value);
                  setReview(null);
                }}
                spellCheck={false}
                aria-label="Repository"
                className="mt-1 w-full rounded-xl border border-border bg-surface px-3 py-2 font-mono text-sm outline-none focus:border-accent"
              />
            </label>
            <Button variant="secondary" onClick={check} disabled={busy !== null}>
              {busy === "check" ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />} Review changes
            </Button>
          </div>
          {!project.github && (
            <p className="mt-2 text-xs text-muted">
              No repository yet?{" "}
              <a
                href={newRepoUrl(slug, `${project.title}: personal portfolio project`)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-accent underline"
              >
                Create &quot;{slug}&quot; on GitHub <ExternalLink className="size-3" />
              </a>{" "}
              (leave it empty, without a README), then add it to your token&apos;s repositories.
            </p>
          )}
        </>
      )}

      {error && (
        <p role="alert" className="mt-3 rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger">
          {error}
        </p>
      )}

      {review && (
        <div className="mt-5 flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <a href={review.info.htmlUrl} target="_blank" rel="noopener noreferrer" className="font-mono font-medium text-accent underline">
              {review.info.fullName}
            </a>
            <Badge>{review.info.private ? "Private" : "Public"}</Badge>
            <Badge>branch {review.info.defaultBranch}</Badge>
            {!review.head && <Badge tone="accent">empty repository</Badge>}
          </div>
          {!review.info.private && (
            <p className="text-xs text-muted">This repository is public: anyone on the internet will be able to see these files.</p>
          )}

          {changed.length === 0 ? (
            <p className="rounded-xl bg-success/10 px-4 py-3 text-sm text-success">GitHub already has exactly these files. Nothing to push.</p>
          ) : (
            <>
              <div>
                <p className="text-sm font-medium">
                  {changed.length} file{changed.length > 1 ? "s" : ""} to commit
                  {unchangedCount > 0 && <span className="text-muted"> · {unchangedCount} unchanged</span>}
                </p>
                <ul className="mt-2 flex flex-col gap-1.5">
                  {changed.map((c) => (
                    <ChangeRow key={c.path} change={c} client={client!} repo={review.ref} />
                  ))}
                </ul>
              </div>
              {review.remoteOnly.length > 0 && (
                <p className="text-xs text-muted">
                  Kept on GitHub (not deleted): {review.remoteOnly.slice(0, 10).join(", ")}
                  {review.remoteOnly.length > 10 ? ` and ${review.remoteOnly.length - 10} more` : ""}
                </p>
              )}
              {!review.head && (
                <p className="text-xs text-muted">
                  The repository is empty, so GitHub needs two commits: README.md first, then the other files.
                </p>
              )}
              <label className="text-sm">
                <span className="font-medium">Commit message</span>
                <input
                  value={message}
                  onChange={(e) => setMessage(e.target.value.slice(0, 200))}
                  aria-label="Commit message"
                  className="mt-1 w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-accent"
                />
              </label>
              {tokenLeak && (
                <p className="flex items-start gap-2 rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" /> A file contains your GitHub token. Remove it before publishing.
                </p>
              )}
              <label className="flex items-start gap-2 rounded-xl border border-border p-3 text-sm">
                <input type="checkbox" checked={approved} onChange={(e) => setApproved(e.target.checked)} className="mt-1" />
                <span>
                  I reviewed these {changed.length} file{changed.length > 1 ? "s" : ""} and approve committing and pushing them to{" "}
                  <strong className="font-mono">{review.info.fullName}</strong> ({review.info.defaultBranch}).
                </span>
              </label>
              <div>
                <Button onClick={push} disabled={!approved || !message.trim() || busy !== null || tokenLeak}>
                  {busy === "push" ? <Loader2 className="size-4 animate-spin" /> : <GitCommitHorizontal className="size-4" />} Commit and push
                </Button>
              </div>
            </>
          )}
        </div>
      )}
    </Card>
  );
}

function ChangeRow({ change, client, repo }: { change: FileChange; client: GitHubClient; repo: RepoRef }) {
  const [open, setOpen] = useState(false);
  const [remote, setRemote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (next && change.kind === "modified" && remote === null && change.remoteSha) {
      try {
        setRemote(await client.getBlobText(repo, change.remoteSha));
      } catch (e) {
        setError(e instanceof GitHubError ? e.message : "Couldn't load the file from GitHub.");
      }
    }
  }

  const diff = useMemo(() => {
    if (change.kind === "added") return change.content.split("\n").map((text) => ({ type: "add" as const, text }));
    if (remote === null) return null;
    return lineDiff(remote, change.content);
  }, [change, remote]);

  return (
    <li className="rounded-xl border border-border">
      <button onClick={toggle} className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm" aria-expanded={open}>
        <span className="flex min-w-0 items-center gap-2">
          {change.kind === "added" ? <FilePlus2 className="size-4 shrink-0 text-success" /> : <FileDiff className="size-4 shrink-0 text-warning" />}
          <span className="truncate font-mono text-xs">{change.path}</span>
        </span>
        <Badge tone={change.kind === "added" ? "success" : "warning"}>{change.kind === "added" ? "new" : "changed"}</Badge>
      </button>
      {open && (
        <div className="border-t border-border">
          {error ? (
            <p className="p-3 text-sm text-danger">{error}</p>
          ) : !diff ? (
            <p className="p-3 text-sm text-muted">{remote === null ? "Loading…" : "Too large to show the differences."}</p>
          ) : (
            <pre tabIndex={0} aria-label={`Changes in ${change.path}`} className="max-h-80 overflow-auto p-2 font-mono text-xs leading-relaxed">
              {diff.map((l, i) => (
                <div
                  key={i}
                  className={clsx(
                    "whitespace-pre px-1",
                    l.type === "add" && "bg-success/10 text-success",
                    l.type === "del" && "bg-danger/10 text-danger",
                  )}
                >
                  {l.type === "add" ? "+ " : l.type === "del" ? "- " : "  "}
                  {l.text}
                </div>
              ))}
            </pre>
          )}
        </div>
      )}
    </li>
  );
}
