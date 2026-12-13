import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import {
  GitHubClient,
  gitBlobSha,
  isValidBranch,
  lineDiff,
  looksLikeToken,
  newRepoUrl,
  parseRepoInput,
  planChanges,
} from "@/lib/github";

const require = createRequire(import.meta.url);
const { createFakeGitHub, blobSha } = require("./fake-github.cjs");

const TOKEN = "github_pat_" + "x".repeat(40);
const files = [
  { path: "README.md", content: "# Demo\n\nPersonal portfolio project.\n" },
  { path: "src/app.py", content: "print('hej Göteborg')\n" },
  { path: "tests/test_app.py", content: "def test():\n    assert True\n" },
];

function setup(repos: Record<string, unknown>) {
  const gh = createFakeGitHub({ token: TOKEN, login: "jesna", repos });
  return { gh, client: new GitHubClient(TOKEN, gh.fetchImpl as typeof fetch) };
}

describe("input validation", () => {
  it("parses repository names and URLs", () => {
    expect(parseRepoInput("jesna/log-tool")).toEqual({ owner: "jesna", repo: "log-tool" });
    expect(parseRepoInput("https://github.com/jesna/log-tool.git")).toEqual({ owner: "jesna", repo: "log-tool" });
    expect(parseRepoInput("github.com/jesna/log-tool/")).toEqual({ owner: "jesna", repo: "log-tool" });
    expect(parseRepoInput("jesna")).toBeNull();
    expect(parseRepoInput("jesna/../x")).toBeNull();
    expect(parseRepoInput("-bad/x")).toBeNull();
    expect(parseRepoInput("a/b c")).toBeNull();
  });

  it("checks token and branch formats", () => {
    expect(looksLikeToken(TOKEN)).toBe(true);
    expect(looksLikeToken("ghp_" + "a".repeat(36))).toBe(true);
    expect(looksLikeToken("hello")).toBe(false);
    expect(isValidBranch("main")).toBe(true);
    expect(isValidBranch("feature/x")).toBe(true);
    expect(isValidBranch("a..b")).toBe(false);
  });

  it("builds the new-repository link", () => {
    expect(newRepoUrl("log-tool", "Demo")).toBe("https://github.com/new?name=log-tool&description=Demo&visibility=public");
  });
});

describe("gitBlobSha", () => {
  it("matches Git's own blob hash", async () => {
    expect(await gitBlobSha("hello\n")).toBe("ce013625030ba8dba906f756967f9e9ca394464a");
    expect(await gitBlobSha("hej Göteborg\n")).toBe(blobSha(Buffer.from("hej Göteborg\n")));
  });
});

describe("lineDiff", () => {
  it("shows added and removed lines", () => {
    expect(lineDiff("a\nb\nc", "a\nB\nc\nd")).toEqual([
      { type: "same", text: "a" },
      { type: "del", text: "b" },
      { type: "add", text: "B" },
      { type: "same", text: "c" },
      { type: "add", text: "d" },
    ]);
  });
  it("gives up on huge files", () => {
    expect(lineDiff("x\n".repeat(3000), "y\n".repeat(3000), 1000)).toBeNull();
  });
});

describe("GitHubClient", () => {
  it("reads the user and rejects a bad token", async () => {
    const { client, gh } = setup({});
    expect((await client.getUser()).login).toBe("jesna");
    const bad = new GitHubClient("github_pat_wrong", gh.fetchImpl as typeof fetch);
    await expect(bad.getUser()).rejects.toThrow(/rejected the token/);
  });

  it("reports missing repos and read-only access", async () => {
    const { client } = setup({ "jesna/ro": { defaultBranch: "main", canPush: false, files: { "a.txt": "a" } } });
    await expect(client.getRepo({ owner: "jesna", repo: "nope" })).rejects.toThrow(/Not found/);
    expect((await client.getRepo({ owner: "jesna", repo: "ro" })).canPush).toBe(false);
  });

  it("pushes to an empty repository (README first, then the rest)", async () => {
    const { client, gh } = setup({ "jesna/demo": { defaultBranch: "main", canPush: true } });
    const ref = { owner: "jesna", repo: "demo" };
    expect(await client.getTree(ref, "main")).toBeNull();
    const plan = await planChanges(files, null);
    expect(plan.changes.every((c) => c.kind === "added")).toBe(true);
    const result = await client.pushFiles({ ref, branch: "main", files, message: "Add demo", expectedHead: null });
    expect(result.commits).toBe(2);
    expect(result.sha).toBe(gh.headOf("jesna/demo"));
    expect(result.url).toBe(`https://github.com/jesna/demo/commit/${result.sha}`);
    expect(gh.filesOf("jesna/demo")).toEqual(Object.fromEntries(files.map((f) => [f.path, f.content])));
    expect(gh.commitsOf("jesna/demo").map((c: { message: string }) => c.message)).toEqual(["Add demo", "Add demo"]);
  });

  it("pushes only changed files, keeps other files, and shows the remote version", async () => {
    const { client, gh } = setup({
      "jesna/demo": { defaultBranch: "main", canPush: true, files: { "README.md": files[0].content, "src/app.py": "old\n", "LICENSE": "MIT\n" } },
    });
    const ref = { owner: "jesna", repo: "demo" };
    const remote = await client.getTree(ref, "main");
    const plan = await planChanges(files, remote);
    expect(plan.changes.map((c) => [c.path, c.kind])).toEqual([
      ["README.md", "unchanged"],
      ["src/app.py", "modified"],
      ["tests/test_app.py", "added"],
    ]);
    expect(plan.remoteOnly).toEqual(["LICENSE"]);
    expect(await client.getBlobText(ref, plan.changes[1].remoteSha!)).toBe("old\n");

    const changed = plan.changes.filter((c) => c.kind !== "unchanged");
    const before = gh.log.length;
    const r = await client.pushFiles({ ref, branch: "main", files: changed, message: "Update", expectedHead: remote!.commitSha });
    expect(r.commits).toBe(1);
    const blobPosts = gh.log.slice(before).filter((l: { method: string; path: string }) => l.method === "POST" && l.path.endsWith("/git/blobs"));
    expect(blobPosts).toHaveLength(2);
    expect(gh.filesOf("jesna/demo")).toMatchObject({ "LICENSE": "MIT\n", "src/app.py": files[1].content, "tests/test_app.py": files[2].content });
    // No force pushes
    expect(gh.log.filter((l: { method: string; body?: { force?: boolean } }) => l.method === "PATCH").every((l: { body?: { force?: boolean } }) => l.body?.force === false)).toBe(true);
  });

  it("refuses to push when the branch moved after the review", async () => {
    const { client, gh } = setup({ "jesna/demo": { defaultBranch: "main", canPush: true, files: { "README.md": "x\n" } } });
    const ref = { owner: "jesna", repo: "demo" };
    const remote = await client.getTree(ref, "main");
    gh.externalPush("jesna/demo", "other.txt", "someone else\n");
    await expect(
      client.pushFiles({ ref, branch: "main", files, message: "Update", expectedHead: remote!.commitSha }),
    ).rejects.toThrow(/changed since you reviewed/);
    expect(gh.filesOf("jesna/demo")["src/app.py"]).toBeUndefined();
  });

  it("explains a missing write permission", async () => {
    const { client } = setup({ "jesna/ro": { defaultBranch: "main", canPush: false, files: { "a.txt": "a" } } });
    const ref = { owner: "jesna", repo: "ro" };
    const remote = await client.getTree(ref, "main");
    await expect(
      client.pushFiles({ ref, branch: "main", files, message: "x", expectedHead: remote!.commitSha }),
    ).rejects.toThrow(/doesn't have permission/);
  });

  it("only ever talks to api.github.com with the token", async () => {
    const seen: { url: string; auth: string }[] = [];
    const { gh } = setup({ "jesna/demo": { defaultBranch: "main", canPush: true } });
    const spy = (async (url: string, init: RequestInit) => {
      seen.push({ url, auth: (init.headers as Record<string, string>).Authorization });
      return gh.fetchImpl(url, init);
    }) as typeof fetch;
    const client = new GitHubClient(TOKEN, spy);
    await client.pushFiles({ ref: { owner: "jesna", repo: "demo" }, branch: "main", files, message: "m", expectedHead: null });
    expect(seen.length).toBeGreaterThan(3);
    expect(seen.every((s) => s.url.startsWith("https://api.github.com/") && s.auth === `Bearer ${TOKEN}`)).toBe(true);
  });
});
