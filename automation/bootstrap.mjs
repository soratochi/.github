import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { join, dirname, resolve } from "node:path";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url));
const root = join(homedir(), ".soratochi"),
  home = join(root, "standard-b");
const hooks = join(root, "privacy-v1");
const git = (...a) =>
  execFileSync("git", a, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
const get = (k) => git("config", "--default", "", "--get", k);
const email = "367395496+soratochi-bot@users.noreply.github.com";
const identity = {
  "user.name": "soratochi-bot",
  "user.email": email,
  "user.useConfigOnly": "true",
};
const slash = (p) => p.replaceAll("\\", "/");
const command = (p) => "'" + slash(p).replaceAll("'", "'\\''") + "'";
const guard = join(home, "privacy", "guard.mjs");
const check = (...args) =>
  execFileSync(process.execPath, [guard, ...args], { stdio: "inherit" });
function setup() {
  const [major, minor] = git("version").split(" ")[2].split(".").map(Number);
  if (major < 2 || (major === 2 && minor < 56))
    throw Error("Git 2.56+ required");
  const policy = JSON.parse(
    fs.readFileSync(join(hooks, "private-terms.json"), "utf8"),
  );
  if (!Array.isArray(policy) || !policy.some((x) => x.trim()))
    throw Error("Private terms required");
  const config = slash(join(home, "routes.gitconfig"));
  const backup = join(root, "backup-" + Date.now());
  fs.mkdirSync(backup, { recursive: true, mode: 0o700 });
  const global = process.env.GIT_CONFIG_GLOBAL || join(homedir(), ".gitconfig");
  if (fs.existsSync(global)) fs.copyFileSync(global, join(backup, "gitconfig"));
  if (fs.existsSync(home))
    fs.cpSync(home, join(backup, "standard-b"), { recursive: true });
  fs.mkdirSync(home, { recursive: true });
  for (const f of [
    "bootstrap.mjs",
    "manage.mjs",
    "New-SoratochiRepository.ps1",
    "rules.json",
    "publish.yml",
    "schedule.ps1",
    "baseline.json",
  ])
    fs.copyFileSync(join(here, f), join(home, f));
  fs.mkdirSync(join(home, "privacy"), { recursive: true });
  for (const f of ["guard.mjs", "README.md", "install.mjs", "test.mjs"])
    fs.copyFileSync(
      join(here, "../.github/privacy", f),
      join(home, "privacy", f),
    );
  for (const f of ["AGENTS.md", ".github/workflows/privacy.yml"])
    fs.copyFileSync(join(here, "..", f), join(home, f.split("/").pop()));
  const routes = [
    "https://github.com/",
    "https://*@github.com/",
    "git" + "@" + "github.com:",
    "ssh://git" + "@" + "github.com/",
    "ssh://git" + "@" + "github.com:22/",
  ];
  const local = slash(join(home, "events.gitconfig"));
  fs.writeFileSync(
    config,
    routes
      .map(
        (p) =>
          '[includeIf "hasconfig:remote.*.url:' +
          p +
          'soratochi/*"]\n\tpath = ' +
          JSON.stringify(local) +
          "\n",
      )
      .join(""),
  );
  fs.writeFileSync(local, "");
  for (const event of [
    "post-checkout",
    "pre-commit",
    "commit-msg",
    "pre-push",
  ]) {
    const key = "hook.soratochi-" + event;
    git(
      "config",
      "--file",
      local,
      key + ".command",
      [
        command(process.execPath),
        command(join(home, "bootstrap.mjs")),
        event,
      ].join(" "),
    );
    git("config", "--file", local, key + ".event", event);
  }
  let paths = [];
  try {
    paths = git("config", "--global", "--get-all", "include.path").split("\n");
  } catch {}
  if (!paths.includes(config))
    git("config", "--global", "--add", "include.path", config);
  console.log(
    "Installed conditional Git checks. Backup created under .soratochi.",
  );
}
function onGit(event, args) {
  const url = get("remote.origin.url");
  if (
    !/^(?:https:\/\/(?:[^/@]+@)?github\.com\/|git\@github\.com:|ssh:\/\/git\@github\.com(?::22)?\/)soratochi\/[\w.-]+\/?$/.test(
      url,
    )
  )
    return;
  if (event === "post-checkout" || event === "initialize") {
    if (event === "post-checkout" && !/^0+$/.test(args[0])) return;
    if (
      slash(get("core.hooksPath")) ===
        slash(join(homedir(), ".git-hooks-soratochi")) &&
      fs.existsSync(join(hooks, "pre-commit"))
    )
      git("config", "--local", "core.hooksPath", slash(hooks));
    for (const [key, val] of Object.entries(identity)) {
      const old = git("config", "--local", "--default", "", "--get", key);
      if (!old) git("config", "--local", key, val);
    }
    return;
  }
  if (
    resolve(get("core.hooksPath") || ".") === hooks &&
    fs.existsSync(join(hooks, event))
  )
    return;
  if (event === "pre-commit" && get("user.email") !== email) {
    onGit("initialize", []);
    console.error("Check local identity and retry the commit.");
    process.exitCode = 1;
    return;
  }
  check(event, ...args);
}
try {
  const [event, ...args] = process.argv.slice(2);
  if (event === "setup") setup();
  else onGit(event, args);
} catch {
  console.error(
    "Privacy bootstrap failed. Check Git version, configuration and private policy.",
  );
  process.exitCode = 1;
}
