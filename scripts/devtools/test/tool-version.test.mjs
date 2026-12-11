import assert from "node:assert/strict";
import { test } from "node:test";
import { toolVersion } from "../lib/util.mjs";

test("Windows pnpm detection invokes the fixed cmd shim probe and preserves its version", () => {
  for (const command of ["pnpm", "pnpm.cmd"]) {
    const version = toolVersion(command, ["--version"], { platform: "win32", execute: (cmd, args) => {
      assert.equal(cmd, "cmd.exe");
      assert.deepEqual(args, ["/d", "/s", "/c", "pnpm.cmd --version"]);
      return { status: 0, stdout: "9.15.9\r\n", stderr: "" };
    } });
    assert.equal(version, "9.15.9");
  }
});

test("missing pnpm remains unavailable; other commands and arguments bypass cmd", () => {
  assert.equal(toolVersion("pnpm", ["--version"], { platform: "win32", execute: () => ({ status: 1, stdout: "", stderr: "not found" }) }), null);
  for (const [command, args, platform] of [
    ["pnpm", ["--version"], "linux"],
    ["git", ["--version"], "win32"],
    ["pnpm", ["--version", "& unwanted"], "win32"],
  ]) {
    toolVersion(command, args, { platform, execute: (cmd, received) => {
      assert.equal(cmd, command);
      assert.deepEqual(received, args);
      return { status: 0, stdout: "version", stderr: "" };
    } });
  }
});

test("installed pnpm is detected through the actual platform probe", () => {
  // Doctor separately checks the repository's pin. This probe must report the
  // installed version even when the local toolchain differs from that pin.
  assert.match(toolVersion("pnpm"), /^\d+\.\d+\.\d+$/);
});
