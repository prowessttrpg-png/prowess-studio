// DEV-WO1 runner fault fixture (automation correctness only; not Prowess rules). Copied into a temporary repository.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
const [mode, arg] = process.argv.slice(2);
if (mode === "ok") { console.log("fixture ok"); process.exit(0); }
if (mode === "fail") { console.error("fixture deliberate failure"); process.exit(3); }
if (mode === "flaky") { if (existsSync(process.env.FIXTURE_MARKER)) { console.log("marker present: pass"); process.exit(0); } console.error("marker absent: fail"); process.exit(4); }
if (mode === "evidence") {
  // Writes its evidence with exclusive create (as the real proofs do), then fails until the marker exists.
  const dir = process.env.FIXTURE_EVIDENCE_DIR;
  mkdirSync(dir, { recursive: true });
  const present = existsSync(process.env.FIXTURE_MARKER);
  writeFileSync(path.join(dir, "out.txt"), present ? "second attempt\n" : "first attempt (partial)\n", { flag: "wx" });
  process.exit(present ? 0 : 5);
}
if (mode === "mutate") { writeFileSync(arg, "mutated by the fixture\n"); console.log(`mutated ${arg}`); process.exit(0); }
if (mode === "cat") { console.log(readFileSync(arg, "utf8")); process.exit(0); }
if (mode === "sleep") {
  // A child with a grandchild, so termination must reach the whole tree.
  const seconds = Number(process.env.FIXTURE_SLEEP ?? 60);
  const grandchild = spawn(process.execPath, ["-e", `setTimeout(() => {}, ${seconds * 1000})`], { stdio: "ignore" });
  writeFileSync(process.env.FIXTURE_PIDFILE, JSON.stringify({ child: process.pid, grandchild: grandchild.pid }));
  console.log(`sleeping ${seconds}s`);
  setTimeout(() => process.exit(0), seconds * 1000);
  grandchild.on("exit", () => {});
}
