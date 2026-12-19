// Installed copy only. Never run scripts or check out files from a target under audit.
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { homedir, tmpdir } from "node:os";
import { createHash } from "node:crypto";
const here = dirname(fileURLToPath(import.meta.url));
const read = (p) =>
  fs.readFileSync(join(here, p), "utf8").replaceAll("\r\n", "\n");
const hash = (x) => createHash("sha256").update(x).digest("hex");
const [mode, name, flag] = process.argv.slice(2);
const fixture = mode === "fixture" || mode === "fixture-sync";
let simulatedRules = false,
  simulatedPR = false;
const shared = new Map();
function refresh() {
  const tree = api("repos/soratochi/.github/git/trees/main?recursive=1");
  requireOK(!tree.truncated);
  for (const p of Object.keys(baseline)) {
    const f = tree.tree.find((x) => x.path === p);
    requireOK(f?.mode === "100644" && f.size < 128000);
    const content = Buffer.from(
      api("repos/soratochi/.github/git/blobs/" + f.sha).content,
      "base64",
    )
      .toString("utf8")
      .replaceAll("\r\n", "\n");
    scan(content);
    shared.set(p, content);
  }
}
function requireOK(ok) {
  if (!ok) throw Error("check failed");
}
const run = (cwd, cmd, args, input) =>
  execFileSync(cmd, args, {
    cwd,
    input,
    stdio: ["pipe", "pipe", "pipe"],
    encoding: "utf8",
    windowsHide: true,
    timeout: 120000,
    maxBuffer: 32 * 1024 * 1024,
    env: {
      ...process.env,
      GIT_TERMINAL_PROMPT: "0",
      GH_PROMPT_DISABLED: "1",
      GH_HOST: "github.com",
    },
  });
const git = (cwd, ...args) => run(cwd, "git", args).trim();
function api(path, body) {
  if (fixture) {
    if (!body) return [];
    if (path.endsWith("/rulesets")) simulatedRules = true;
    else if (path.endsWith("/pulls")) simulatedPR = true;
    else throw Error("unexpected API");
    return {};
  }
  return JSON.parse(
    run(
      here,
      "gh",
      ["api", path, ...(body ? ["--method", "POST", "--input", "-"] : [])],
      body ? JSON.stringify(body) : undefined,
    ),
  );
}
function scan(s) {
  run(here, process.execPath, [join(here, "privacy/guard.mjs"), "stdin"], s);
}
const rules = JSON.parse(read("rules.json"));
const baseline = JSON.parse(read("baseline.json"));
function protect(path) {
  const list = api(path + "/rulesets?per_page=100");
  const r = list.find((x) => x.name === rules.name);
  if (!r) {
    api(path + "/rulesets", rules);
    return;
  }
  const actual = api(path + "/rulesets/" + r.id);
  requireOK(
    actual.enforcement === "active" &&
      actual.target === "branch" &&
      actual.conditions.ref_name.include.includes("~ALL") &&
      !actual.conditions.ref_name.exclude.length &&
      rules.rules.every((x) =>
        actual.rules.some(
          (y) =>
            x.type === y.type &&
            y.parameters.pattern === x.parameters.pattern &&
            !y.parameters.negate &&
            y.parameters.operator === "regex",
        ),
      ),
  );
}
const guard = "node .github/privacy/guard.mjs ";
function scripts(s) {
  s["privacy:pack"] = guard + "pack";
  s.prepublishOnly =
    guard +
    "publish && " +
    (s.prepublishOnly || "npm run build") +
    " && npm run privacy:pack";
  if (s.prepack) s.prepack += " && npm run privacy:pack";
  s.postpublish = [s.postpublish, guard + "public"]
    .filter(Boolean)
    .join(" && ");
}
function plan(n, get, makeNpm = false) {
  const updates = new Map(),
    review = [];
  const put = (p, v) => {
    if (get(p) !== v) updates.set(p, v);
  };
  let npm = false;
  if (makeNpm) {
    const pkg = {
      name: "@soratochi/" + n,
      version: "0.1.0",
      type: "module",
      main: "dist/index.js",
      files: ["dist"],
      scripts: { build: "node build.mjs" },
      publishConfig: { access: "public" },
    };
    scripts(pkg.scripts);
    put("package.json", JSON.stringify(pkg, null, 2) + "\n");
    put(
      "package-lock.json",
      JSON.stringify(
        {
          name: pkg.name,
          version: pkg.version,
          lockfileVersion: 3,
          requires: true,
          packages: { "": { name: pkg.name, version: pkg.version } },
        },
        null,
        2,
      ) + "\n",
    );
    put(
      "build.mjs",
      "import {mkdirSync,copyFileSync} from 'node:fs';\nmkdirSync('dist',{recursive:true});\ncopyFileSync('src/index.js','dist/index.js');\n",
    );
    put("src/index.js", "export {};\n");
    put(".gitignore", "node_modules/\ndist/\n*.tgz\n");
    put(".github/workflows/publish.yml", read("publish.yml"));
    npm = true;
  } else if (get("package.json")) {
    const pkg = JSON.parse(get("package.json"));
    const s = pkg.scripts || {};
    if (!pkg.private) {
      const flow =
        get(".github/workflows/publish.yml") ||
        get(".github/workflows/release.yml");
      if (
        s.build &&
        get("package-lock.json") &&
        Array.isArray(pkg.files) &&
        pkg.files.some((x) => /^dist(?:\/|$)/.test(x))
      ) {
        npm = true;
        if (
          !s["privacy:pack"] &&
          ![s.prepack, s.prepublishOnly, s.postpublish].some(Boolean)
        ) {
          scripts(s);
          put("package.json", JSON.stringify(pkg, null, 2) + "\n");
        } else if (
          s["privacy:pack"] !== guard + "pack" ||
          !s.prepublishOnly?.startsWith(guard + "publish &&") ||
          !s.prepublishOnly.includes("npm run privacy:pack") ||
          !s.postpublish?.includes(guard + "public")
        )
          review.push("npm scripts");
      } else review.push("npm layout");
      if (
        npm &&
        !flow &&
        pkg.name === "@soratochi/" + n &&
        !get(".github/workflows/publish.yaml") &&
        !get(".github/workflows/release.yaml")
      )
        put(".github/workflows/publish.yml", read("publish.yml"));
      if (
        !flow?.includes("id-token: write") ||
        !flow?.includes(guard + "history")
      )
        review.push("npm workflow and trust");
    }
  }
  for (const p of Object.keys(baseline)) {
    let value =
      shared.get(p) ??
      (p.endsWith("privacy.yml") ? read("privacy.yml") : read(p.slice(8)));
    if (p.endsWith("privacy.yml") && npm)
      value +=
        "      - run: npm ci --ignore-scripts\n      - run: npm run build\n      - run: npm run privacy:pack\n";
    const old = get(p);
    if (old === undefined || old === value || baseline[p].includes(hash(old)))
      put(p, value);
    else review.push(p);
  }
  for (const p of [
    "AGENTS.md",
    "CLAUDE.md",
    "GEMINI.md",
    ".github/copilot-instructions.md",
  ]) {
    const old = get(p);
    if (!old?.includes("## Public repository privacy"))
      put(p, (old ? old.trimEnd() + "\n\n" : "") + read("AGENTS.md"));
  }
  return { updates, review };
}
function url(n) {
  return "https://github.com/soratochi/" + n + ".git";
}
function push(dir, branch) {
  git(
    dir,
    "-c",
    "credential.helper=",
    "-c",
    "credential.helper=!gh auth git-credential",
    "push",
    "origin",
    "HEAD:refs/heads/" + branch,
  );
}
function init(dir) {
  run(dir, process.execPath, [join(here, "bootstrap.mjs"), "initialize"]);
  requireOK(
    git(dir, "config", "user.name") === "soratochi-bot" &&
      git(dir, "hook", "list", "pre-commit").includes("soratochi-pre-commit"),
  );
}
function create(n) {
  requireOK(
    /^[a-z0-9][a-z0-9._-]{0,88}$/.test(n) &&
      !n.endsWith(".git") &&
      !n.includes(".."),
  );
  scan(n);
  const dir = resolve(n);
  fs.mkdirSync(dir);
  git(dir, "init", "-b", "main");
  git(dir, "remote", "add", "origin", url(n));
  init(dir);
  const { updates } = plan(n, () => undefined, flag === "--npm");
  updates.set("README.md", "# " + n + "\n");
  for (const [file, data] of updates) {
    const p = join(dir, file);
    fs.mkdirSync(dirname(p), { recursive: true });
    fs.writeFileSync(p, data, { flag: "wx" });
  }
  git(dir, "add", "--", ...updates.keys());
  git(dir, "commit", "-m", "Initialize repository with privacy checks");
  run(dir, process.execPath, [join(here, "privacy/guard.mjs"), "history"]);
  if (!fixture) {
    const r = api("orgs/soratochi/repos", {
      name: n,
      private: false,
      auto_init: false,
    });
    requireOK(r.full_name === "soratochi/" + n && !r.private);
    protect("repos/" + r.full_name);
  }
  push(dir, "main");
  console.log("Initialized soratochi/" + n);
  if (flag === "--npm")
    console.log(
      "Check npm ownership and run npm trust list @soratochi/" +
        n +
        " before configuring Trusted Publishing for publish.yml. Never tag before verifying trust.",
    );
}
function audit(repo, repair) {
  const n = repo.name,
    path = "repos/soratochi/" + n;
  requireOK(
    /^[\w.-]+$/.test(n) &&
      repo.full_name === "soratochi/" + n &&
      repo.visibility === "public" &&
      !repo.fork,
  );
  scan(n);
  if (repair) protect(path);
  const dir = fs.mkdtempSync(join(tmpdir(), "soratochi-review-"));
  try {
    git(
      dir,
      "clone",
      "--no-checkout",
      "--single-branch",
      "--no-tags",
      url(n),
      ".",
    );
    init(dir);
    const files = new Map(
      git(dir, "ls-tree", "-r", "-z", "HEAD")
        .split("\0")
        .map((x) => x.split("\t"))
        .map(([m, p]) => [p, m]),
    );
    const get = (p) => {
      if (!files.has(p)) return undefined;
      requireOK(files.get(p).startsWith("100644 blob "));
      return run(dir, "git", ["show", "HEAD:" + p]).replaceAll("\r\n", "\n");
    };
    const { updates, review } = plan(n, get);
    console.log(n, updates.size, "changes", review.join(", "));
    if (!updates.size || !repair) return review.length === 0 && !updates.size;
    if (
      api(path + "/pulls?state=open&per_page=100").some((p) =>
        p.head.ref.startsWith("privacy/sync-"),
      )
    )
      return false;
    const branch =
      "privacy/sync-" +
      hash(git(dir, "rev-parse", "HEAD") + JSON.stringify([...updates])).slice(
        0,
        12,
      );
    git(dir, "read-tree", "HEAD");
    for (const [p, v] of updates) {
      const oid = run(dir, "git", ["hash-object", "-w", "--stdin"], v).trim();
      git(dir, "update-index", "--add", "--cacheinfo", "100644", oid, p);
    }
    git(dir, "commit", "-m", "Synchronize standard privacy checks");
    run(dir, process.execPath, [join(here, "privacy/guard.mjs"), "history"]);
    push(dir, branch);
    api(path + "/pulls", {
      head: branch,
      base: repo.default_branch,
      title: "Synchronize privacy checks",
      body: "Review shared checks and confirm compatibility before merging. No target project scripts were executed by the updater.",
    });
    return !review.length;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
try {
  requireOK(here === join(homedir(), ".soratochi", "standard-b"));
  if (fixture) requireOK(process.env.GIT_ALLOW_PROTOCOL === "file");
  else requireOK(api("user").login === "soratochi-bot");
  if (mode === "fixture-sync") {
    requireOK(
      audit(
        {
          name: "sample",
          full_name: "soratochi/sample",
          visibility: "public",
          default_branch: "main",
        },
        true,
      ),
    );
    requireOK(simulatedRules && simulatedPR);
  } else if (fixture || mode === "create") create(name);
  else {
    requireOK(["audit", "sync"].includes(mode));
    refresh();
    const repos = JSON.parse(
      run(here, "gh", [
        "api",
        "--paginate",
        "--slurp",
        "orgs/soratochi/repos?type=public&per_page=100",
      ]),
    ).flat();
    for (const r of repos) {
      if (r.archived || r.disabled || r.visibility !== "public") continue;
      try {
        if (!audit(r, mode === "sync")) process.exitCode = 1;
      } catch {
        console.error("Review required for repository ID", r.id);
        process.exitCode = 1;
      }
    }
  }
} catch {
  console.error(
    "Stopped safely. Check prerequisites, bot access and repository state.",
  );
  process.exitCode = 1;
}
