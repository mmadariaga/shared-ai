> **POST-HOC RECORD** — This proposal records the approved prompt-standard pass over `/sai-deep-review` and its review and audit segments, decisions DR.1–DR.23 and editorial notes E.1–E.7, applied on top of the agent ↔ subagent protocol passes (P.1–P.34), the `/sai-build`, `/sai-plan`, `/sai-backfill` (B.1–B.23), `/sai-merge` (M.1–M.32), `/sai-archive` (A.1–A.25), `/sai-commit`, and `/sai-direct-build` (DB.1–DB.17) passes. Specs were edited in place; ADRs 0322–0327 record the qualifying decisions.

## Why

`/sai-deep-review` loaded about 143k characters before its first question, on every run. The card parsed the union of four `options.md` files in prose, resolved its expert answer in prose although `sai-state` already did it for `/sai-build`, and always loaded the build card, the checkpoint card, the decision-record policy, and the expert policy, which only a run with a fix segment uses. The review and audit cards kept the shape of standalone commands that no longer exist: their own Start, closing lines, header loads, report shapes, and "inside `/sai-build`" clauses, which the deep-review card then overrode. Deterministic checks ran as prose in several places: the `review.md` format (worker, Verify, triage, Close), the Assessment marks (a private copy of each ignored report and a manual diff), and every commit (`check-ignore`, `git add`, `reset --soft`), with a final squash that stopped on any unrelated staged change. The parent branch was detected four times, once per worker, with divergent fallbacks.

## What Changes

**Tools (DR.1, DR.3, DR.8, DR.9, DR.13, DR.15, DR.21)**

- `invocation.js deep-review --cwd <root> -- <args>`: the union grammar, deep-review's own `--expert` next-token rule, `--unattended`, the exact `Cannot start /sai-deep-review: …` stops, the change-name resolution, and the parent branch of a diff scope resolved once through `change-base.js` (new `resolveParentBranch`). It returns `options_for` per segment and `url_pending`. Two new stops: an explicit `--parent-branch` that does not verify, and a diff scope with no verifying default branch. `plan`, `build`, and `direct-build` are unchanged.
- `sai-state implement-inspect --caller deep-review [--expert]` resolves flag → recorded (retry) → `expert.deepReview` and returns the answers, warnings, replacements, and the pending question; Build's resolution and outputs are unchanged. `build-open prepare` leaves the change's report paths out of the build directory's dirty baseline.
- `lint.js review-report <file> [--json]` checks `review.md` and returns `counts` and `surface_touched` (`Yes`, `No`, `illegible`).
- New `sai/tools/finding-marks.js`: `list` (finding states with source-qualified identifiers) and `verify [--repair]` (the Assessment marks against the reports preserved by `plan-git.js snapshot --preserve-file`).
- `plan-git.js` needed no change: a test now runs the whole deep-review commit chain through it (baseline at Start, report, assessment, decision-record checkpoints, Implement's `existing` baseline, candidate snapshot, `finalize --paths-file`).
- `worker-report-validator.js`: the `review` role drops `recommended_audits`; `build-review` and every other role are unchanged.
- Help examples of the new forms run through their help-drift tests; the new subcommands and tool are inventoried in `test/tool-usage.test.js` and installed by the existing `sai-tools` projection for both harnesses.

**`/sai-deep-review` card (DR.1–DR.10, DR.13, DR.15–DR.23, E.1–E.3)**

- A Goal with a completion criterion; § Segments keeps order, stop, and `--unattended` rules and drops the protocol restatements; one statement of the closing-line replacement.
- Start: one `invocation.js deep-review` call, the inspection with its answers, a self-contained Start round (no `question-rounds.md` pointer; the expert policy fetched only when its question is pending), `build-open prepare`, and the `plan-git.js` baseline.
- New § Commits: every temporary commit is `plan-git.js checkpoint`; the final commit is `finalize`.
- Triage on `lint.js review-report`; the audit card behind `Fetch?`; § Fixing with the startable check, `finding-marks.js list`, and an Assessment of snapshot → expert → `verify --repair` → `ask` → `scope`; the Fix segment keeps only its hand-over (plus the resolved parent branch).
- The expert stage follows the checkpoint card with three differences and Deep Review's `ask` question; decision records and the final verification load on demand, with four differences and `finalize`.
- One Close built from the tools, with no `## Recommended Audits` block and the build directory removed on completion; one Re-entry list.

**Review and audit segments (DR.6, DR.7, DR.10, DR.11, DR.12, DR.14, DR.21, E.5)**

- The review card keeps its step machine, worker creation, Verify through `lint.js review-report`, the `review` temporary commit, and one § Obstacles for both report segments. The audit card holds the parallel cycles, the question rule, Verify, the per-audit temporary commit, and its two obstacle differences.
- Review and audit workers: no `remember.md`, report shapes deferred to the validator, the chat-language lines stripped and honored, the parent branch taken from the brief; the review worker runs `lint.js review-report` before it returns, and drops `recommended_audits` and the dead `--full`/`--parent-branch` branch. `review/options.md` and the three audit `options.md` files retire, with `managedHashes` retirements for both harnesses.

**Shared files (DR.3, DR.4, DR.16, DR.19, E.6)**

- `sai/policies/expert.md`: Deep Review delegates to `sai-state` like Build, takes `--expert` from `invocation.js`, and its unpresentable-question stop is a pointer to its card.
- `sai/commands/expert/brief.md`: the assessment report shape points at the worker's § Findings.
- `sai/policies/finding-state.md` and `implement/coordinator.md:102`: only `/sai-deep-review` writes the excluded mark.
- `sai/policies/decision-record-creation.md`: Deep Review creates its records after its expert stage, or after its fix segment under `no`.

**Specs, docs, and records**

- Specs reconciled where a decision made them false: `deep-review-command`, `deep-review-scope`, `review-triage-parse`, `concurrent-audit-dispatch`, `unattended-audit-coordinator`, `composition-terminal-report`, `completion-message-simplification`, `review-close-behavior`, `performance-runtime-diagnostics`, `finding-state`, `expert-answer`, `decision-record-creation`, `build-expert-stages`, and `legacy-build-family-retirement`.
- `docs/commands/sai-deep-review.md` and `docs/review-triage.md`: the parent branch resolved at Start with its two stops, the staged-change behavior of the final commit, the expert stage's unclaimed edits and empty product, and the single Close without its Recommended Audits block.
- Flow pages redrawn (command page § 1–§ 3, coordinator page, review segment, audit cycle, the four worker pages, the expert worker row), the new `Fetch?` edges registered in `test/helpers/flow-diagrams.js`, every page regenerated.
- ADR 0322 (`invocation.js deep-review` and the shared parent branch), ADR 0323 (`implement-inspect` resolves the deep-review answer), ADR 0324 (the review and audit cards are segments), ADR 0325 (commits through `plan-git.js`), ADR 0326 (report checks and finding states in tools), ADR 0327 (the expert stage follows the checkpoint card).

**Measured loads (generated Load trees, fetch skill and skill bodies excluded)**

- Main session, from the wrapper: 144.1k → 80.6k always loaded (262.5k → 248.8k with every on-demand file). A run with no fix segment adds only the audit card (4.6k) when an audit runs; a run with fix and expert adds the implement tree, the expert policy, the checkpoint card, the decision-record policy, and the build card on demand.
- Deep-review card 36.6k → 25.3k; review card 10.0k → 4.1k (its tree 58.1k → 23.4k); audit card 11.9k → 4.6k (its tree 42.6k → 4.6k).
- Review worker 9.9k → 7.0k; security worker 14.3k → 10.2k; performance worker 14.5k → 10.2k; accessibility worker 16.7k → 12.0k. Expert worker unchanged (9.8k); its assessment brief loses the copied field mapping.
- Tool calls, not model turns: Start goes from prose parsing, the inspection, a settings call, and the round to `invocation.js`, the inspection, and the round; each temporary commit from `check-ignore`, `add`, and `commit` to one `checkpoint`; the final squash from a staged-change check, `reset --soft`, per-path checks and adds, and a commit to one `finalize`.

## Shared callers

- `/sai-build`: the build card and the checkpoint card are unchanged; the implement card changes only E.6's caller list. `invocation.js build`, `implement-inspect --caller build`, the `build-review` validator role, and the patch mode of the review worker keep their behavior; the review worker loses `remember.md` (covered by `budget-ro` and § Boundaries) and strips the chat-language lines it already receives.
- `sai-expert-worker`: only the assessment procedure of `brief.md`, which only `/sai-deep-review` sends. The fix RED/GREEN workers are unchanged.
- Shared policies: only the named sentences of `expert.md`, `finding-state.md`, and `decision-record-creation.md`.

## Guardrails

- The Start questions are asked once, before any write, through the native picker (ADR 0272); `--unattended` and `--expert` answer them in advance; every `Cannot start /sai-deep-review: …` stop stays exact, and the two parent-branch stops are added.
- The expert answer is resolved once at Start, after ownership clears and before the first write (ADR 0253); the expert stage reads only it.
- One scope for review, triage, and audits (E7); audits run only when selected and activated, in parallel, each in its own report directory, with `sai-state` calls and commits serialized in the fixed order; a failed audit does not close the run.
- The Assessment belongs to the expert in assessment mode, which writes only exclusion marks (ADR 0260); any other change is undone and is an obstacle; a Question is never marked; no silent fallback to the coordinator's pass. The fix segment runs only on a startable verdict with findings left to fix; RED before GREEN.
- The final verification runs on the final tree, bound to the commit; one local final commit, no push, no PR; `build_reset` after it; a stopped run keeps its temporary commits, session, and build state.
- The no-commit guard window covers every worker stretch, every coordinator commit stays outside it; obstacle budgets of 3, force majeure, and an escalation that leaves the repository as it is; Re-entry from the recorded state; the protocol's guardrails; commit messages in English with no AI attribution; gated publication; `Deep review done.` only on a completed run.
