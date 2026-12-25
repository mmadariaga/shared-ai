# Planning artifacts

Plan and design artifacts, test plans, file manifests, and change-level metadata.

## Language

**File Change Type**: "One of the four tokens (`A`, `M`, `D`, `R`) that prefixes each `**Files Affected**` entry of a `tasks.md` step without tests, declaring what happens to the file in the step's commit — created, modified, deleted, or moved/renamed (an `R` entry carries the source path and the destination path in the form `R <source> -> <destination>`)."
*Avoid*: change type, change-kind, file verb, action letter

**File Manifest**: "The flat `design.md` subsection under **Target State** that lists every file the change creates, modifies, deletes, or renames — path-sorted, git-status-style, with step attribution — derived by a deterministic net fold over the `**Files Affected**` entries of the steps without tests in `tasks.md`; it shows the reviewer the documentation, prompts, configuration, and glue code that never pass through the plan RED."
*Avoid*: file list, file inventory, change file list

**Manual Verification**: "The closing section of `design.md` listing the checks that are cheap by hand and expensive to automate — generated-artifact drift and end-to-end smoke — naming the middle tier between automated tests and the review segment."
*Avoid*: QA checklist, manual QA, smoke test section, verification steps

**Plan Tests**: "The failing tests that the design segment leaves in code and commits failing, never skipped, identified per step by the `**Tests**` field of `tasks.md`; the implement segment and `/sai-build` turn them green step by step, and they are the plan's test oracle and review surface."
*Avoid*: prose test contract, interfaces assertions, skeleton tests

**Provisional tasks.md**: "The `tasks.md` that the design worker writes before any test exists, carrying the incomplete-plan marker and one step per group of scenarios; the plan RED completes it step by step until its final write-back removes the marker."
*Avoid*: draft tasks.md, skeleton plan

**Red by Assertion**: "The state of a test that fails because an assertion on the behavior under test does not hold, not because of a compile, import, or fixture error; the design segment accepts a plan test only in this state, or as a marked regression guard."
*Avoid*: failing test, red test

**Schema Template Authority**: "The requirement that OpenSpec schema scaffolds under `openspec/schemas/sai-workflow/templates/` remain descriptive discovery surfaces that point at command-owned write-time contracts under `sai/commands/**` via a final Write-time authority HTML comment, rather than duplicating field bodies or severity rules."
*Avoid*: Report Template Parity, template equality, template unification, template consistency, pinned skeleton parity

**Target State**: "The single leading review section of `design.md` presenting the change's finished shape as one concrete artifact, readable without any `## Step N` section; authored and persisted by the design phase."
*Avoid*: end state, final shape, goal state, summary section

**Test Command**: "The mandatory `## Implementation Context` field carrying the directly executable command that runs this project's tests plus its parameterised scoping idiom, derived by the design segment from codebase research and read by the the implement segment coordinator, which finds the project's suites and the scoping idiom for the step tests there."
*Avoid*: run command, test runner, test script, testing command, suite command

**Verify-First Marker**: "The optional pinned `(**Verify-first**: Step N)` parenthetical on a `design.md` risk, naming the step whose design depends on that risk being resolved or disproven first."
*Avoid*: Blocker, Gate, Check First, precondition, dependency marker

## Relationships

- A **File Manifest** belongs to one **Target State** and answers which files will change.
- A **File Manifest** is derived by a deterministic net fold over the per-step **File Change Type** tokens of a change's `tasks.md`; `tasks.md` remains the authority for per-step tokens and step attribution.
- A **Test Command** belongs to one change's `## Implementation Context`, the only field of that section, and is read by the the implement segment coordinator.
- **Schema Template Authority** covers the four report artifacts plus implementation — each schema scaffold points at its matching command-owned write-time contract under `sai/commands/**` without content-parity equality.
- A **File Change Type** prefixes every `**Files Affected**` entry of a step without tests; an `R` entry names its source and destination paths.
- A **Target State** belongs to the same `design.md` artifact as the design decisions, appearing once as the leading section; it names the public signatures, as `path :: signature` entries with no function bodies, that the **Plan RED Worker** writes its stubs from.
- A **Verify-First Marker** on a risk constrains **Routing Line** step ordering in `tasks.md`, sequencing the work that resolves the risk before the step it names.

## Flagged ambiguities

- none
