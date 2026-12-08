// DEV-WO1 fixture: one real negative control through the shared harness. The guard is fast on the pristine file and
// slow (30 s) on the mutated one, so the test can interrupt the run while the mutation is on disk.
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { keyedGuard, runControls } from "./lib/control-harness.mjs";

const root = path.dirname(fileURLToPath(import.meta.url));
const guard = keyedGuard("fixture-guard", () => spawnSync(process.execPath, ["guard.mjs"], { cwd: root, encoding: "utf8", env: process.env }));
runControls({ root, title: "Fixture", controls: [{ name: "01 the rule is weakened", file: "rule.txt", mutate: (t) => t.replace("strict", "lenient"), guard, expect: /AssertionError/ }] });
