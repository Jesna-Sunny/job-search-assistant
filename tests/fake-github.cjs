/* eslint-disable @typescript-eslint/no-require-imports */
// An in-memory imitation of the parts of GitHub's REST API the app uses.
// Shared by the unit tests and the browser tests, so no real repository is touched.
const crypto = require("node:crypto");

const sha1 = (s) => crypto.createHash("sha1").update(s).digest("hex");
const blobSha = (buf) => sha1(Buffer.concat([Buffer.from(`blob ${buf.length}\0`), buf]));

function createFakeGitHub({ token, login = "test-user", repos = {} }) {
  // repos: { "owner/name": { private, canPush, defaultBranch, files?: {path: content} } }
  const state = {};
  const blobs = new Map();
  const trees = new Map(); // sha -> Map(path -> blobSha)
  const commits = new Map(); // sha -> { tree, parents, message }
  const log = [];
  let n = 0;
  const newSha = () => sha1(`obj${n++}${Math.random()}`);

  for (const [full, r] of Object.entries(repos)) {
    const repo = { ...r, refs: {} };
    if (r.files && Object.keys(r.files).length) {
      const t = new Map();
      for (const [p, c] of Object.entries(r.files)) {
        const buf = Buffer.from(c);
        const s = blobSha(buf);
        blobs.set(s, buf);
        t.set(p, s);
      }
      const treeSha = newSha();
      trees.set(treeSha, t);
      const c = newSha();
      commits.set(c, { tree: treeSha, parents: [], message: "init" });
      repo.refs[r.defaultBranch] = c;
    }
    state[full] = repo;
  }

  function handle(method, url, headers, bodyText) {
    const res = (status, json) => ({ status, json });
    if ((headers.authorization || headers.Authorization) !== `Bearer ${token}`) return res(401, { message: "Bad credentials" });
    const u = new URL(url);
    const path = decodeURIComponent(u.pathname);
    const body = bodyText ? JSON.parse(bodyText) : undefined;
    log.push({ method, path, body });
    if (method === "GET" && path === "/user") return res(200, { login, name: "Test", html_url: `https://github.com/${login}` });

    const m = path.match(/^\/repos\/([^/]+)\/([^/]+)(\/.*)?$/);
    if (!m) return res(404, { message: "Not Found" });
    const full = `${m[1]}/${m[2]}`;
    const repo = state[full];
    if (!repo) return res(404, { message: "Not Found" });
    const rest = m[3] || "";
    const write = method !== "GET";
    if (write && !repo.canPush) return res(403, { message: "Resource not accessible by personal access token" });

    if (method === "GET" && rest === "")
      return res(200, { full_name: full, html_url: `https://github.com/${full}`, default_branch: repo.defaultBranch, private: !!repo.private, permissions: { push: !!repo.canPush } });

    let r;
    if ((r = rest.match(/^\/git\/ref\/heads\/(.+)$/)) && method === "GET") {
      if (!Object.keys(repo.refs).length) return res(409, { message: "Git Repository is empty." });
      const sha = repo.refs[r[1]];
      return sha ? res(200, { object: { sha } }) : res(404, { message: "Not Found" });
    }
    if ((r = rest.match(/^\/git\/commits\/(\w+)$/)) && method === "GET") {
      const c = commits.get(r[1]);
      return c ? res(200, { sha: r[1], tree: { sha: c.tree } }) : res(404, {});
    }
    if ((r = rest.match(/^\/git\/trees\/(\w+)$/)) && method === "GET") {
      const t = trees.get(r[1]);
      return t ? res(200, { sha: r[1], truncated: false, tree: [...t].map(([p, s]) => ({ path: p, type: "blob", sha: s })) }) : res(404, {});
    }
    if ((r = rest.match(/^\/git\/blobs\/(\w+)$/)) && method === "GET") {
      const b = blobs.get(r[1]);
      return b ? res(200, { sha: r[1], encoding: "base64", content: b.toString("base64").replace(/(.{60})/g, "$1\n") }) : res(404, {});
    }
    if (!Object.keys(repo.refs).length && rest.startsWith("/git/")) return res(409, { message: "Git Repository is empty." });
    if (rest === "/git/blobs" && method === "POST") {
      const buf = Buffer.from(body.content, body.encoding === "base64" ? "base64" : "utf8");
      const s = blobSha(buf);
      blobs.set(s, buf);
      return res(201, { sha: s });
    }
    if (rest === "/git/trees" && method === "POST") {
      const t = new Map(body.base_tree ? trees.get(body.base_tree) : []);
      for (const e of body.tree) t.set(e.path, e.sha);
      const s = newSha();
      trees.set(s, t);
      return res(201, { sha: s });
    }
    if (rest === "/git/commits" && method === "POST") {
      const s = newSha();
      commits.set(s, { tree: body.tree, parents: body.parents, message: body.message });
      return res(201, { sha: s });
    }
    if ((r = rest.match(/^\/git\/refs\/heads\/(.+)$/)) && method === "PATCH") {
      const cur = repo.refs[r[1]];
      const c = commits.get(body.sha);
      if (!c) return res(422, { message: "Object does not exist" });
      if (!body.force && !c.parents.includes(cur)) return res(422, { message: "Update is not a fast forward" });
      repo.refs[r[1]] = body.sha;
      return res(200, { object: { sha: body.sha } });
    }
    if ((r = rest.match(/^\/contents\/(.+)$/)) && method === "PUT") {
      const branch = body.branch || repo.defaultBranch;
      const buf = Buffer.from(body.content, "base64");
      const s = blobSha(buf);
      blobs.set(s, buf);
      const parent = repo.refs[branch];
      const t = new Map(parent ? trees.get(commits.get(parent).tree) : []);
      t.set(r[1], s);
      const ts = newSha();
      trees.set(ts, t);
      const c = newSha();
      commits.set(c, { tree: ts, parents: parent ? [parent] : [], message: body.message });
      repo.refs[branch] = c;
      return res(201, { commit: { sha: c } });
    }
    return res(404, { message: `Not handled: ${method} ${rest}` });
  }

  /** Files on a branch as { path: content }. */
  function filesOf(full, branch) {
    const repo = state[full];
    const head = repo.refs[branch || repo.defaultBranch];
    if (!head) return {};
    const out = {};
    for (const [p, s] of trees.get(commits.get(head).tree)) out[p] = blobs.get(s).toString();
    return out;
  }

  function headOf(full) {
    const repo = state[full];
    return repo.refs[repo.defaultBranch];
  }

  function commitsOf(full) {
    const out = [];
    let c = headOf(full);
    while (c) {
      const x = commits.get(c);
      out.push({ sha: c, message: x.message });
      c = x.parents[0];
    }
    return out;
  }

  /** Simulates someone else pushing to the repository. */
  function externalPush(full, path, content) {
    const repo = state[full];
    const parent = repo.refs[repo.defaultBranch];
    const buf = Buffer.from(content);
    const s = blobSha(buf);
    blobs.set(s, buf);
    const t = new Map(trees.get(commits.get(parent).tree));
    t.set(path, s);
    const ts = newSha();
    trees.set(ts, t);
    const c = newSha();
    commits.set(c, { tree: ts, parents: [parent], message: "external" });
    repo.refs[repo.defaultBranch] = c;
  }

  /** A fetch() replacement for unit tests. */
  async function fetchImpl(url, init = {}) {
    const { status, json } = handle(init.method || "GET", String(url), init.headers || {}, init.body);
    return new Response(status === 204 ? null : JSON.stringify(json), { status, headers: { "content-type": "application/json" } });
  }

  return { handle, fetchImpl, filesOf, headOf, commitsOf, externalPush, log };
}

module.exports = { createFakeGitHub, blobSha };
