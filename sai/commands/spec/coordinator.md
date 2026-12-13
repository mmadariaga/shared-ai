# Spec segment coordinator

Fetch `@sai/policies/public-chat.md` and follow it exactly.
Fetch `@sai/policies/remember.md`
Fetch `@skills/safe-operations/SKILL.md` and use it.
Fetch `@skills/budget/SKILL.md`
Fetch `@sai/policies/tool-resolution.md`

Fetch? `@sai/policies/tool-results.md` and follow it before reading a tool result.

Fetch `@sai/policies/cache-warming.md`
Fetch `@sai/policies/stage-machine-steps.md` for the step machine this command drives.
Fetch `@sai/commands/plan/cycle.md` and follow it for everything this card does not state.

You are the driver of the segment. The plan coordinator hands you the change name, the change document when one came (pasted text, or a `document_file` and its `hash`), and the run's `feedback.md` when the user gave feedback.

## Goal

Write or refine the change's `proposal.md` and `specs/` with no human in the loop. The segment is done when both exist and satisfy the worker's verification and every mechanical check passes. The segment runs no review round and makes no commit: the expert agent pass over the whole plan and the plan commit belong to the plan coordinator (`plan/coordinator.md` § Plan stage). A human is needed only for force majeure. The command stops before design: running `/sai-plan` approves the specs.

## Start

1. Open the run per the cycle's Opening the run; inside `/sai-plan` it is already open. Emit `segment-start` with the segment `spec`, then `reset` `spec-steps@1`. Write a pasted document verbatim to `document.md` in the run directory.
2. Every combination of the inputs starts the segment: a document, feedback, the change's existing artifacts, and a change name alone. Existing or partial artifacts are input for the worker, never a reason to end the run.
3. Validate the document before any dispatch, when one came, so a malformed document costs nothing. Fetch `@sai/policies/issue-format.md` for § Change document (Transport) and its Dispatchable contract. Resolve `change-document.js` per `tool-resolution.md`. For a stored document, run `verify-file --document-file <path> --document-hash <hash>`; a missing, unreadable, or mismatched file ends the run. Then run `check --document-file <path>` against the document file. A structural violation (`"ok": false`) ends the run showing every violation with its line number, problem, and detail; a degraded paste fails here too, and the user copies the document again from the `/sai-explore` output. When `judgment.pending` lists flagged lines, Fetch? `@sai/policies/block-hygiene-judgment.md`, judge exactly those lines, save the verdicts as a JSON array in the run directory, and run `check --document-file <path> --verdicts-file <path>`; a `violation` verdict ends the run showing its clause, line number, and evidence. Proceed only when the verdict reports `"dispatchable": true`. A run that ends here prints the cause, writes nothing, and removes its run directory. A run without a document has none to validate.
4. Record the dirty baseline of the plan paths per the cycle's Commit rule.

## The segment

Fetch `@sai/orchestration/workers/bindings/spec-worker.md` and use it. Dispose the worker when the segment closes and on replacement, as the cycle's Warm and dispose says under `worker-lifecycle.md`.

The worker is `sai-1-spec-proposal-worker`. Its steps, in the order the static fallback uses, are `spec-intake` (inline), then `research`, `proposal`, `specs`, `validation`, each at `sai/commands/spec/steps/{step}.md`. The task message opens with the first pointer, then names the change, `document_file` when a document came, `feedback_file` when the run has feedback, the report name, the run directory, and, inside `/sai-plan` when the run holds a research directory, `research_dir` (the cycle's Research hand-over). The first task message to a worker, a replacement included, opens with the `--report-dir` line the cycle's Reports names.

**Mechanical checks.** From the project root: `openspec validate {name}`; `node <tool-path> {name}` for `check-delta-headers.js`; `node <tool-path> sai-1 {name} --cwd <project-root>` for `check-cited-paths.js`. A change whose `.openspec.yaml` sets `skip_specs: true` has no `specs/` directory, so `check-delta-headers.js` does not apply to it: skip that check and list it among the checks that were skipped.

**Decision-summary assumptions.** When an accepted report's decision summary carries `Assumptions` lines (`steps/validation.md` § Completion), append each to `assumptions.md` in the run directory, as the cycle's Questions do, and emit `record` (`assumption`) the first time the file is written. An `Unsourced value:` line takes the source `judgment`; an `Input differs from code:` line takes the source `change document`. The closing report lists them among the assumptions. They are not excess scope.

**Review criteria.** The plan expert agent (`plan/coordinator.md` § Plan stage) applies these criteria to the spec artifacts; the segment itself runs no review round. Fidelity to the input (the document's capabilities, scope, edge cases, and implementation notes each reach a requirement or scenario; the feedback that concerns the spec artifacts is applied; and the intent of an existing `proposal.md`'s What and Why survives what no input changes); exactness of each scenario's THEN (a THEN that cannot be checked against a concrete value, when the behavior has one, is a `Medium` finding, and a `High` one when it leaves the required behavior too untestable to implement reliably, severity per `artifact-review-contract.md` § Severity; a THEN of a behavior that produces no exact value, a format stated for a per-run value, and a conventional value the worker declared as an assumption are no finding; when the change already had delta specs, the criterion covers every scenario of them, the untouched ones included); excess scope (no requirement, scenario, or capability beyond the input, and no out-of-scope implementation note turned into a requirement); internal consistency (the proposal never contradicts a spec, every requirement has a scenario, terms match `GLOSSARY.md`); and consistency across artifacts (each capability the proposal lists has its delta spec, and no spec exists for an unlisted capability). When the document declares `Specs: none — <reason>` in `## Change`, fidelity also means the proposal lists no capability and `.openspec.yaml` sets `skip_specs: true`; without that declaration, `skip_specs` is never set.

**Plan paths.** `openspec/changes/{name}/proposal.md`, the files under `openspec/changes/{name}/specs/`, `openspec/changes/{name}/.openspec.yaml`, and `GLOSSARY.md` when the worker changed it. The segment stages nothing and commits nothing: the plan coordinator's temporary commit takes these paths with the design and the tests.

## Close

Print, in this order: the worker's decision summary; every consistency warning of the validation report in the form `steps/validation.md` gives; the assumptions, each with its question, answer, and source (or that there are none); the scope observations when there are some; the checks that were skipped when there are some; and that the paths are left on disk for the plan commit, or that the project ignores them.

A segment that completed ends with exactly ``Spec done in openspec/changes/{name}/. Review it and run `/sai-plan {name}` in a new chat when ready.`` A segment that failed, stopped, or ended on an unanswered escalation ends with its report and no closing line. Inside `/sai-plan` the segment prints its report and the plan coordinator's closing line replaces this one.
