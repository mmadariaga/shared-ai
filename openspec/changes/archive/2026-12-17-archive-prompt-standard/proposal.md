> **POST-HOC RECORD** — This proposal records the approved prompt-standard pass over `/sai-archive`, decisions A.1–A.25 and editorial notes E.1–E.3, applied on top of the agent ↔ subagent protocol passes (P.1–P.34), the `/sai-backfill` pass (B.1–B.23), and the `/sai-merge` pass (M.1–M.32). Specs were edited in place; ADRs 0314–0316 record the qualifying decisions.

## Why

The `/sai-archive` coordinator loaded about 92k characters on every run (106k with the fetch skill and skill bodies), a run that creates no worker included: `instructions.md` and `retirement-declaration.md` that restated the plan tool, `scenario-preservation.md`, `obstacle-escalation.md`, and `no-commit-guard.md` loaded before any event needed them, and a card that carried a Direct Build route no caller takes. A haiku coordinator ran six fixed sequences as prose: the argument parse, the push decision, the retirement-declaration write, the content-correction write, the gate's staging and empty-index check, and the origin comparison. The archive worker loaded about 57k (74k with the fetch skill) for a message stretch that uses `commit-rules.md` alone, declared a `needs_input` path no route reaches, and could return its commit message in the chat language or with the chat prefix, although the coordinator commits that `summary` verbatim.

## What Changes

**Tool (A.7, A.11, A.12, A.13, A.15, A.23)**

- `archive-plan.js args --arguments '<arguments_value>'` returns the push answer, the fast-track flag with its one notice line, and the cleaned request, or the exact `Cannot start /sai-archive: --push takes yes or no.` refusal.
- `archive-plan.js push [--push yes|no]` settles the destination and the answer (`yes`, `no`, `ask`, `none`) from `--push`, `archive.pushAfterRun`, and the change-branch classification, through the `project-settings.js` and `new-change-branch.js` modules (`new-change-branch.js` now exports `classify`), and returns the `push_argv`.
- `archive-plan.js declare <name>` computes the plan again and writes `retire_capabilities: true` only on `write`, re-parsed, with the `declaration-broke-file` stop and its remedy; `declare --help` holds the definition of a capability-emptying delta and the out-of-scope note.
- `archive-plan.js correct <name> --report <path>` checks the correction worker's `corrected_specs` in an OS-temp copy with `check-delta-headers.js`, refuses a foreign, repeated, or empty destination list, writes on a pass, and computes the plan again into the plan file (`--output`), with its temp copy in the `--harness` temp root.
- `plan --output <file>` writes the plan JSON; `archive-plan.js stage --plan-file` stages exactly the owned paths and returns the ignored-path warnings and the empty-index verdict with its exact notice; `archive-plan.js origin --plan-file` compares the pre-move origin with the archived metadata and warns without blocking.
- `plan --help` lists every refusal reason.

**Coordinator card (A.1–A.6, A.8–A.10, A.14, A.18–A.20, A.24, A.25)**

- Opens with § Goal; the driver paragraph goes. The Direct Build route and every Direct Build mention go (the Direct Build coordinator drives the archive worker from its own Steps 7–8).
- `instructions.md`, `retirement-declaration.md`, and `scenario-preservation.md` are no longer loaded; `no-commit-guard.md` loads when the first worker is about to be created, and `obstacle-escalation.md` at the first obstacle, permission denial, or force majeure.
- Start runs `args`, the change picker, and `plan --output` into a temp directory; the guard window and report directory open only for the first worker; the creation message carries no `fast_track_active`.
- The ordinary route runs `push`, `declare`, the CLI archive, `correct` on the one classified content failure, the gate, and the `push_argv`; the report field list, the guard restatement, the `needs_input` path, and the protocol restatements go. § Obstacles keeps only the card's declarations; § Close points at § Goal and § Dispose and removes the plan file's directory.

**Commit gate (A.12, A.15, A.16, A.17)**

- Stages through `stage`, checks the origin through `origin`, and keeps the skip rule, the selector, the amend's pushed check, the message authoring, `git commit -F -`, and the fast-track rule. The duplicate `command-execution.md` fetch, the § Disclosure pointer, and the stale `/sai-commit` secret-file sentence go.

**Worker (A.8, A.20, A.21, A.22)**

- `worker.md` strips the chat-language lines and routes by marker: `steps/commit-message.md` (with `commit-rules.md`; the `summary` is the English commit message with no prefix) or `steps/direct-build-execute.md` (with `command-execution.md`, `safe-operations`, and `foreign-index-preservation.md`; step 0 runs `declare`, step 1 runs `origin --plan-file` on the plan written at validation). It never returns `needs_input`; the purpose paragraph and the protocol and validator restatements go.

**Manifest, specs, docs, and records (E.1–E.3)**

- `sai/install-manifest.json` retires `commands/archive/instructions.md` and `commands/archive/retirement-declaration.md` with `managedHashes`; the two new step files install through the existing projection for both harnesses.
- Specs reconciled where a decision made them false: `routed-archive-command`, `archive-plan-tool`, `archive-capability-retirement-declaration`, `archive-capability-emptying-delta-refusal`, `archive-content-recovery`, `sai-archive-commit-gate`, `sai-archive-push-offer`, `sai-fast-track-flag`, `auto-fast-archive-execution`, `portable-command-invocation`, `sai-archive-soft-warn-audits`, `wrapper-fetch-paths`, and `docs-sync`.
- Flow pages redrawn (command § Role and § 1–5, worker card row and flow, the Direct Build sequence participants) and regenerated. The user page and the README row are unchanged: every question, option, output, and stop stays the same.
- ADR 0314 (the tool runs the archive sequences), ADR 0315 (the archive worker routes by marker), ADR 0316 (the archive card carries no Direct Build route). The other decisions are single-source moves.

**Measured loads (generated Load trees, fetch skill and skill bodies excluded)**

- Coordinator: 91.6k → 51.5k always loaded (121.4k → 93.2k with every on-demand file). A run with no worker adds the gate (3.2k, was 4.4k) and `tool-results.md`; a run with the message worker adds `no-commit-guard.md` (11.0k) when the worker is about to be created.
- Archive worker: 56.7k → 1.4k before its route; the message stretch loads 12.8k (router, step, `commit-rules.md`), the Direct Build execute order 17.4k plus `safe-operations`.
- Tool calls, not model turns: the parse becomes one call; the push decision goes from three to five calls to one; the declaration from a read, an edit, and a re-parse to one; the correction from a temp write, a check, and the writes to one; the gate's staging and empty-index check from two calls to one, and the origin check from a policy fetch and a read to one. The run adds one call to make the plan file's temp directory and one to remove it.

## Shared callers

- `sai/commands/explore/direct-build-coordinator.md`, `direct-build-resume.md`, and `sai/commands/direct-build/coordinator.md`: unchanged. They use `archive-plan.js plan|order|footer`, whose outputs are unchanged, and send the same `--direct-build-execute` and `--archive-commit-message` markers; the worker's behavior per marker is the same, except that step 0 and the origin check run through `declare` and `origin`, and the message `summary` is English.
- `sai/tools/project-settings.js` and `sai/tools/new-change-branch.js`: reused as modules; their CLIs are unchanged.
- `sai/tools/check-delta-headers.js` and `sai/tools/worker-report-validator.js`: unchanged.
- Shared policies and `sai/commands/backfill/` (the B.17 correction route): unchanged; only the archive files stop loading some policies.

## Guardrails

- The plan is computed by `archive-plan.js`, run by the coordinator, never by a worker (ADR 0228); on the ordinary route the coordinator owns gate presentation and every mutation, and the archive worker only authors the commit message and never pushes.
- `openspec archive <name> --yes --json` stays the only sync and move primitive, its pre-write validation the scenario-preservation guarantee; the plan's `scenario-dropped` refusal is the archive boundary, computed again after every correction; DDR 0126 and DDR 0127 hold.
- The no-commit guard window around every worker stretch, opened only when the first worker is about to be created; fast-track semantics (ADR 0270, 0172a) with the exact `> FAST-TRACK MODE ACTIVE` line, printed once and never written to a file; the exact `--push` refusal; the change picker's stops.
- Foreign-index preservation and an origin check that warns and never blocks; the empty-index guard and its exact line; the push only after an explicit answer, never forced, with the context before the picker and the same text and options on both harnesses (ADR 0272).
- On the Direct Build route the coordinator validates and authorizes the order and the worker executes it once, never replayed; obstacle budgets of 3, force majeure, an escalation option that leaves the repository as it is; the protocol's guardrails; the commit message in English with no AI attribution; gated publication.
