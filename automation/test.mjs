import fs from "node:fs";
import { spawnSync } from "node:child_process";
import { join, dirname } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const root = fs.mkdtempSync(join(tmpdir(), "soratochi-fixture-"));
const env = {
  ...process.env,
  HOME: root,
  USERPROFILE: root,
  GIT_CONFIG_GLOBAL: join(root, ".gitconfig"),
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_ALLOW_PROTOCOL: "file",
  GIT_TERMINAL_PROMPT: "0",
};
for (const k of Object.keys(env))
  if (
    /^GIT_(CONFIG_(COUNT|KEY|VALUE)|DIR|WORK_TREE|INDEX|AUTHOR|COMMITTER)|^GH_|^GITHUB_/.test(
      k,
    )
  )
    delete env[k];
function run(cwd, cmd, args, bad = false) {
  const r = spawnSync(cmd, args, { cwd, env, encoding: "utf8" });
  if (bad) {
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /Privacy check blocked/);
  } else assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
}
const git = (...args) => run(root, "git", args);
const node = (...args) => run(root, process.execPath, args);
try {
  const policy = join(root, ".soratochi/privacy-v1");
  fs.mkdirSync(policy, { recursive: true });
  fs.writeFileSync(join(policy, "private-terms.json"), '["FixtureSurname"]');
  git("config", "--global", "user.name", "Personal");
  git("config", "--global", "user.email", "personal" + "@" + "mail.invalid");
  node(join(here, "bootstrap.mjs"), "setup");
  node(join(here, "bootstrap.mjs"), "setup");
  const bin = join(root, ".soratochi/standard-b");
  const remote = join(root, "remote.git");
  git("init", "--bare", "-b", "main", remote);
  const local = pathToFileURL(remote).href;
  const urls = [
    "https://github.com/soratochi/sample.git",
    "git" + "@" + "github.com:soratochi/sample",
    "ssh://git" + "@" + "github.com/soratochi/sample",
    "https://bot" + "@" + "github.com/soratochi/sample",
  ];
  for (const url of [...urls, "https://github.com/personal/fork"])
    git("config", "--global", "--add", "url." + local + ".insteadOf", url);
  node(join(bin, "manage.mjs"), "fixture", "sample", "--npm");
  if (process.env.npm_execpath) {
    const project = join(root, "sample");
    run(project, process.execPath, [
      process.env.npm_execpath,
      "ci",
      "--offline",
      "--ignore-scripts",
      "--no-audit",
    ]);
    run(project, process.execPath, [process.env.npm_execpath, "run", "build"]);
    run(project, process.execPath, [
      process.env.npm_execpath,
      "run",
      "privacy:pack",
    ]);
    fs.writeFileSync(
      join(project, "dist", "leak.js"),
      "fixture" + "@" + "mail.invalid",
    );
    run(
      project,
      process.execPath,
      [process.env.npm_execpath, "run", "privacy:pack"],
      true,
    );
  }
  assert.equal(
    git("--git-dir", remote, "log", "-1", "--format=%an/%cn"),
    "soratochi-bot/soratochi-bot",
  );
  assert.match(
    git("--git-dir", remote, "show", "HEAD:package.json"),
    /privacy:pack/,
  );
  for (const [i, url] of urls.entries()) {
    const name = "clone" + i;
    git("clone", url, name);
    assert.equal(git("-C", name, "config", "user.name"), "soratochi-bot");
    const file = join(root, name, "fixture.txt");
    for (const text of [
      "FixtureSurname",
      "fixture" + "@" + "mail.invalid",
      ["Z:", "Users", "fixture", "file"].join("\\"),
    ]) {
      fs.writeFileSync(file, text);
      git("-C", name, "add", "fixture.txt");
      run(root, "git", ["-C", name, "commit", "-m", "bad"], true);
    }
    fs.writeFileSync(file, "safe");
    git("-C", name, "add", "fixture.txt");
    run(root, "git", ["-C", name, "commit", "-m", "FixtureSurname"], true);
    git("-C", name, "commit", "-m", "safe");
    run(
      root,
      "git",
      ["-C", name, "push", "origin", "HEAD:refs/heads/FixtureSurname"],
      true,
    );
    git("-C", name, "push", "origin", "HEAD:refs/heads/safe" + i);
  }
  const original = git("-C", "clone0", "rev-parse", "HEAD^{tree}");
  git("-C", "clone0", "rm", "AGENTS.md", ".github/privacy/test.mjs");
  git("-C", "clone0", "commit", "-m", "Simulate missing checks");
  git("-C", "clone0", "push", "origin", "main");
  node(join(bin, "manage.mjs"), "fixture-sync");
  const repair = git(
    "--git-dir",
    remote,
    "for-each-ref",
    "--format=%(refname)",
    "refs/heads/privacy/sync-*",
  );
  assert.match(repair, /sync-/);
  assert.equal(
    git("--git-dir", remote, "rev-parse", repair + "^{tree}"),
    original,
  );
  git("clone", "https://github.com/personal/fork", "fork");
  git("-C", "fork", "remote", "add", "upstream", urls[0]);
  git("-C", "fork", "checkout", "-b", "personal");
  git("-C", "fork", "commit", "--allow-empty", "-m", "FixtureSurname");
  assert.equal(
    git("-C", "fork", "log", "-1", "--format=%an/%cn"),
    "Personal/Personal",
  );
  console.log(
    "Offline creation, four clones, push checks and personal fork passed",
  );
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
