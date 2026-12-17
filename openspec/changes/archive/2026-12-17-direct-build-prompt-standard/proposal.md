> **POST-HOC RECORD** — This proposal records the approved prompt-standard pass over `/sai-direct-build` and the shared Direct Build card, decisions DB.1–DB.17 and editorial notes E.1–E.6, applied on top of the agent ↔ subagent protocol passes (P.1–P.34), the `/sai-backfill` (B.1–B.23), `/sai-merge` (M.1–M.32), `/sai-archive` (A.1–A.25), and `/sai-commit` passes. Specs were edited in place; ADRs 0319–0321 record the qualifying decisions.

## Why

`/sai-direct-build` loaded about 99k characters on every run (113k with the fetch skill and skill bodies). About a quarter of the shared Direct Build card (`sai/commands/explore/direct-build-coordinator.md`) applied only to the explore route, and the provider card spent a further paragraph cancelling it; the provider card also restated the run card's goal, consent, commits, footer, escalation, and close. Three deterministic sequences ran as prose: the document verification and change-name read at Start, the stage temporary commits, and the final squash with its foreign-index preservation, a policy the main session never loaded. The implementer and the backfill worker read a policy paragraph to learn a tool verb, the implementer ignored the chat-language lines and carried a dead runtime-repair branch and copies of the validator's report shapes, and the backfill execute step kept a correction branch no caller sends.

## What Changes

**Tools (DB.3, DB.10, DB.11)**

- `invocation.js direct-build` verifies the document file and reads its kebab-case change name, returning `{ok: true, document_file, hash, change_name, expert}` or the exact `Cannot start /sai-direct-build: …` refusals; `plan` and `build` outputs are unchanged.
- New `sai/tools/direct-build-commit.js`: `stage-commit` (scoped, deletion-aware staging and `git commit --only` of the owned paths, refusing a dirty-baseline path), `squash-open` (HEAD check against the expected head, owned paths derived from the temporary commits and the archive plan file, foreign entries set aside, soft reset), and `squash-commit` (commits the archive worker's accepted message report and restores the foreign entries; a failed commit keeps the index and names `squash_from`). Contracts in `--help`; inventoried in `test/tool-usage.test.js`; installed by the existing `sai-tools` projection for both harnesses.

**`/sai-direct-build` card (DB.1–DB.7, E.1)**

- One objective; the chat-language fetch joins the header loads; the `issue-format.md` path-mode read goes. Start is two steps: the `invocation.js` call, then the expert answer resolution. § The run is one line plus the one rule no other file carries (a dismissed `ask` reconciliation keeps no correction). § Close keeps the closing literal and its reason, the caller-owned document file, the no-telemetry report line, and no closing line after an escalation that is dismissed or cannot be delivered.

**Direct Build card and explore overlay (DB.5, DB.8, DB.9, DB.10, DB.11, DB.16, E.3, E.4, E.6)**

- The card is route-neutral: its steps record facts in the run state. New `sai/commands/explore/direct-build-explore.md`, fetched only by `steps/pipeline-direct-build.md`, carries the store with its event list and failure fallback, resume, Start 2 verification, the document export and its force majeure, the backlog start, the Step 6d retry, change telemetry, publication, and the slice transition.
- Temporary commits and the final commit run through `direct-build-commit.js`; Step 7 writes the plan with `--output`, and a changed Step 8 fingerprint runs Step 7 again so the squash reads the plan the archive worker staged. The report-directory restatement, the "every commit between windows" sentence, the implementer-created-at-Step-1 sentence, and the push clause of force majeure go. The implementer's creation message names the chat-language lines.
- `direct-build-resume.md` points at the overlay's start record, drops `--like`, and continues an open squash at `squash-commit`; `sai/policies/expert.md` points at the overlay for recording the answer.

**Workers (DB.12–DB.17, E.5)**

- Implementer: verifies with `change-document.js verify-file`, strips the chat-language lines and writes `summary` and `question` in that language, defers its report format to the validator, says "the coordinator" for the continuing session, and loses the runtime-repair branch.
- Backfill worker: the prepare route verifies with `verify-file`; the router and the execute step lose the post-execution correction branch.
- Archive worker: the execute staging sets the foreign entries aside, then runs `archive-plan.js stage`.
- `sai/policies/foreign-index-preservation.md` § Realizations names the Direct Build squash tool.

**Specs, docs, and records**

- Specs reconciled where a decision made them false: `direct-build-command`, `direct-build-commit-coverage`, `direct-build-run-state`, `direct-build-report-transport`, `foreign-index-preservation`, `auto-fast-archive-execution`, `auto-fast-backfill-execution`, `routed-backfill-command`, `portable-command-invocation`, and `explore-pipeline-supervision`.
- `docs/commands/sai-direct-build.md` § In detail names the change-name stop at Start. Flow pages redrawn (`commands/sai-direct-build.md`, `coordinators/explore-direct-build.md`, the three worker pages, `commands/sai-explore.md` § 7), the overlay registered in `test/helpers/flow-diagrams.js`, and every page regenerated.
- ADR 0319 (route-neutral card and explore overlay), ADR 0320 (commits through `direct-build-commit.js`), ADR 0321 (`invocation.js direct-build` verifies the reference). The other decisions are single-source moves and dead-branch removals.

**Measured loads (generated Load trees, fetch skill and skill bodies excluded)**

- `/sai-direct-build` main session: 98.9k → 90.3k always loaded (196.1k → 158.4k with every on-demand file). Provider card 7.7k → 2.5k; run card 23.3k → 19.8k.
- Explore route main session: the run card plus the overlay, 23.3k → 24.8k (one more file, the same rules, and the objective of the overlay).
- Implementer: 24.7k → 23.6k always loaded, plus the `issue-format.md` paragraph it no longer reads. Backfill worker: 15.3k → 15.2k before its route; the execute step 4.4k → 3.3k. Archive worker execute route: step 8.5k → 7.7k.
- Tool calls, not model turns: Start goes from three calls and a read to one call; a temporary commit from a staging command and a commit to one call; the squash from about eight git commands to two tool calls around the message stretch.

## Shared callers

- The explore Direct Build route: `pipeline-direct-build.md` now loads the overlay beside the card; every store event keeps its fact and timing; resume reaches the same sections; `sai-state --help direct-build-run@1` is unchanged.
- `sai/tools/invocation.js`: only the `direct-build` subcommand changes. `sai/tools/archive-plan.js`: unchanged (the archive worker calls its `stage`).
- `sai-backfill-worker` changes only its `--direct-build-prepare` line and `--direct-build-execute` route; `sai-archive-worker` only its `--direct-build-execute` step; `sai-expert-worker` is unchanged.
- Shared policies are unchanged except `foreign-index-preservation.md` § Realizations and the explore pointer of `expert.md`.

## Guardrails

- Invoking `/sai-direct-build` consents to the route's delegated writes and pre-authorizes only the stage temporary commits and the one final squash commit: no push, no PR, no other commit (single source: the run card's Goal).
- The document reference is verified by hash before anything runs, with the exact `Cannot start /sai-direct-build: …` stops; the caller owns the document file.
- The expert answer is resolved once, before any write or dispatch (argument, then `expert.build`, then the Start question; ADR 0253); Step 6c reads only it; an undeliverable Start question ends without the closing literal.
- The implementer path union is first-seen, deletions included, never rebuilt from the git index. Temporary commits stage exactly the owned paths, never `-A`, `.`, or `-f`, never a dirty-baseline path; only the final commit squashes them, nothing amends them; a moved HEAD stops the squash (ADR 0258).
- The expert owns the review with bounded rounds (ADR 0259); the final verification runs on the complete state before archive; a stop runs no archive and no final commit.
- The archive plan from `archive-plan.js`, the coverage check, the closed order executed once and never replayed, the No-effect check before a new order, a consumed order never renewed; the no-commit guard windows and every coordinator commit outside them; foreign-index preservation around the squash and the archive staging.
- The closing footer check before the closing literal; `Direct build done.` only after a clean archive, a confirmed final commit, and a `present` or amended footer; no closing line after a stop, a cancellation, or an unanswered escalation.
- Obstacle budgets of 3 per step, force majeure, the native picker (ADR 0272); the protocol's guardrails; commit messages in English with no AI attribution; gated publication. The explore route keeps its store, resume, telemetry, publication, and slice transition.
