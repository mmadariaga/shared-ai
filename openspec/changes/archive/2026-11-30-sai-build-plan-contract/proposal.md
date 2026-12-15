> **⚠ POST-HOC RECORD** — This proposal was backfilled after implementation against a user-supplied statement of intent. It describes a decision already made, not one being proposed.

## Why

Release 0.13.0 reshaped `/sai-plan` around fewer Markdown artifacts and an early plan RED that writes the change's failing tests, and `/sai-build` was only mechanically adapted to that plan. The `sai-build language-switcher-horizontal-padding --publish` run of 2026-11-29 on onira-hub-front showed the gaps: the plan wrote a routing line that nothing read, a verification-only step was still dispatched to a GREEN worker with nothing to do, the observed result of a closure criterion lived only in a run directory that Close removes, the review could not see the plan's scenarios or closure criteria, `/sai-build` loaded about 292k characters of instructions at start, and the implement coordinator had to read tool source to learn the `implement-run@1` event fields.

## What Changes

- `tasks.md` no longer carries a `**Routing**` line: the step skeletons of the design instruction, the field-order rule, the routing-vocabulary section, the design worker's closure conversion, and both schema-template scaffolds lose it, and no command reads it.
- A step whose `**Files Affected**` holds only the `None` sentinel (`None — no files affected`) is checked and closed by the implement coordinator itself, with no GREEN dispatch; a criterion that does not hold is an obstacle of the step with its 3-attempt budget, and the criterion is corrected only on evidence, recorded as a deviation.
- Every step closed with a `**Closure criterion**` carries a `**Verified**` field directly after it in `tasks.md`, holding the observed result or `not checked — <reason>`; the coordinator writes it, the step's commit carries it, and the closing report names each step closed `not checked` with its reason.
- The review reads `tasks.md` among the change artifacts when it exists, so the reviewer sees each step's `**Scenarios**`, `**Tests**`, `**Closure criterion**`, and `**Verified**`; a backfilled change may lack the file and the review proceeds without it.
- `/sai-build` loads `@sai/commands/review/coordinator.md` only when the review segment starts and `@sai/policies/change-telemetry.md` only at the Telemetry step of Close; segment 1 keeps its start-time loads, and the publication, decision-record, and adversarial-review fetches keep their existing conditional load at Close.
- The implement coordinator card states every `implement-run@1` event with its `record` kinds and fields in a compact table.
- A finding whose fix touches only plan artifacts (`proposal.md`, `specs/`, `design.md`, or `tasks.md`) is applied by the coordinator in the finding's step, with no GREEN dispatch; GREEN and the fix RED are created when the first step needs production code or a test.
- `file-manifest.js format` keeps answering `current` for a plan that still carries a `**Routing**` line and for a plan that carries the build-written `**Verified**` field; both are outside its format signals.
- The installable-prompt contract stops pointing at a routing derivation: its design-step scenario names the change-type vocabulary the design step writes inline.
- Claude Code and opencode receive the same behavior through the shared cards.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `tasks-scaffold-format`: the narrative scaffold loses the Routing line, the closed step-field set is anchored on the progress checkbox, and `**Verified**` is declared as the one field build writes.
- `tasks-routing-metadata`: the requirements that mandate the Routing line and its vocabularies are removed; the glossary and model-funnel requirements stay as they are.
- `sai-workflow-schema`: the `tasks.md` template scaffolds no Routing line.
- `design-plan-tests`: the design field order drops Routing, the closure conversion keeps only the title and checkbox, and the build-written `**Verified**` field follows the closure criterion.
- `design-file-manifest-tool`: `format` treats a Routing line as ignored and `**Verified**` as outside its format signals.
- `implement-green-cycle`: a verification-only step closes without a GREEN dispatch, and a plan-artifact-only finding is applied by the coordinator.
- `implement-new-loop`: a step with a closure criterion closes with `**Verified**`, and plan-artifact findings skip GREEN.
- `implement-new-run-log`: the closing report names each step closed `not checked` with its reason.
- `artifact-reference-model`: the review reads `tasks.md` when it is present.
- `self-contained-installable-prompts`: the installable-file scenario that named the deleted routing derivation names the inline change-type vocabulary instead.

## Impact

New files: none.

Modified files: `openspec/schemas/sai-workflow/templates/tasks.md`, `sai/commands/build/coordinator.md`, `sai/commands/design/steps/tasks.md`, `sai/commands/design/worker.md`, `sai/commands/implement/coordinator.md`, `sai/commands/review/steps/common.md`, `test/build-publication.test.js`, `test/change-telemetry-contract.test.js`, `test/design-coordinator-worker.test.js`, `test/fetch-tool.test.js`, `test/file-manifest-tool.test.js`, `test/implement-family.test.js`, and `test/replace-legacy-build-family.test.js`.

The change touches instruction text, one schema template, and the tests that pin them; it changes no production code, dependency, or external interface.

Out of scope: design.md, tasks.md, implementation.md — not generated by /sai-backfill

## Request Additional Notes

The user declared that the issue has no drift from the current code without validating it.
