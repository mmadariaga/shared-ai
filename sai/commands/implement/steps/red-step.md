# RED step

Write the failing tests your brief asks for. Two briefs reach this file: the plan brief of the plan RED (`/sai-plan`) and the finding brief of the fix RED (`/sai-build`, `/sai-deep-review`).

Read the project's existing tests only to match their framework, naming, and fixtures. When the brief names `SAI_LEARNINGS.md`, Fetch? `@sai/policies/sai-learnings-consumption.md` and follow it in the tests and stubs you write.

## Plan brief

Read `design.md` for Decisions, the scenarios under `specs/` (a change whose `.openspec.yaml` sets `skip_specs: true` has none: its assertions anchor to `proposal.md`) and the verified Test Command. Apply in-scope feedback, updating existing plans in place. For non-testable changes or the no-runner sentinel, go straight to tasks without stubs or tests.

1. Decide the public interfaces from the scenarios and the Decisions. For every scenario of the specs that the change adds or modifies, write one test. The scenario of the specs is the oracle. Name each test so that the test name contains the title of its spec scenario, which the scenario coverage check matches literally (case, punctuation, and extra whitespace do not matter; words joined by camel case do not match, so carry the title as words separated by spaces, in a description string, display name, or docstring where the language's identifiers cannot). An edge behavior of the change with no spec title is named by its own short words. Assert the observable outcome and leave implementation details unasserted.
2. Add the stubs the tests import, per your card's § Allowed files.
3. For spec defects follow § Needs input of your card.
4. Run each test, confirm it fails by assertion or is an accepted regression guard, write `tasks.md`, then return the report your card describes.

## Finding brief

The code already exists and each finding names a defect in it. Write one test per finding that asserts the corrected behavior the finding describes, so that it fails by assertion on the current code (or passes, as your card says, when the behavior already works); name the finding's identifier in the test name, and keep a corrected plan test's scenario title. Add the stubs the test imports only when the corrected behavior introduces a symbol that does not exist yet. Settle `test_command` as the narrowest command that runs only these tests, and return the report.

A finding that needs no test never reaches you: the coordinator sends it to GREEN directly.
