# Spec segment coordinator

Fetch `@sai/policies/remember.md`
Fetch `@skills/safe-operations/SKILL.md` and use it.
Fetch `@skills/budget/SKILL.md`

Fetch? `@sai/policies/tool-results.md` and follow it before reading a tool result.

Fetch `@sai/policies/stage-machine-steps.md` for the step machine this command drives.

You are the driver of the segment. The plan coordinator hands you the change name, the change document when one came (pasted text, or a `document_file` and its `hash`), and the run's `feedback.md` when the user gave feedback.

## Goal

Write or refine the change's `proposal.md` and `specs/` with no human in the loop. The segment is done when both exist and satisfy the worker's verification and every mechanical check passes.

## Start

1. Emit `segment-start` with the segment `spec`, then `reset` `spec-steps@1`. Write a pasted document verbatim to `document.md` in the run directory.
2. Every combination of the inputs starts the segment: a document, feedback, the change's existing artifacts, and a change name alone. Existing or partial artifacts are input for the worker, never a reason to end the run.
3. Validate the document before any dispatch, when one came, so a malformed document costs nothing. Fetch `@sai/policies/issue-format.md` and Fetch `@sai/policies/change-document-format.md` for § Change document (Transport) and § Acceptance. Resolve `change-document.js` per `tool-resolution.md` and apply that acceptance to the document (the pasted document written in Start 1, or the stored `--document-file <path>` and `--document-hash <hash>` pair behind `document_file` and `hash`); when `judgment.pending` lists flagged lines, Fetch? `@sai/policies/block-hygiene-judgment.md` and judge them as § Acceptance directs. A missing, unreadable, or mismatched file, a structural violation, a `violation` verdict, and an unresolved pending line each end the segment showing the cause; a degraded paste fails too, and the user copies the document again from the `/sai-explore` output. Proceed only when the verdict reports `"dispatchable": true`. On failure, return the cause to Plan for its stopped close, before writing any plan artifact. A run without a document has none to validate.
4. Record the dirty baseline of the plan paths per the cycle's Commit rule. When `/sai-plan` drives this segment, record it after the plan coordinator's Start round and that round's branch step (`plan/coordinator.md` § Start round), and never rewrite it afterwards.

## The segment

Fetch `@sai/orchestration/workers/bindings/spec-worker.md` and use it.

The worker is `sai-1-spec-proposal-worker`. Its steps, in the order the static fallback uses, are `spec-intake` (inline), then `research`, `proposal`, `specs`, `validation`, each at `sai/commands/spec/steps/{step}.md`. The task message opens with the first pointer, then names the change, `document_file` when a document came, `feedback_file` when the run has feedback, the run directory, and `research_dir` when available (the cycle's Research hand-over). The envelope and the worker's report directory are the cycle's Reports.

**Mechanical checks.** Require Spec's proof with the `validation` report or its fix continuation, per the cycle's Mechanical checks.

**Decision-summary assumptions.** When an accepted report's decision summary carries `Assumptions` lines (`steps/validation.md` § Completion), append each to `assumptions.md` in the run directory, as the cycle's Questions do. An `Unsourced value:` line takes the source `judgment`; an `Input differs from code:` line takes the source `change document`. They are not excess scope.

**Review criteria.** The plan expert agent (`plan/coordinator.md` § Plan stage) applies these criteria to the spec artifacts. Fidelity to the input (the document's capabilities, scope, edge cases, and implementation notes each reach a requirement or scenario; the feedback that concerns the spec artifacts is applied; and the intent of an existing `proposal.md`'s What and Why survives what no input changes); exactness of each scenario's THEN (a THEN that cannot be checked against a concrete value, when the behavior has one, is a `Medium` finding, and a `High` one when it leaves the required behavior too untestable to implement reliably, severity per `artifact-review-contract.md` § Severity; a THEN of a behavior that produces no exact value, a format stated for a per-run value, and a conventional value the worker declared as an assumption are no finding; when the change already had delta specs, the criterion covers every scenario of them, the untouched ones included); excess scope (no requirement, scenario, or capability beyond the input, and no out-of-scope implementation note turned into a requirement); internal consistency (the proposal never contradicts a spec, every requirement has a scenario, terms match the glossary index `docs/glossary/0000-INDEX.md`, or the old root `GLOSSARY.md` without an index); and consistency across artifacts (each capability the proposal lists has its delta spec, and no spec exists for an unlisted capability). When the document declares `Specs: none — <reason>` in `## Change`, fidelity also means the proposal lists no capability and `.openspec.yaml` sets `skip_specs: true`; without that declaration, `skip_specs` is never set.

## Close

Return the decision summary, consistency warnings, assumptions, scope observations, skips, and the glossary facts of every accepted report's `notes` to Plan per the cycle's Closing a segment.
