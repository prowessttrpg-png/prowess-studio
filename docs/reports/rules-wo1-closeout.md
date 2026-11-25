# RULES-WO1 — closeout and handoff (24 Nov 2026)

The earlier RULES-WO1 reports and the acceptance matrix are kept as historical evidence. Several of them describe
pre-merge blockers (no repository access, hosted CI pending, installer not delivered). This record states what
happened after them; it does not rewrite them.

| Record | Value |
| --- | --- |
| PR | #79, merged |
| Merge commit | `46ec828b582ff08c408be47c287b9ac978635224`, tree `4221902995ca67b631f1f873bae7ce3bfbb41bcd`; parents `23f3c03` (previous `main`) and `e22efb7` (the PR head, same tree) |
| Merged-main CI | Run #288 (id 45341311312), push event on `46ec828`, attempt 1: **all 19 jobs succeeded** — Static; the three unit jobs; Database; both DB-integration shards; Build + Playwright; the six gate jobs; `windows-package`; `windows-installed` (installed smoke incl. backup / restore); **`windows-upgrade`** (installed upgrade from `23f3c03`, its first completed run); Tier 1; **Tier 2** |
| Pre-merge run | #286 on PR #79 failed on two defects (an M6-WO6 control anchor; the upgrade script's process-id probe), fixed in `33f21a5` and recorded in `rules-wo1-installed-upgrade-report.md` §5 |
| Installer | Artifact `prowess-windows-x64-46ec828b582ff08c408be47c287b9ac978635224` of run #288 (id 14896076021, artifact digest `sha256:7e3222ba…ffe4`), app version 0.1.3 |
| Owner acceptance | The owner confirmed the installed application works and authorized proceeding to RULES-WO2. Individual walkthrough results (T1–T32) were not supplied and are not recorded. |
| Still deferred | The DIST-WO1 standard-user Windows 11 lifecycle check; the seven gameplay rulings and the other open questions in `docs/content/rules-wo2/decision-register.md`; publication of the Cone Attack Conversion correction (needs the owner's approval) |
