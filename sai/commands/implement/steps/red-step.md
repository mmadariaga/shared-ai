# RED step

Write the failing tests your brief asks for. Two briefs reach this file: the plan brief of the plan RED (`/sai-plan`) and the finding brief of the fix RED (`/sai-build`, `/sai-deep-review`).

Read the project's existing tests only to match their framework, naming, and fixtures. When the brief names `SAI_LEARNINGS.md`, Fetch? `@sai/policies/sai-learnings-consumption.md` and follow it in the tests and stubs you write.

## Plan brief

The brief names the change; read `design.md` (`## Target State` for the `path :: signature` entries that fix the signatures and the stub paths), `tasks.md`, and the spec scenarios under `specs/` (a change whose `.openspec.yaml` sets `skip_specs: true` has none: its assertions anchor to `proposal.md`).

1. For every `## Step N` that lists `**Scenarios**`, write one test per scenario. The scenario of the specs is the oracle; the entry names only its title. Name each test so that the test name contains the title of its spec scenario, which the scenario coverage check matches literally (case, punctuation, and extra whitespace do not matter; words joined by camel case do not match, so carry the title as words separated by spaces, in a description string, display name, or docstring where the language's identifiers cannot). A scenario entry that is an edge behavior of the step with no spec title is named by that entry's words. Assert the observable outcome and leave implementation details unasserted.
2. Add the stubs the tests import, per your card's § Allowed files.
3. A step with `**Closure criterion**` instead of scenarios gets no test and no stub from you.
4. Run each step's tests, then return the report your card describes.

## Finding brief

The code already exists and each finding names a defect in it. Write one test per finding that asserts the corrected behavior the finding describes, so that it fails by assertion on the current code (or passes, as your card says, when the behavior already works); name the finding's identifier in the test name, and keep a corrected plan test's scenario title. Add the stubs the test imports only when the corrected behavior introduces a symbol that does not exist yet. Settle `test_command` as the narrowest command that runs only these tests, and return the report.

A finding that needs no test never reaches you: the coordinator sends it to GREEN directly.
