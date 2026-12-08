import { readFileSync, writeFileSync } from "node:fs";
const text = readFileSync("rule.txt", "utf8");
if (text.includes("strict")) { console.log("1 passed"); process.exit(0); }
writeFileSync(process.env.FIXTURE_MUTATION_MARKER, "mutation guard running");
setTimeout(() => { console.error("AssertionError: rule weakened"); process.exit(1); }, 30_000);
