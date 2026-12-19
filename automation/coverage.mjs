// Read-only. Never import target code or send the workflow token to another host.
import { readFileSync } from "node:fs";
const baseline = JSON.parse(readFileSync("automation/baseline.json", "utf8"));
const expected = JSON.parse(readFileSync("automation/rules.json", "utf8"));
async function api(path) {
  const res = await fetch("https://api.github.com/" + path, {
    redirect: "error",
    headers: { Authorization: "Bearer " + process.env.GH_TOKEN },
  });
  if (!res.ok) throw Error("API status " + res.status);
  return res.json();
}
let count = 0;
for (let page = 1; ; page++) {
  const pageData = await api(
    "orgs/soratochi/repos?type=public&per_page=100&page=" + page,
  );
  for (const repo of pageData) {
    if (repo.visibility !== "public" || repo.archived || repo.disabled)
      continue;
    count++;
    try {
      const path = "repos/soratochi/" + encodeURIComponent(repo.name);
      const rules = await api(
        path + "/rules/branches/" + encodeURIComponent(repo.default_branch),
      );
      const tree = await api(
        path +
          "/git/trees/" +
          encodeURIComponent(repo.default_branch) +
          "?recursive=1",
      );
      if (tree.truncated) throw Error("Incomplete inventory");
      const files = new Map(tree.tree.map((x) => [x.path, x]));
      const missing = [
        ...Object.keys(baseline),
        "AGENTS.md",
        "GEMINI.md",
        "CLAUDE.md",
        ".github/copilot-instructions.md",
      ].filter((p) => !files.has(p));
      for (const rule of expected.rules)
        if (
          !rules.some(
            (r) =>
              r.type === rule.type &&
              r.parameters.pattern === rule.parameters.pattern &&
              !r.parameters.negate,
          )
        )
          missing.push(rule.type);
      if (files.has("package.json")) {
        const manifest = await api(
          path + "/git/blobs/" + files.get("package.json").sha,
        );
        const pkg = JSON.parse(Buffer.from(manifest.content, "base64"));
        if (
          !pkg.private &&
          (!pkg.scripts?.["privacy:pack"] ||
            !pkg.scripts?.prepublishOnly?.includes("guard.mjs publish") ||
            !pkg.scripts?.postpublish?.includes("guard.mjs public") ||
            !["publish", "release"].some((k) =>
              files.has(".github/workflows/" + k + ".yml"),
            ))
        )
          missing.push("npm checks");
      }
      if (missing.length) {
        console.error("Missing", repo.id, missing.join(", "));
        process.exitCode = 1;
      }
    } catch {
      console.error("Cannot verify repository ID", repo.id);
      process.exitCode = 1;
    }
  }
  if (pageData.length < 100) break;
}
if (!count) throw Error("Empty inventory");
console.log("Public repositories inspected:", count);
