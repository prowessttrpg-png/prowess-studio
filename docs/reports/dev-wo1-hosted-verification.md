# DEV-WO1 hosted verification — in progress

DEV-WO1 is not complete. Nothing is merged, no live workspace has been installed or changed, and RULES-WO2 remains paused at checkpoint 23 (`79ef75e`). Draft PR #80 targets `rules-wo2-content-population`, not `main`.

## Preserved evidence

The full-local acceptance run `c93ce5` (115 runnable checks passed, none failed, two schema-engine checks unavailable and three Windows checks pending) belongs to `4bbf8f1042bdab0c5274e2734485cdc313906dfe`. It is not reattributed to later candidates. The original delivered candidate is `8ea0d8f29ba6ea2496e1c33c1c9305bda19182fd`.

## Observed Windows failures and fixes

| Run | Commit | Observation |
| --- | --- | --- |
| [48403779236](https://github.com/prowessttrpg-png/prowess-studio/actions/runs/48403779236) | `8ea0d8f` | pnpm installation succeeded, but the doctor could not execute the Windows `.cmd` version probe. Self-tests were unavailable; the platform driver then dereferenced a missing attempt and crashed. |
| [48405143544](https://github.com/prowessttrpg-png/prowess-studio/actions/runs/48405143544) | `a5a4c72` | The fixed version probe passed. Self-tests started, but three test files crashed. The artifact lacked their full TAP output. |
| [48406179241](https://github.com/prowessttrpg-png/prowess-studio/actions/runs/48406179241) | `23dafa0` | Full TAP is now retained. `controls.test.mjs`, `package.test.mjs` and `runner.test.mjs` each exited with Windows code 3221226505 before their individual assertions were reported. This is a failure, not a skipped test. |

`a5a4c72` routes only the fixed pnpm version probe through `cmd.exe`; ordinary commands retain direct argument vectors. The driver now records unavailable self-tests as BLOCKED and failed self-tests as FAILED, keeping summary and checksums instead of crashing. `23dafa0` preserves the actual self-test TAP log in the uploaded journals. `071f1ae` adds opt-in fixture diagnostic markers; it changes no test expectations.

Local checks of these changes used Linux Node 24.22.3, not the pinned Windows acceptance toolchain: three version-probe tests and 17 runner/control tests passed for the first fix. A missing-attempt rehearsal emitted BLOCKED with exit 3 and retained its reports. Three fixture tests passed after diagnostic markers were added. These results do not establish Windows support.

## Hosted product CI

[CI #292](https://github.com/prowessttrpg-png/prowess-studio/actions/runs/48407207737) was manually dispatched on exactly `23dafa0f2994b703352392cf3a15b817de006c9d`. PR runs use GitHub's merge checkout and must be recorded separately. Later source changes need their own affected checks and final hosted verification.

Pending: successful native-Windows devtools verification; final schema drift and guarded reset; Tier 2; Windows package, installed verification and installed upgrade. The earlier full-local evidence is preserved separately.

## Native portability repair after the copy fix

Run [48407559818](https://github.com/prowessttrpg-png/prowess-studio/actions/runs/48407559818) on `071f1ae` stopped immediately after each recursive fixture-copy marker. `a9e5c89` added a keep-all filter to select Node's JavaScript traversal, preserving all fixture files and Unicode paths. Run [48408196959](https://github.com/prowessttrpg-png/prowess-studio/actions/runs/48408196959) then executed all 40 tests: 33 passed and seven failed.

Observed failures: Windows SIGTERM killed the runner without a graceful result; a crashed runner's check did not survive for orphan verification; hard-killing a lock holder left its lock; native tar could not decode a Unicode `-C` path; fixture checkout converted LF to CRLF.

The next repair keeps the original checks and distinguishes platform mechanisms:

- Handled interruption uses the same cleanup handler, with an inherited supervisor IPC request on Windows. POSIX tests still use SIGTERM. A new test rejects malformed IPC and verifies a real child/grandchild tree is stopped, the result is INTERRUPTED and the exit is 130. Windows does not claim POSIX signal support.
- Check children are detached on Windows as well as POSIX, so a runner crash leaves detectable children instead of silently killing them. Windows termination uses `taskkill /T /F`. Hard-crash refusal and explicit orphan recovery remain required.
- Windows controls are restored by the surviving runner after their tree is stopped; the test requires a recorded restoration and exact bytes. POSIX still requires the shared harness to restore the file itself.
- Fixture `.gitattributes` explicitly requires LF. This makes the test's expected bytes deterministic without changing real repositories' Git configuration.
- Packaging gives tar an inherited output file descriptor and a working directory, avoiding Unicode path arguments. A round-trip test extracts via stdin and compares `run.json` bytes exactly.

Reference: [Node's documented Windows signal behavior](https://nodejs.org/api/process.html#signal-events); [upstream native copyDir Unicode failure](https://github.com/nodejs/node/issues/59636). These sources explain the mechanism; the linked hosted failures are the project-specific evidence.
