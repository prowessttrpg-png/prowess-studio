/**
 * DEV-WO1 — `devtools package`: one handoff operation.
 *
 *   pnpm devtools package --run <run id> --out <delivery dir> [--base <rev>] [--branch <name>] [--name <prefix>]
 *                         [--pack <file> --pack-origin "<how it was built>"]
 *
 * Writes <out>/<name>/ (never over an earlier delivery: every file is checked by name and content hash first):
 *   verification-report.md  the run's report + delivery identity + what the run does / does not cover
 *   run-manifest.json       the run record (machine-readable evidence: commits, recipes, environment, attempts, hashes)
 *   capability-summary.md   `devtools status` for every work order (unresolved items, blockers, runtime gaps)
 *   changes.md              commits and files since the preserved base; changes after the verified commit
 *   evidence.tar.gz         every log, the collected suite reports and the run's artifacts
 *   <name>.bundle           incremental Git bundle base..branch, the delivery head as an explicit ref
 *   recovery.md             prerequisites, recovery commands and the automated recovery check's result
 *   [the candidate pack]    only when given, unchanged, with its own checksum and stated origin
 *   SHA256SUMS, manifest.json
 * Recovery is verified in a fresh repository holding only the bundle's prerequisite history: `git bundle verify`, fetch
 * the ref, compare commit and tree, `git fsck --full`; and an empty repository must REFUSE the incremental bundle.
 * Works without GitHub.
 */
import { spawnSync } from "node:child_process";
import { closeSync, openSync, copyFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadRegistry, renderStatus, validateRegistry } from "./registry.mjs";
import { renderRunReport } from "./report.mjs";
import { loadRun } from "./runner.mjs";
import { git, run, sha256, sha256File, writeNewFile } from "./util.mjs";

const DOC_ONLY = /^(docs\/|.*\.md$)/;

export async function packageRun({ root, runId, out, pack = null, packOrigin = null, base = null, name = null, branch = null }) {
  const record = loadRun(root, runId);
  if (record.state === "RUNNING") throw new Error(`run ${runId} is still RUNNING; package a finished run`);
  branch ??= git(root, ["symbolic-ref", "--quiet", "--short", "HEAD"]);
  const head = git(root, ["rev-parse", `refs/heads/${branch}`]);
  const headTree = git(root, ["rev-parse", `${head}^{tree}`]);
  base ??= (() => { try { return loadRegistry(root).workOrders.find((w) => w.id === "RULES-WO2")?.base ?? null; } catch { return null; } })();
  if (!base) throw new Error("--base <preserved baseline commit> is required");
  base = git(root, ["rev-parse", `${base}^{commit}`]);
  if (run("git", ["merge-base", "--is-ancestor", base, head], { cwd: root }).status !== 0) throw new Error(`base ${base} is not an ancestor of ${head}`);
  if (run("git", ["merge-base", "--is-ancestor", record.source.commit, head], { cwd: root }).status !== 0) throw new Error(`the verified commit ${record.source.commit} is not an ancestor of the delivery head ${head}`);
  name ??= `${(record.workOrder ?? "delivery").toLowerCase()}-${head.slice(0, 7)}`;
  const dir = path.join(out, name);
  if (existsSync(path.join(dir, "manifest.json"))) {
    const prev = JSON.parse(readFileSync(path.join(dir, "manifest.json"), "utf8"));
    if (prev.delivery?.head !== head || prev.run?.runId !== runId) throw new Error(`refusing to reuse ${dir}: it holds a different delivery (head ${prev.delivery?.head}, run ${prev.run?.runId})`);
  }
  const files = {};
  const put = (fname, data) => { const w = writeNewFile(path.join(dir, fname), data); files[fname] = { sha256: w.sha256, bytes: statSync(w.file).size }; return w; };

  // Identity and coverage.
  const sinceBase = git(root, ["log", "--format=%H %s", `${base}..${head}`]).split("\n").filter(Boolean);
  const afterRun = git(root, ["diff", "--name-only", `${record.source.commit}..${head}`]).split("\n").filter(Boolean);
  const uncovered = afterRun.filter((f) => !DOC_ONLY.test(f));
  const coverage = afterRun.length === 0 ? "The delivery head IS the verified commit." : uncovered.length === 0
    ? `The delivery head adds documentation-only changes after the verified commit (${afterRun.length} file(s): ${afterRun.join(", ")}). Those files were not executed by the run; nothing executable changed.`
    : `**The delivery head changes executable files after the verified commit; this run does NOT cover them:** ${uncovered.join(", ")}`;
  const statusReg = existsSync(path.join(root, "docs/work-registry/work-orders.json")) ? loadRegistry(root) : null;
  const pending = Object.values(record.checks).filter((c) => /^PENDING_/.test(c.status));
  const header = [
    `# Verification report — ${record.workOrder ?? "delivery"}`, "",
    `Delivery head: \`${head}\` (tree \`${headTree}\`, branch \`${branch}\`)`,
    `Verified commit: \`${record.source.commit}\` (tree \`${record.source.tree}\`) — run \`${record.runId}\`, profile ${record.profile}, result **${record.result}**`,
    `Preserved base: \`${base}\` — ${sinceBase.length} commit(s) since.`,
    coverage,
    pending.length ? `Pending outside this machine (never inferred from a local run): ${pending.map((c) => `${c.id} (${c.status === "PENDING_WINDOWS" ? "Windows" : "hosted CI"})`).join(", ")}.` : "",
    "", "---", "",
  ].filter((l) => l !== null).join("\n");
  put("verification-report.md", `${header}\n${renderRunReport(record)}`);
  put("run-manifest.json", `${JSON.stringify(record, null, 2)}\n`);
  put("capability-summary.md", statusReg ? await renderStatus(root, statusReg, validateRegistry(root, statusReg)) : "# Capability summary\n\nThis repository has no work registry (docs/work-registry/work-orders.json).\n");
  const stat = git(root, ["diff", "--stat", `${base}..${head}`]);
  put("changes.md", [`# Changes`, "", `## Commits since the preserved base \`${base}\``, "", ...sinceBase.map((l) => `- \`${l.slice(0, 12)}\` ${l.slice(41)}`), "", "## Files", "", "```", stat, "```", "", `## After the verified commit \`${record.source.commit.slice(0, 12)}\``, "", afterRun.length ? afterRun.map((f) => `- ${f}${DOC_ONLY.test(f) ? "" : " **(executable; not covered)**"}`).join("\n") : "None.", ""].join("\n"));

  // Evidence archive (logs, collected reports, artifacts, run record).
  const tmp = mkdtempSync(path.join(os.tmpdir(), "prowess-evidence-"));
  try {
    const archive = path.join(tmp, "evidence.tar.gz");
    const entries = ["run.json", "report.md", "logs", "reports", "artifacts"].filter((e) => existsSync(path.join(record.dir, e)));
    // Windows tar loses Unicode in path arguments. Node opens the destination
    // using its wide-path API; tar receives only fixed ASCII entries and writes
    // to stdout. Its working directory is also passed by Node, not via tar -C.
    const fd = openSync(archive, "wx");
    try {
      const t = spawnSync("tar", ["-czf", "-", ...entries], { cwd: record.dir, stdio: ["ignore", fd, "pipe"], encoding: "utf8", timeout: 120_000, windowsHide: true });
      if (t.status !== 0) throw new Error(`tar failed: ${t.stderr || t.error?.message}`);
    } finally { closeSync(fd); }
    put("evidence.tar.gz", readFileSync(archive));
  } finally { rmSync(tmp, { recursive: true, force: true }); }

  // Candidate pack (optional, unchanged).
  let packInfo = null;
  if (pack) {
    const sum = sha256File(pack);
    put(path.basename(pack), readFileSync(pack));
    if (files[path.basename(pack)].sha256 !== sum) throw new Error("the copied pack differs from its source");
    packInfo = { file: path.basename(pack), sha256: sum, bytes: statSync(pack).size, origin: packOrigin ?? "not stated" };
  }

  // Git bundle with the delivery head as an explicit ref, then an automated recovery check.
  const bundleName = `${name}.bundle`;
  const bundleTmp = mkdtempSync(path.join(os.tmpdir(), "prowess-bundle-"));
  let recovery;
  try {
    const b = path.join(bundleTmp, bundleName);
    git(root, ["bundle", "create", b, `refs/heads/${branch}`, `^${base}`]);
    put(bundleName, readFileSync(b));
    recovery = verifyRecovery(root, path.join(dir, bundleName), { base, branch, head, headTree });
  } finally { rmSync(bundleTmp, { recursive: true, force: true }); }
  const bundleSha = files[bundleName].sha256;
  put("recovery.md", [
    `# Recovery — ${name}`, "",
    `**Prerequisite:** this is an INCREMENTAL bundle. The receiving repository must already contain commit \`${base}\` (the preserved base) and its history. An empty repository refuses it (checked below).`, "",
    `- Bundle: \`${bundleName}\`, ${files[bundleName].bytes} bytes, SHA-256 \`${bundleSha}\``,
    `- Contains: \`refs/heads/${branch}\` → \`${head}\` (tree \`${headTree}\`), ${recovery.commits} commit(s) after the base`,
    ...(packInfo ? [`- Candidate pack: \`${packInfo.file}\`, ${packInfo.bytes} bytes, SHA-256 \`${packInfo.sha256}\` — ${packInfo.origin}`] : []),
    "", "Recover:", "", "```sh",
    `sha256sum ${bundleName}            # expect ${bundleSha}`,
    `git bundle verify ${bundleName}   # inside a repository that has ${base.slice(0, 12)}`,
    `git fetch ${bundleName} refs/heads/${branch}:refs/heads/${branch}`,
    `git rev-parse ${branch} ${branch}^{tree}   # expect ${head} ${headTree}`,
    "```", "",
    `Automated check (${recovery.checkedAt}): ${recovery.ok ? "**PASSED**" : "**FAILED**"}`,
    ...recovery.steps.map((s) => `- ${s}`), "",
  ].join("\n"));

  const sums = Object.entries(files).sort().map(([f, v]) => `${v.sha256}  ${f}`).join("\n");
  put("SHA256SUMS", `${sums}\n`);
  const manifest = {
    schema: "prowess-devtools-delivery/1",
    delivery: { name, head, headTree, branch, base, commitsSinceBase: sinceBase.length, changesAfterVerifiedCommit: afterRun, executableChangesNotCovered: uncovered },
    run: { runId, commit: record.source.commit, tree: record.source.tree, profile: record.profile, result: record.result, recipes: record.recipes },
    pack: packInfo,
    recovery,
    files,
  };
  writeNewFile(path.join(dir, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  return { dir, verified: recovery.ok, manifest };
}

/** Recovers the bundle into a fresh repository holding only the base history; never touches `root`'s refs. */
export function verifyRecovery(root, bundle, { base, branch, head, headTree }) {
  const steps = [];
  const work = mkdtempSync(path.join(os.tmpdir(), "prowess-recovery-"));
  let ok = true;
  const fail = (m) => { ok = false; steps.push(`FAILED: ${m}`); };
  try {
    const empty = path.join(work, "empty");
    git(work, ["init", "-q", empty]);
    const refused = run("git", ["bundle", "verify", bundle], { cwd: empty });
    if (refused.status === 0) fail("an empty repository accepted the bundle — it is not incremental"); else steps.push("an empty repository refuses the bundle (prerequisite missing), as expected for an incremental bundle");
    const repo = path.join(work, "baseline only");
    git(work, ["init", "-q", repo]);
    const fetched = run("git", ["fetch", "-q", "--no-tags", root, `${base}:refs/heads/baseline`], { cwd: repo });
    if (fetched.status !== 0) { fail(`could not fetch the base ${base}: ${fetched.stderr.trim()}`); return { ok, steps, commits: 0, checkedAt: new Date().toISOString() }; }
    const onlyBase = git(repo, ["for-each-ref", "--format=%(refname)"]);
    steps.push(`fresh repository with only the base history (${git(repo, ["rev-list", "--count", "baseline"])} commits, refs: ${onlyBase.split("\n").join(", ")})`);
    const v = run("git", ["bundle", "verify", bundle], { cwd: repo });
    if (v.status !== 0) fail(`git bundle verify: ${v.stderr.trim()}`); else steps.push("git bundle verify: okay");
    const f = run("git", ["fetch", "-q", bundle, `refs/heads/${branch}:refs/heads/${branch}`], { cwd: repo });
    if (f.status !== 0) fail(`fetch: ${f.stderr.trim()}`);
    const gotHead = run("git", ["rev-parse", `refs/heads/${branch}`], { cwd: repo }).stdout.trim();
    const gotTree = run("git", ["rev-parse", `refs/heads/${branch}^{tree}`], { cwd: repo }).stdout.trim();
    if (gotHead !== head || gotTree !== headTree) fail(`recovered ${gotHead} / ${gotTree}, expected ${head} / ${headTree}`); else steps.push(`recovered refs/heads/${branch} = ${head}, tree ${headTree}`);
    const fsck = run("git", ["fsck", "--full", "--no-dangling"], { cwd: repo, timeout: 600_000 });
    if (fsck.status !== 0) fail(`git fsck: ${fsck.stderr.trim() || fsck.stdout.trim()}`); else steps.push("git fsck --full: clean");
    const commits = Number(run("git", ["rev-list", "--count", `${base}..refs/heads/${branch}`], { cwd: repo }).stdout.trim());
    return { ok, steps, commits, checkedAt: new Date().toISOString(), bundleSha256: sha256File(bundle) };
  } finally { rmSync(work, { recursive: true, force: true }); }
}

export { copyFileSync, readdirSync, sha256, writeFileSync };
