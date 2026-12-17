> **POST-HOC RECORD** — This proposal records the approved prompt-standard pass over `/sai-commit`, decisions C.1–C.21 (C.6 superseded by C.10) and editorial notes E.1–E.5, applied on top of the agent ↔ subagent protocol passes (P.1–P.34) and the `/sai-backfill`, `/sai-merge`, and `/sai-archive` passes. Specs were edited in place; ADRs 0317–0318 record the qualifying decisions.

## Why

The `/sai-commit` coordinator loaded about 72k characters on every run (87k with the fetch skill and skill bodies), a declined run included: `commit-rules.md` for two attribution sentences, `obstacle-escalation.md` before any obstacle, and `command-execution.md` for a four-call input-file delivery of a message it parsed from free text in the worker's `summary`. The worker loaded about 32k: `tool-resolution.md` and `tool-call-notes.md` to locate one tool, and an `instructions.md` that restated `commit-rules.md` across Steps 2–5, listed `collect`'s JSON fields, and kept a reuse note no caller needs. The chat-language lines reached the worker's flag parse, the session grant promised later commits that a new invocation never honors, and the user page repeated that promise.

## What Changes

**Tools (C.10, C.15, C.17)**

- `commit.js apply --report <path>` validates an accepted `completed` commit report and reads `commit_message`, `amend`, and `acknowledged_sensitive_files`; an explicit `--acknowledge-secrets` replaces the list; a report that cannot be read, does not validate, or carries no message is refused with exit 2 and `report-unreadable`, `report-invalid`, or `message-missing`. Success now also returns `sha` and `subject`.
- `apply --input-file` is retired: no caller remained after C.10. Stdin stays for test fixtures; `collect` keeps its ignored compatibility flag.
- `apply --help` lists every output and exit and an example report; `collect --help` lists its JSON fields. Help-drift tests validate the example report, run both `apply` examples, and compare the `collect` field list with a real run.
- `worker-report-validator.js`: the `commit` role gains the three optional `completed`-only fields, `amend` required beside `commit_message`, with the example payload in `--help`.

**Review fixes**

- The coordinator runs `apply` and its sensitive-file rerun before it disposes the worker and closes the report directory, since dispose retires the directory that holds the report `apply` reads.
- A report with `commit_message` and no `amend` is invalid, so a dropped amend flag is refused instead of committed as a new commit.
- `docs/commands/sai-commit.md` keeps its original line endings.

**Coordinator card (C.2, C.5, C.7, C.9–C.15, C.20, C.21, E.1, E.4)**

- Opens with § Goal; the driver paragraph and the OpenSpec note go, and § Goal loses its pointer to `instructions.md`.
- `commit-rules.md` and `command-execution.md` are no longer loaded; `obstacle-escalation.md` loads at the first obstacle, permission denial, or force majeure.
- ¶ Execution runs `apply --report <accepted report path>` and states the attribution rule itself (the request, what is not a request, and the narrow skip). `Allow on this session` authorizes this commit like `yes`; the dead `session_commit_authorized` branch goes.
- The protocol restatements (report directory, accepted shapes, ¶ Guard), the summary description of ¶ Needs input, and the restated obstacle rules go; § Obstacles keeps its names, planned stops, and hand-over; § Close shows the SHA and subject before `Commit done.`.

**Worker (C.1, C.3, C.4, C.8, C.16, C.18, C.19, E.3, E.4)**

- `instructions.md` is retired into `worker.md`, which fetches `commit-rules.md` and no longer `tool-resolution.md` (the fetch tool resolves `commit.js` in path mode).
- § Messages strips the two chat-language lines before the flag parse, writes `summary` prose and questions in that language, and keeps the commit message English and fixed literals as written. A replacement reads the hand-over in its creation message.
- Three steps: collect (fields in `collect --help`), compose under `commit-rules.md` with `detected_style` as the rubric's measures, and present and authorize, whose `completed` report carries the three new fields. The ownership paragraph, the reuse note, the report YAML, and the `question-context.md` pointer go.

**Shared policies**

- `command-execution.md` loses its `commit.js apply` paragraph and `/sai-commit` line, and "commit" from its consumer list; the `git commit -F -` procedure and the shell rules are unchanged.
- `commit-rules.md` § Attribution loses its two `sai-commit` sentences; the general rule stays.

**Manifest, specs, docs, and records (E.2, E.5)**

- `sai/install-manifest.json` retires `commands/commit/instructions.md` with `managedHashes` from its history, for both harnesses. The capability profile is unchanged: `commit-command` already runs `commit.js` through the mutation-coordinator shell grant.
- Specs reconciled where a decision made them false: `routed-commit-command`, `commit-apply`, `commit-collect`, `commit`, `commit-command-prose`, `commit-tool-paths`, `commit-rules`, `commit-secret-acknowledgement`, `commit-report-alignment`, `commit-auth-prompt-split`, `portable-command-invocation`, `tool-input-file-delivery`, and `dedup-nonnumbered-wrappers`. `commit-auth-gate` describes the build commit gates and is unchanged.
- `docs/commands/sai-commit.md` drops the later-commits promise (C.11); the README row is unchanged. Flow pages redrawn (header, § 1 Start order, § 2 run, § 3 text, links, worker card row and flow) and regenerated.
- ADR 0317 (the commit tool reads the authorized message from the worker report) and ADR 0318 (the commit card carries its own attribution rule). C.11 applies ADR 0040 and records nothing new; the rest are single-source moves.

**Measured loads (generated Load trees, fetch skill and skill bodies excluded)**

- Coordinator: 72.2k → 47.7k always loaded (88.6k → 70.5k with every on-demand file), on a declined run and a committed run alike; `obstacle-escalation.md` (6.4k) only at an obstacle.
- Worker: 32.3k → 19.3k always loaded; one fetch node fewer (`instructions.md`), and `tool-resolution.md` with `tool-call-notes.md` gone.
- Tool calls, not model turns: a committed run drops the `open`, `Write`, and `close` of the message directory, so the delivery goes from four calls to one.

## Shared callers

- The commit worker, `archive/steps/commit-message.md`, `archive/archive-commit-gate.instructions.md`, `explore/direct-build-coordinator.md`, `issue-origin-preservation.md`, and `lint.js commit-rules`: `commit-rules.md` keeps every rule they apply.
- The archive coordinator and Direct Build: `command-execution.md` keeps the shell rules and the `git commit -F -` procedure byte for byte.
- `worker-report-validator.js`: every other role validates exactly as before.

## Guardrails

- The coordinator runs the only mutation, `commit.js apply`, after an explicit `yes` or `Allow on this session`; the worker runs read-only git and `collect` only, and never stages, unstages, pushes, or bypasses hooks.
- The authorization question keeps its text and the ordered options `yes (Recommended)` / `no` / `Allow on this session`; the inventory with `Totals` and the message print before the native picker; an off-option reply or silence re-asks, and only `no` declines and runs nothing.
- The grant stays in memory, is never written, and ends with the invocation (ADR 0040). `--allow-attribution` passes only on the user's own explicit request in this invocation, verified by the coordinator.
- The sensitive-file confirmation stays, and one rerun carries exactly the confirmed list; the pushed-amend confirmation stays. The message reaches `git commit` literally, read by the tool from validated JSON.
- The guard window wraps every worker stretch, the commit runs outside every window; obstacle budgets of 3, force majeure, and an escalation option that leaves the repository as it is; the protocol's guardrails; commit messages in English; fixed literals as written; gated publication.
