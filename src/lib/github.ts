/**
 * Minimal GitHub REST client that runs in the browser. The user's token is sent
 * only to api.github.com, never to this app's server.
 */

export const GITHUB_API = "https://api.github.com";

export class GitHubError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

export interface RepoRef {
  owner: string;
  repo: string;
}

export interface RepoInfo {
  fullName: string;
  htmlUrl: string;
  defaultBranch: string;
  private: boolean;
  canPush: boolean;
}

export interface RemoteTree {
  commitSha: string;
  treeSha: string;
  /** path → blob sha */
  files: Map<string, string>;
  truncated: boolean;
}

export interface PushResult {
  sha: string;
  url: string;
  commits: number;
}

const OWNER_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const REPO_RE = /^[A-Za-z0-9._-]{1,100}$/;

/** Accepts "owner/name" or a github.com URL. */
export function parseRepoInput(input: string): RepoRef | null {
  let s = input.trim();
  const url = s.match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([^/\s]+)\/([^/\s?#]+?)(?:\.git)?\/?(?:[?#].*)?$/i);
  if (url) s = `${url[1]}/${url[2]}`;
  const parts = s.split("/");
  if (parts.length !== 2) return null;
  const [owner, repo] = parts;
  if (!OWNER_RE.test(owner) || !REPO_RE.test(repo) || repo === "." || repo === "..") return null;
  return { owner, repo };
}

/** Rough format check, so obviously wrong pastes are caught before any request. */
export function looksLikeToken(token: string): boolean {
  return /^(github_pat_[A-Za-z0-9_]{20,}|gh[pousr]_[A-Za-z0-9]{30,})$/.test(token.trim());
}

export function isValidBranch(b: string): boolean {
  return /^[A-Za-z0-9._/-]{1,100}$/.test(b) && !b.includes("..") && !b.startsWith("/") && !b.endsWith("/") && !b.endsWith(".lock");
}

function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

function fromBase64(b64: string): string {
  const bin = atob(b64.replace(/\s/g, ""));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

/** The SHA Git gives a file's content ("blob <size>\0<content>"), to compare with GitHub without downloading. */
export async function gitBlobSha(content: string): Promise<string> {
  const body = new TextEncoder().encode(content);
  const header = new TextEncoder().encode(`blob ${body.length}\0`);
  const all = new Uint8Array(header.length + body.length);
  all.set(header);
  all.set(body, header.length);
  const hash = await crypto.subtle.digest("SHA-1", all);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const enc = encodeURIComponent;

export class GitHubClient {
  constructor(
    private token: string,
    private fetchImpl: typeof fetch = (...a) => fetch(...a),
  ) {}

  private async request<T>(method: string, path: string, body?: unknown, okStatuses: number[] = []): Promise<T> {
    let res: Response;
    try {
      res = await this.fetchImpl(`${GITHUB_API}${path}`, {
        method,
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Bearer ${this.token}`,
          "X-GitHub-Api-Version": "2022-11-28",
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        cache: "no-store",
      });
    } catch {
      throw new GitHubError("Couldn't reach GitHub. Check your internet connection.", 0);
    }
    if (!res.ok && !okStatuses.includes(res.status)) {
      let detail = "";
      try {
        detail = ((await res.json()) as { message?: string }).message ?? "";
      } catch {
        /* ignore */
      }
      throw new GitHubError(friendlyError(res.status, detail, res.headers.get("x-ratelimit-remaining")), res.status);
    }
    if (res.status === 204) return undefined as T;
    return (await res.json().catch(() => ({}))) as T;
  }

  async getUser(): Promise<{ login: string; name: string | null; htmlUrl: string }> {
    const u = await this.request<{ login: string; name: string | null; html_url: string }>("GET", "/user");
    return { login: u.login, name: u.name, htmlUrl: u.html_url };
  }

  async getRepo({ owner, repo }: RepoRef): Promise<RepoInfo> {
    const r = await this.request<{
      full_name: string;
      html_url: string;
      default_branch: string;
      private: boolean;
      permissions?: { push?: boolean };
    }>("GET", `/repos/${enc(owner)}/${enc(repo)}`);
    return {
      fullName: r.full_name,
      htmlUrl: r.html_url,
      defaultBranch: r.default_branch,
      private: r.private,
      canPush: !!r.permissions?.push,
    };
  }

  /** The branch's current files, or null when the repository (or branch) is still empty. */
  async getTree({ owner, repo }: RepoRef, branch: string): Promise<RemoteTree | null> {
    const ref = await this.request<{ object?: { sha: string } }>(
      "GET",
      `/repos/${enc(owner)}/${enc(repo)}/git/ref/heads/${branch.split("/").map(enc).join("/")}`,
      undefined,
      [404, 409],
    );
    if (!ref?.object?.sha) return null;
    const commit = await this.request<{ tree: { sha: string } }>(
      "GET",
      `/repos/${enc(owner)}/${enc(repo)}/git/commits/${ref.object.sha}`,
    );
    const tree = await this.request<{ tree: { path: string; type: string; sha: string }[]; truncated: boolean }>(
      "GET",
      `/repos/${enc(owner)}/${enc(repo)}/git/trees/${commit.tree.sha}?recursive=1`,
    );
    const files = new Map<string, string>();
    for (const e of tree.tree) if (e.type === "blob") files.set(e.path, e.sha);
    return { commitSha: ref.object.sha, treeSha: commit.tree.sha, files, truncated: tree.truncated };
  }

  async getBlobText({ owner, repo }: RepoRef, sha: string): Promise<string> {
    const b = await this.request<{ content: string; encoding: string }>(
      "GET",
      `/repos/${enc(owner)}/${enc(repo)}/git/blobs/${sha}`,
    );
    return b.encoding === "base64" ? fromBase64(b.content) : b.content;
  }

  /**
   * Commits the given files on top of the branch and moves the branch to it.
   * Files not listed are left as they are on GitHub (nothing is deleted).
   */
  async pushFiles(opts: {
    ref: RepoRef;
    branch: string;
    files: { path: string; content: string }[];
    message: string;
    /** The tree the user reviewed: the push stops if the branch moved since then. */
    expectedHead: string | null;
  }): Promise<PushResult> {
    const { ref, branch, message } = opts;
    const base = `/repos/${enc(ref.owner)}/${enc(ref.repo)}`;
    if (!opts.files.length) throw new GitHubError("There are no changes to push.", 0);

    let remote = await this.getTree(ref, branch);
    if ((remote?.commitSha ?? null) !== opts.expectedHead) {
      throw new GitHubError("The repository changed since you reviewed it. Review the changes again.", 409);
    }

    let files = opts.files;
    let commits = 0;
    if (!remote) {
      // An empty repository has no branch yet, and GitHub's Git Data API needs one.
      // The Contents API creates the first commit (and the branch) with one file.
      const first = files.find((f) => f.path === "README.md") ?? files[0];
      await this.request("PUT", `${base}/contents/${first.path.split("/").map(enc).join("/")}`, {
        message,
        content: toBase64(first.content),
        // No branch here: in an empty repository GitHub creates the default branch.
      });
      commits++;
      files = files.filter((f) => f !== first);
      remote = await this.getTree(ref, branch);
      if (!remote) throw new GitHubError("GitHub didn't create the branch. Try again.", 0);
      if (!files.length) {
        return { sha: remote.commitSha, url: `https://github.com/${ref.owner}/${ref.repo}/commit/${remote.commitSha}`, commits };
      }
    }

    const tree: { path: string; mode: "100644"; type: "blob"; sha: string }[] = [];
    for (const f of files) {
      const blob = await this.request<{ sha: string }>("POST", `${base}/git/blobs`, {
        content: toBase64(f.content),
        encoding: "base64",
      });
      tree.push({ path: f.path, mode: "100644", type: "blob", sha: blob.sha });
    }
    const newTree = await this.request<{ sha: string }>("POST", `${base}/git/trees`, { base_tree: remote.treeSha, tree });
    const commit = await this.request<{ sha: string }>("POST", `${base}/git/commits`, {
      message,
      tree: newTree.sha,
      parents: [remote.commitSha],
    });
    await this.request("PATCH", `${base}/git/refs/heads/${branch.split("/").map(enc).join("/")}`, {
      sha: commit.sha,
      force: false,
    });
    commits++;

    // Confirm with GitHub that the branch really points at the new commit.
    const check = await this.getTree(ref, branch);
    if (check?.commitSha !== commit.sha) {
      throw new GitHubError("GitHub didn't confirm the push. Open the repository to check.", 0);
    }
    return { sha: commit.sha, url: `https://github.com/${ref.owner}/${ref.repo}/commit/${commit.sha}`, commits };
  }
}

function friendlyError(status: number, detail: string, rateRemaining: string | null): string {
  if (status === 401) return "GitHub rejected the token. It may be wrong, expired or revoked. Connect again with a new token.";
  if (status === 403 && rateRemaining === "0") return "GitHub's rate limit was reached. Wait a few minutes and try again.";
  if (status === 403) return "The token doesn't have permission for this. Give it \"Contents: Read and write\" access to this repository.";
  if (status === 404) return "Not found, or the token has no access to it. Check the name and that the token includes this repository.";
  if (status === 409) return "The repository is empty or changed during the push. Review again and retry.";
  if (status === 422) return `GitHub refused the request${detail ? `: ${detail}` : ""}.`;
  return `GitHub error ${status}${detail ? `: ${detail}` : ""}.`;
}

/* ------------------------------------------------------------------ */
/* Change planning and diffs                                           */
/* ------------------------------------------------------------------ */

export interface FileChange {
  path: string;
  kind: "added" | "modified" | "unchanged";
  content: string;
  remoteSha?: string;
}

export async function planChanges(
  files: { path: string; content: string }[],
  remote: RemoteTree | null,
): Promise<{ changes: FileChange[]; remoteOnly: string[] }> {
  const changes: FileChange[] = [];
  for (const f of files) {
    const remoteSha = remote?.files.get(f.path);
    if (!remoteSha) changes.push({ path: f.path, kind: "added", content: f.content });
    else if ((await gitBlobSha(f.content)) === remoteSha) changes.push({ path: f.path, kind: "unchanged", content: f.content, remoteSha });
    else changes.push({ path: f.path, kind: "modified", content: f.content, remoteSha });
  }
  const local = new Set(files.map((f) => f.path));
  const remoteOnly = remote ? [...remote.files.keys()].filter((p) => !local.has(p)).sort() : [];
  return { changes, remoteOnly };
}

export type DiffLine = { type: "same" | "add" | "del"; text: string };

/** Line diff (LCS). Returns null when the files are too big to compare quickly. */
export function lineDiff(before: string, after: string, maxCells = 4_000_000): DiffLine[] | null {
  const a = before.split("\n");
  const b = after.split("\n");
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length, endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
  }
  const ma = a.slice(start, endA), mb = b.slice(start, endB);
  if ((ma.length + 1) * (mb.length + 1) > maxCells) return null;
  const w = mb.length + 1;
  const dp = new Uint32Array((ma.length + 1) * w);
  for (let i = ma.length - 1; i >= 0; i--) {
    for (let j = mb.length - 1; j >= 0; j--) {
      dp[i * w + j] = ma[i] === mb[j] ? dp[(i + 1) * w + j + 1] + 1 : Math.max(dp[(i + 1) * w + j], dp[i * w + j + 1]);
    }
  }
  const out: DiffLine[] = a.slice(0, start).map((text) => ({ type: "same", text }));
  let i = 0, j = 0;
  while (i < ma.length && j < mb.length) {
    if (ma[i] === mb[j]) {
      out.push({ type: "same", text: ma[i] });
      i++;
      j++;
    } else if (dp[(i + 1) * w + j] >= dp[i * w + j + 1]) out.push({ type: "del", text: ma[i++] });
    else out.push({ type: "add", text: mb[j++] });
  }
  while (i < ma.length) out.push({ type: "del", text: ma[i++] });
  while (j < mb.length) out.push({ type: "add", text: mb[j++] });
  for (const text of a.slice(endA)) out.push({ type: "same", text });
  return out;
}

/** Link that opens GitHub's "new repository" page with the name filled in. */
export function newRepoUrl(name: string, description: string): string {
  const p = new URLSearchParams({ name, description: description.slice(0, 300), visibility: "public" });
  return `https://github.com/new?${p}`;
}

export const TOKEN_HELP_URL = "https://github.com/settings/personal-access-tokens/new";
