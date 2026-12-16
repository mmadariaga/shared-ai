> **POST-HOC RECORD** — This proposal records the approved prompt-standard pass over `/sai-backfill`, decisions B.1–B.23 and editorial notes E.1–E.6, applied on top of the agent ↔ subagent protocol passes (P.1–P.34). Specs were edited in place; ADRs 0308–0309 record the qualifying decisions.

## Why

The `/sai-backfill` card set still carried migration-era text and copies that every run paid for: a "driver" paragraph and a note about "OTHER changes" from the routed migration, the report schema and the guard boundaries restated from the protocol, a prose sequence of about 2N+4 tool calls before the drafts could be written, a Direct Build section that no Direct Build path loads, the draft literals copied from the validator into the instructions, picker-less fallback blocks for a presenter the worker is not, and a worker card that loaded the whole procedure and both continuations whatever its route. The card also contradicted the instructions and the spec at the intent-capture choice: it re-asked the free text that the instructions capture as the statement of intent. The worker leaked the `Chat language:` lines into its own parse and was told to write an English summary that the coordinator prints to the user.

## What Changes

**Tool (B.10, B.20)**

- `validate-backfill-drafts.js validate` runs the `check-delta-headers.js` comparison on the spec drafts it copies into its private project, against the copied main specs, after the reference, set, and canonical-form checks and before the CLI; it answers `delta-headers-invalid` with the checker's report, or `delta-headers-incomplete` for a comparison that cannot complete (a tooling failure). A no-specs set skips it, and `openspec-cli-unavailable` still wins first.
- New `write --fingerprint <fp> [--only <destination,...>] --input-file <set> --cwd <root>`: the fingerprint check, then every reference and destination checked before the first write, then a byte-for-byte copy through the imported `subagent-reports.js` materialize logic (its destination check is now exported as `checkDestination`). It prints the written destinations, writes nothing on a failure before the first write, and lists written and unwritten destinations on a later failure. `--only` serves the Direct Build correction of named drafts, which the decision log keeps 1:1.
- `validate --help` states both POST-HOC RECORD blockquotes beside the other literals. Tests cover the delta-header failure, the incomplete comparison, the no-specs skip, `write` (preflight, mid-write report, `--only`), and the help examples.
- `backfill-command` grants `node {sai}/tools/validate-backfill-drafts.js *` and drops `safe-operations`.

**Coordinator card (B.1, B.2, B.4–B.9, B.11–B.16)**

- Opens with § Goal: the single-voice and coordinator-writes rule and one completion criterion; the driver paragraph and the "OTHER changes" text go. § Start has three steps; the binding fetch joins the header.
- Receive names where `{name}` comes from; the restated schema and the changed-files union go. ¶ Guard goes: the header pointer to `no-commit-guard.md` § Window pairing carries it.
- ¶ Needs input keys on the report's shape: with `options` through the native picker with the `summary` before it, unmatched free text re-asked except at the intent-capture choice, whose free text is forwarded as the statement; without `options`, plain text once.
- § Validation and execution is `validate` then `write`; the `verify` loop, the allow-list bullet, the schema step, the separate preflight, the issue-origin check, the § Transfer directory section, and the Direct Build section go.
- § Obstacles keeps the two names, the card-specific stops, the CLI option, and the hand-over list; § Close owns the cleanup in one batch.
- Load trims: `safe-operations`, `scenario-preservation.md`, and `issue-origin-preservation.md` no longer load.

**Worker (B.3, B.16–B.18, B.20–B.23)**

- `worker.md` is a router: it strips the chat-language and `--transfer-dir` lines on every message and writes its user-facing fields in the chat language, then loads `instructions.md` (no marker or `--direct-build-prepare`), `steps/delta-header-fix.md` (`--fix-delta-headers`, with the existence rule it needs), or `steps/direct-build-execute.md` (`--direct-build-execute` and its correction, around `write`).
- It loads `budget-ro` instead of `budget`, no longer loads `scenario-preservation.md` or `backfill-draft-validation.md`, keeps one **Write scope**, and runs `validate` as its author check before returning references, removing its validation projects.
- `instructions.md` drops the routed-ownership blockquote, § Communication Mode, the stale "byte-for-byte as before" sentence, the picker-less fallback blocks, the presenter's delivery rules, and the background-wait line; Phase 2 writes the request body into the report directory; Phase 4 hands the explorer the diff as `<helper-dir>/diff.patch`; 6a loads `issue-origin-preservation.md` only when an origin exists and reports a lost origin as a warning in the summary; 6a and 6b keep the choices and point to `validate --help` for the literals; § Completion Boundary carries the REMOVED + ADDED rename rule.
- The archive, commit, and Direct Build worker cards drop "English" from their summary rule (B.3).

**Policies and shared callers (B.10, B.20)**

- `backfill-draft-validation.md` states who runs `validate`, `write`, and `check`, and the two reasons that are not draft failures; `scenario-preservation.md`'s author and receiver boundaries run inside `validate`.
- The Direct Build coordinator's Step 4 no longer loads `scenario-preservation.md` separately: `validate` covers the receiver boundary on both of its routes.

**Specs, docs, and records (E.1–E.6)**

- Specs reconciled where a decision made them false: `routed-backfill-command`, `backfill-draft-transport`, `pre-write-backfill-validation`, `delta-header-preflight`, `delta-header-tool-paths`, `auto-fast-backfill-execution`, `sai-backfill-metadata-flag`, `backfill-unattended-intake`.
- Flow pages redrawn (command, worker, Direct Build labels) and regenerated; the user page says the intent can be typed in the picker's free-text box, that summaries follow the chat language, and that the command validates its own drafts first.
- ADR 0308 (the validator owns every draft check and write) and ADR 0309 (the worker routes by marker). B.7 restores what the spec already required, so it gets no record.

**Measured loads**

- Coordinator Load tree (`fetch.js`): 77.9k → 58.9k always loaded (101.6k → 78.3k with every on-demand file), plus the 2.0k `safe-operations` skill it no longer loads.
- Worker initial load (`test/build-load-cap.test.js`, Claude Code / opencode): 100,737 → 44,614 / 100,955 → 44,733 before its route file. The ordinary route adds `instructions.md` (25.2k, was 30.6k inside the old load) and `issue-origin-preservation.md` (3.7k) only when an origin exists; the archive correction worker adds `steps/delta-header-fix.md` (2.2k); the Direct Build execute continuation adds `steps/direct-build-execute.md` (4.4k).
- Tool calls, not model turns: the ordinary write path goes from one JSON write plus `validate`, `check-delta-headers.js`, `check`, and 2N `verify`/`materialize` calls to one JSON write plus `validate` and `write`; the worker's execute order goes from 2N+2 calls to one `write`; the worker adds one `validate` (and one `temp-root.js remove`) per delivery in place of its `check-delta-headers.js` run.

## Shared callers

- `/sai-archive`: its correction worker (`--fix-delta-headers`) loads only the router and `steps/delta-header-fix.md`; its output, `corrected_specs` in a `completed` report, is unchanged.
- `/sai-explore` Direct Build and `/sai-direct-build`: the same markers drive the prepare and execute continuations; the order format of `validate-backfill-drafts.js order` is unchanged; Step 4 relies on `validate` for the receiver boundary.
- `/sai-commit` and the archive and Direct Build workers: the one-word summary fix only.

## Guardrails

- Drafts travel only as transfer-file references; the coordinator owns every write on the ordinary route; the worker writes only under an authorized execute order and never replays an executed one.
- Reference verification, the destination allow-list, the delta-header preflight, and the receiver-side CLI validation with its fingerprint run before any write, now inside `validate` and `write`, with nothing written on a failure before the first write.
- The no-commit guard window around every worker stretch; no `design.md` or `tasks.md` (DDR 0008); date-only `created` (DDR 0145a); fast-track semantics (ADR 0172a, 0172b, 0270); a lost issue origin is a warning.
- `worker` and `draft` budgets of 3, force majeure for `openspec-cli-unavailable`, an escalation option that leaves the repository as it is; unmatched free text re-asked at every closed choice except the intent-capture choice; the harness-native picker (ADR 0272); the protocol's guardrails; gated publication.
