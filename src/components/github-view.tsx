"use client";

import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { CheckCircle2, ExternalLink, GitBranch, KeyRound, Loader2, LogOut, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { getDb } from "@/lib/db";
import { GitHubClient, GitHubError, looksLikeToken, TOKEN_HELP_URL } from "@/lib/github";
import { clearConnection, saveConnection, useGitHubConnection } from "@/lib/github-token";
import { Badge, Button, Card, CardTitle, PageHeader } from "./ui";

export function GitHubView() {
  const conn = useGitHubConnection();
  const projects = useLiveQuery(
    async () => (await getDb().projects.orderBy("createdAt").reverse().toArray()).filter((p) => p.status === "generated" || p.status === "committed"),
    [],
  );

  return (
    <>
      <PageHeader
        title="GitHub Projects"
        description="Publish your portfolio projects to GitHub. Nothing is committed or pushed until you've reviewed the changes and approved them."
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="flex flex-col gap-6">
          {conn === undefined ? <div className="h-40 animate-pulse rounded-2xl bg-surface-2" /> : <ConnectCard />}
          <Card>
            <CardTitle hint="Generate a project in the Project Generator, then publish it from its page.">Your projects</CardTitle>
            {!projects ? null : projects.length === 0 ? (
              <p className="text-sm text-muted">
                No projects with code yet.{" "}
                <Link href="/projects" className="text-accent underline">
                  Open the Project Generator
                </Link>
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {projects.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-3">
                    <div className="min-w-0">
                      <Link href={`/projects/view?id=${p.id}#publish`} className="font-medium hover:text-accent">
                        {p.title}
                      </Link>
                      {p.github ? (
                        <p className="mt-0.5 text-xs text-muted">
                          {p.github.owner}/{p.github.repo} · last push {new Date(p.github.pushedAt).toLocaleString()}
                        </p>
                      ) : (
                        <p className="mt-0.5 text-xs text-muted">Not on GitHub yet</p>
                      )}
                    </div>
                    {p.github ? (
                      <a href={p.repoUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm text-accent">
                        <Badge tone="success">On GitHub</Badge> <ExternalLink className="size-3.5" />
                      </a>
                    ) : (
                      <Link href={`/projects/view?id=${p.id}#publish`}>
                        <Badge tone="accent">Publish</Badge>
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
        <Card className="h-fit">
          <CardTitle>How your GitHub is protected</CardTitle>
          <ul className="flex flex-col gap-2.5 text-sm text-muted">
            {[
              "Use a fine-grained token limited to the repositories you choose, with only \"Contents\" access. It can't touch your other repositories or your account.",
              "The token goes straight from your browser to GitHub. It never reaches this app's server and isn't included in backups.",
              "By default the token is forgotten when you close this tab.",
              "Before each push you see every new and changed file, the safety check result, and must tick an approval box.",
              "The app never deletes files on GitHub and never force-pushes.",
            ].map((t) => (
              <li key={t} className="flex gap-2">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" />
                {t}
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}

function ConnectCard() {
  const conn = useGitHubConnection();
  const [token, setToken] = useState("");
  const [remember, setRemember] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function connect() {
    const t = token.trim();
    if (!looksLikeToken(t)) {
      setError("That doesn't look like a GitHub token. Fine-grained tokens start with \"github_pat_\".");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const user = await new GitHubClient(t).getUser();
      saveConnection(t, user.login, remember);
      setToken("");
    } catch (e) {
      setError(e instanceof GitHubError ? e.message : "Couldn't connect to GitHub.");
    } finally {
      setBusy(false);
    }
  }

  if (conn) {
    return (
      <Card className="border-success/50">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="flex items-center gap-2 font-semibold">
              <CheckCircle2 className="size-5 text-success" /> Connected as {conn.login}
            </p>
            <p className="mt-1 text-sm text-muted">
              {conn.remembered ? "Remembered in this browser until you disconnect." : "Forgotten when you close this tab."}
            </p>
          </div>
          <Button variant="secondary" onClick={() => clearConnection()}>
            <LogOut className="size-4" /> Disconnect
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <Card>
      <h2 className="flex items-center gap-2 text-base font-semibold">
        <GitBranch className="size-5 text-accent" /> Connect GitHub
      </h2>
      <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm">
        <li>
          Open{" "}
          <a href={TOKEN_HELP_URL} target="_blank" rel="noopener noreferrer" className="text-accent underline">
            GitHub → Fine-grained personal access tokens → Generate new token
          </a>
          .
        </li>
        <li>Give it a name (e.g. &quot;Job Search Assistant&quot;) and an expiry date, for example 30 days.</li>
        <li>
          Under <strong>Repository access</strong>, choose <strong>Only select repositories</strong> and pick the portfolio
          repositories (create an empty repository on GitHub first; you can edit the token later to add more).
        </li>
        <li>
          Under <strong>Permissions → Repository permissions</strong>, set <strong>Contents</strong> to{" "}
          <strong>Read and write</strong>. Nothing else is needed.
        </li>
        <li>Generate the token, copy it and paste it below. Free; GitHub doesn&apos;t charge for this.</li>
      </ol>
      <label className="mt-4 block text-sm font-medium" htmlFor="gh-token">
        Token
      </label>
      <input
        id="gh-token"
        type="password"
        autoComplete="off"
        spellCheck={false}
        value={token}
        onChange={(e) => setToken(e.target.value)}
        placeholder="github_pat_…"
        className="mt-1 w-full rounded-xl border border-border bg-surface px-3 py-2 font-mono text-sm outline-none focus:border-accent"
      />
      <label className="mt-3 flex items-start gap-2 text-sm">
        <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="mt-1" />
        <span>
          Remember on this device <span className="text-muted">(only on your own computer; otherwise it&apos;s forgotten when the tab closes)</span>
        </span>
      </label>
      {error && (
        <p role="alert" className="mt-3 rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger">
          {error}
        </p>
      )}
      <Button className="mt-4" onClick={connect} disabled={!token.trim() || busy}>
        {busy ? <Loader2 className="size-4 animate-spin" /> : <KeyRound className="size-4" />} Connect
      </Button>
    </Card>
  );
}
