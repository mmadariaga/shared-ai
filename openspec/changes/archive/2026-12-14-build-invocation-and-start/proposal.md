> **⚠ POST-HOC RECORD** — This proposal records the implemented decisions from section 1 (Invocation and Start) of the `/sai-build` walk. The implementation and close flows retain their existing behavior beyond this entry boundary.

## Why

Build parsed options and serialized some of them for Implement to parse again. Implement selected the change, loaded its execution instructions, and read the full plan and all applicable reports before Build resolved ownership and answers. The separate format verdict could not distinguish a complete plan from an empty one or a plan with unclassified steps.

## What Changes

**Approved behavior changes**

- `invocation.js build` validates at most one explicit change name, or selects the sole non-archive change directory with `tasks.md`. It validates the selected plan in the same read-only CLI call. Candidate selection is independent of startability. A refusal stops before inspecting state, asking questions, writing, or dispatching.
- The shared check in `file-manifest.js` requires proposal, tasks and specs or `skip_specs: true`. It rejects legacy plans, empty plans and steps without either Tests or a Closure criterion. A missing design remains a deviation. Deep Review calls the check on its own selected change before Assessment; on refusal it can close with its review and audit reports alone.
- Build resolves ownership, publication and expert answers after acceptance, then loads Implement only when proceeding. It passes the selected name, optional scenario-coverage branch, and held session id as values. Implement opens or recovers the run before answers are recorded. Publication authorization and the expert checkpoint remain with the composing command.

**Prompt pruning**

- Both wrapper descriptions state the build outcome. Wrapper envelopes, harness bindings and option grammar are preserved.
- Implement removes the input picker, repeated option checks and upfront plan inventory. It reads proposal intent, task status, plan tests and scoped findings when needed, and relevant design and specs for step briefs. Deep Review passes only its own reports; Build uses existing reports.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `sai-build-command` and `implement-green-cycle`: one verdict and one identity, followed by deferred Implement startup.
- `deep-review-command` and `design-file-manifest-tool`: shared plan startability checks for the fixing tail.
- `build-publication`: same answer and authorization rules, with the answer boundary ahead of the Implement load.

## Impact

- Both installed harnesses use the existing command and tool projections. Plan and Direct Build keep their existing grammar and Plan write-back keeps its existing validator.
- ADR 0287 records the entry boundary; docs and diagrams describe the timing and report scope.
- The Build coordinator's measured initial load is 44,264 characters on each harness (previously 186,520 on Claude Code and 188,212 on opencode). This is a startup cap measurement, before conditional loads; diagram totals and end-to-end runtime savings are different measures.

No design or task artifacts were generated for this post-hoc record.
