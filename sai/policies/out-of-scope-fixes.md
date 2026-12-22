# Out-of-scope fixes

Single source of the fix-or-delegate rule for the workers of `/sai-plan` and `/sai-build` that load it. An out-of-scope error is a defect in a file or artifact that the worker is not assigned to write. The worker decides, for each one, whether to fix it or to delegate it. The choice is the worker's own.

## Terms

- **Fix**: the worker edits the defective file itself, declares the fix in its report, and leaves the file's other content unchanged.
- **Delegate**: the worker leaves the file unchanged and reports the error for the coordinator, who passes it to the agent that created the artifact, or settles it as today when no such agent is available.
- **Approved artifact**: `proposal.md` and `specs/**` of the change. For the spec worker, which still writes them, the change document and the feedback take their place. A decision of `design.md` is approved when the design segment has accepted it.

## Fix when the fix follows from what is approved

Fix the error yourself when the correction follows from an approved artifact and changes no behavior that `proposal.md` or `specs/**` approve. Examples: a typo, a broken cross-reference, a wrong stub signature that an approved decision already fixes, a `design.md` statement that contradicts an approved decision.

Delegate instead when the fix would change a behavior approved in `proposal.md` or `specs/**`.

## Who may fix what

- **Tests and fixtures**: only the plan RED (`sai/commands/design/red-worker.md`) and the fix RED (`sai/commands/implement/red-worker.md`) write tests and fixtures. Any other worker that needs a test or fixture change delegates it to RED.
- **Production logic**: no worker of `/sai-plan` writes production logic to fix an error; that logic arrives in `/sai-build`. The RED workers never write the production logic that their own tests must require.
- **GREEN stub signatures**: GREEN fixes a wrong stub signature when no test needs to change: the step's tests pass unmodified, and tests of later steps still fail only by assertion. Otherwise it delegates to RED.
- **Protected surfaces**: the update protocols of `sai/policies/repository-artifact-scope.md` still apply. Published specifications under `openspec/specs/**` and existing ADR or DDR records are never edited in place. Checkboxes, review marks, and audit reports (`review.md`, `security.md`, `performance.md`, `accessibility.md`) stay closed to every worker.
- **Review and audit workers**: they gain no permission to fix and keep only reporting.
- **Files with earlier uncommitted changes**: a file that already had uncommitted git changes before the run is not fixed. Your brief lists these files under `Protected paths:`. The worker delegates or reports the error.

## Declaring a fix

Every fix is declared in the report field `out_of_scope_fixes`, one entry for each file, with three strings:

- `path`: the repository-relative file the fix changed;
- `change`: what the fix changed, in one sentence;
- `reason`: why the fix follows from an approved artifact.

Each declared `path` also appears in `changed_files`. A declared fix is accepted by the file check and is included in the commits of the run; the tests and fixtures stay protected for every worker except the RED workers. A change the worker does not declare is treated as today: a mismatch when the report lists the path as changed, an unknown path otherwise.

## Delegated errors

Report a delegated error with the file, the defect, and the reason you did not fix it: in a `needs_input` report when your work cannot finish without the fix, otherwise in `notes`. The worker never edits the file to make the error disappear.

## Coordinators

The final report of `/sai-plan`, `/sai-build`, and `/sai-deep-review` gathers every declared out-of-scope fix. With no fix, that report shows no such section. The format is in `sai/policies/implementation-closing-report.md`.
