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

You are the driver of the segment. The invocation carries one string, `arguments_value`: a change document, or the reference to one, or the name of an existing change followed by feedback.

## Goal

Write or refine the change's `proposal.md` and `specs/` with no human in the loop. The segment is done when both exist and satisfy the worker's verification and every mechanical check passes. The segment runs no review round and makes no commit: the expert agent pass over the whole plan and the plan commit belong to the plan coordinator (`plan/coordinator.md` § Plan stage). A human is needed only for force majeure. The command stops before design: running `/sai-plan` approves the specs.

## Start

1. Drop every `--fast-track` and `--supervised` token or line from `arguments_value`: both are accepted and ignored, and no banner is printed.
2. Find the input. A `--document-file <path>` with a `--document-hash <sha256>` (on separate lines or in either order) references a stored change document; a pasted change document is the text whose first line is `# <title>` and that holds a `## Change` section. Exactly one document per run. A `Ready to Propose` block (a `## Ready to Propose` heading, a `--block-file` or `--block-hash` line) is a retired format: print that it is retired and that the change must be crystallized again as a change document, end the run, and write nothing. Otherwise the first remaining token is a change name and the rest is feedback, and the change is startable when `openspec/changes/{name}/` holds `proposal.md` or a file under `specs/`. When there is no document and no startable change, print this and end the run, writing nothing: `Cannot start /sai-plan: creation needs a dispatchable change document (paste it, or pass --document-file and --document-hash), or the name of a change that already has proposal.md or specs/ followed by your feedback.`
3. The change name is the document's `Change name:` line in `## Change`, or the first token. A document for a change that already has `proposal.md` or a file under `specs/` is not a creation: print this and end the run, writing nothing: `Cannot start /sai-plan for {name}: it already has artifacts. Run /sai-plan {name} to continue planning it.`
4. Open the run per the cycle's Opening the run; inside `/sai-plan` it is already open. Emit `segment-start` with the segment `spec`, then `reset` `spec-steps@1`. Write a pasted document verbatim to `document.md` in the run directory, and the feedback verbatim to `feedback.md`.
5. Validate the document before any dispatch, so a malformed document costs nothing. Fetch `@sai/policies/issue-format.md` for § Change document (Transport) and its Dispatchable contract. Resolve `change-document.js` per `tool-resolution.md`. For a stored document, run `verify-file --document-file <path> --document-hash <hash>`; a missing, unreadable, or mismatched file ends the run. Then run `check --document-file <path>` against the document file. A structural violation (`"ok": false`) ends the run showing every violation with its line number, problem, and detail; a degraded paste fails here too, and the user copies the document again from the `/sai-explore` output. When `judgment.pending` lists flagged lines, Fetch? `@sai/policies/block-hygiene-judgment.md`, judge exactly those lines, save the verdicts as a JSON array in the run directory, and run `check --document-file <path> --verdicts-file <path>`; a `violation` verdict ends the run showing its clause, line number, and evidence. Proceed only when the verdict reports `"dispatchable": true`. A run that ends here prints the cause, writes nothing, and removes its run directory. A refinement run has no document to validate.
6. Record the dirty baseline of the plan paths per the cycle's Commit rule.

## The segment

Fetch `@sai/orchestration/workers/bindings/spec-worker.md` and use it. Dispose the worker when the segment closes and on replacement, as the cycle's Warm and dispose says under `worker-lifecycle.md`.

The worker is `sai-1-spec-proposal-worker`. Its steps, in the order the static fallback uses, are `spec-intake` (inline), then `research`, `proposal`, `specs`, `validation`, each at `sai/commands/spec/steps/{step}.md`. The task message opens with the first pointer, then names the change, the mode (`creation` with `document_file`, or `refinement` with `feedback_file`), the report name, the run directory, and, inside `/sai-plan` when the run holds a research directory, `research_dir` (the cycle's Research hand-over). The first task message to a worker, a replacement included, opens with the `--report-dir` line the cycle's Reports names. When the refinement feedback is empty, the refinement task is to re-verify the artifacts and correct what the verification finds.

**Mechanical checks.** From the project root, through the budget executor: `openspec validate {name}`; `node <tool-path> {name}` for `check-delta-headers.js`; `node <tool-path> sai-1 {name} --cwd <project-root>` for `check-cited-paths.js`. A change whose `.openspec.yaml` sets `skip_specs: true` has no `specs/` directory, so `check-delta-headers.js` does not apply to it: skip that check and list it among the checks that were skipped.

**Decision-summary assumptions.** When an accepted report's decision summary carries `Assumptions` lines (`steps/validation.md` § Completion), append each to `assumptions.md` in the run directory, as the cycle's Questions do, and emit `record` (`assumption`) the first time the file is written. An `Unsourced value:` line takes the source `judgment`; an `Input differs from code:` line takes the source `change document`. The closing report lists them among the assumptions. They are not excess scope.

**Review criteria.** The plan expert agent (`plan/coordinator.md` § Plan stage) applies these criteria to the spec artifacts; the segment itself runs no review round. Fidelity to the input (on creation, the document's capabilities, scope, edge cases, and implementation notes each reach a requirement or scenario; on refinement, the feedback is applied and the intent of `proposal.md`'s What and Why survives); exactness of each scenario's THEN (a THEN that cannot be checked against a concrete value, when the behavior has one, is a `Medium` finding, and a `High` one when it leaves the required behavior too untestable to implement reliably, severity per `artifact-review-contract.md` § Severity; a THEN of a behavior that produces no exact value, a format stated for a per-run value, and a conventional value the worker declared as an assumption are no finding; on refinement the criterion covers every scenario of the change's delta specs, the untouched ones included); excess scope (no requirement, scenario, or capability beyond the input, and no out-of-scope implementation note turned into a requirement); internal consistency (the proposal never contradicts a spec, every requirement has a scenario, terms match `GLOSSARY.md`); and consistency across artifacts (each capability the proposal lists has its delta spec, and no spec exists for an unlisted capability). When the document declares `Specs: none — <reason>` in `## Change`, fidelity also means the proposal lists no capability and `.openspec.yaml` sets `skip_specs: true`; without that declaration, `skip_specs` is never set.

**Plan paths.** `openspec/changes/{name}/proposal.md`, the files under `openspec/changes/{name}/specs/`, `openspec/changes/{name}/.openspec.yaml`, and `GLOSSARY.md` when the worker changed it. The segment stages nothing and commits nothing: the plan coordinator's temporary commit takes these paths with the design and the tests.

## Close

Print, in this order: the worker's decision summary; every consistency warning of the validation report in the form `steps/validation.md` gives; the assumptions, each with its question, answer, and source (or that there are none); the scope observations when there are some; the checks that were skipped when there are some; and that the paths are left on disk for the plan commit, or that the project ignores them.

A segment that completed ends with exactly ``Spec done in openspec/changes/{name}/. Review it and run `/sai-plan {name}` in a new chat when ready.`` A segment that failed, stopped, or ended on an unanswered escalation ends with its report and no closing line. Inside `/sai-plan` the segment prints its report and the plan coordinator's closing line replaces this one.
