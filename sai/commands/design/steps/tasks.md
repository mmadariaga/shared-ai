# Plan RED Step — Tasks

Fetch? `@sai/policies/tool-results.md` and follow it before reading a tool result.
Fetch `@sai/policies/tool-resolution.md`

Complete `tasks.md` as the provisional plan of the design worker: in a step turn, once the step's plan tests exist and fail as expected and its regression guards are classified; in the final turn, once every scenario-bearing step has its tests. When no tests apply (E2: instruction files, documentation, or configuration only; E3: no test runner; a step whose only tests an edit removed), close the steps straight away with the steps without tests only. The plan RED worker owns this file from the design worker's provisional version on. Then report as your card says.

## Provisional plan (step turns)

The design worker's provisional `tasks.md` starts with the marker `<!-- sai-plan: incomplete -->`, and each step carries its scenario titles in a temporary `**Scenarios**` field, with an empty `**Tests**:` field. While the marker stands, you change only the pending steps as § Step turns of your card allows: a step's `**Scenarios**` field and its title, its order and its split or merge. You never remove the marker or the `**Scenarios**` fields: the final accepted write-back of the coordinator does that, when every scenario-bearing step carries its tests.

On intermediate turns preserve the scaffold and stop after any pending-step edits. On the last step or `Mode: close`, complete the file below, replacing empty test slots of untested steps with their closure fields. Preserve accepted assignments, the marker and temporary titles through fold and verification. The field restrictions below describe the finished plan.

## Generate tasks.md

**Rule of conciseness:** `tasks.md` records only what the code and the tests do not express. Each step is a planning scaffold: do NOT copy scenario text, field names, or detailed behavior from the specs into it, and do NOT describe how to build a behavior that a test and a stub already pin. The scenarios live in the change's spec files and in your tests (each test name carries its scenario title); `tasks.md` carries the `**Scenarios**` field only while the provisional plan stands (§ Provisional plan). A deterministic tool writes the tests and the test command of each step with tests into `tasks.md` after your report, so you never write them.

Write to `openspec/changes/{resolved_change_name}/tasks.md`.

### Two kinds of step

- **A step with tests** changes behavior that a test can pin. It carries its title, its task checkbox, and an empty `**Tests**:` field. You assign its tests and its scoped test command to the step in `plan_tests` of your report; the tool `file-manifest.js writeback` then replaces the empty field with `**Tests**` (each entry `- <test path> :: <test name>`, with ` [regression guard]` on a test that passes before and after) and `**Test Command**`, once the coordinator accepts the plan tests. A step cites the tests that exist and that it turns green: a deleted test is never a citation. It carries no `**Files Affected**`, no description of what to build, and no `**Existing Tests Broken**`.
- **A step without tests** changes files that no test can usefully pin (documentation, prompts, declarative configuration, glue code), or has lost its last test to a removal (E7). It carries its title, its task checkbox, `**Files Affected**`, `**What Changes**`, and `**Closure criterion**`, in that order, and no test field.

A step that changes tested code and also untested files is split: the untested files go to a step without tests, so they reach the File Manifest and `check-cited-paths.js`. A change whose steps all carry a `**Closure criterion**` produces no plan tests.

### File Manifest fold

When writing each step without tests, record in `**Files Affected**` the exact project-root-relative paths and existence-derived change tokens (`A`/`M`/`D`/`R`). Render each entry on its own line as a Markdown bullet: `- <token> <path>` or `- R <source path> -> <destination path>`, with any note alongside the path. Preserve existing empty-list markers without treating them as paths. The `## File Manifest` section of `tasks.md` is produced from those entries by the deterministic `file-manifest.js` tool; you never author or hand-fold the manifest.

After `tasks.md` is fully written, resolve `file-manifest.js` through the fetch tool as `@sai/policies/tool-resolution.md` states, and run `node <tool> fold <change-name> --json --cwd <project-root>`. The tool folds the `**Files Affected**` entries of every step that carries them (ascending step order, file order within a step) into the target-state manifest and writes it into the `## File Manifest` section of `tasks.md`, before `## Implementation Context`, creating the section when it is absent (a change planned in the earlier format keeps its manifest in `design.md`, and the tool updates it there). It applies these net-fold rules: one line per surviving path, `<token> <path> (Step <n>[, Step <n>]*)` or `R <src> -> <dst> (Step <n>…)`, sorted byte-wise by path (destination for `R`), a path whose net state is empty omitted, the `None — no files affected` sentinel with its reason line when every touched path nets to nothing, and the `None — every file passes through the plan RED` sentinel when no step carries `**Files Affected**`.

A non-zero exit is blocking and writes nothing: the tool reports each malformed entry (unknown token, missing path) or illegal transition (for example `M` after `D`) with its `tasks.md` line. Fix the `**Files Affected**` entries and re-run until it exits 0; do not edit the manifest by hand. Re-run `fold` after any later change to `tasks.md` that touches `**Files Affected**`; `node <tool> verify <change-name> --json --cwd <project-root>` is the read-only check that the persisted manifest still equals the fold.

Each non-empty manifest entry is a Markdown bullet prefixed with `- `, one entry per line, including its token, rename paths, and step references. Verification accepts legacy unbulleted entries without rewriting existing artifacts; explicit regeneration emits bullets.

The manifest is a concise derivative review surface, not a replacement for the authoritative per-step contracts: `tasks.md` remains authoritative for step attribution and per-step tokens, and no downstream phase parses the manifest as authoritative input.

IMPORTANT: `tasks.md` is the progress tracker of the change: the implement segment checks off each task as its step is committed, and `/sai-status` routes on the checked count. Write each step's task as exactly one unchecked checkbox line, `- [ ] Step N: <title>`, directly beneath its `## Step N: <title>` heading, and never write `- [x]`. Put no other checkbox line in the file.

Structure, one numbered section per implementation step.

A step with tests:

    ## Step N: <title>

    - [ ] Step N: <title>

    **Tests**:

A step without tests:

    ## Step N: <title>

    - [ ] Step N: <title>

    **Files Affected**:
    - <token> <path>

    **What Changes**: <what changes in each file, in plain sentences; reference the relevant `specs/<capability>/spec.md` by path and do not restate requirements already defined there>

    **Closure criterion**: <one checkable sentence that states when the step is done>

`**Files Affected**` holds entries beneath the label, one Markdown bullet per line, each starting with `- ` followed by exactly one change-type token from the closed vocabulary `A` (created), `M` (modified), `D` (deleted), `R` (moved/renamed), followed by one space and the project-root-relative path; an `R` entry carries `- R <source path> -> <destination path>`. Derive each token from the file's existence at the change base, never from the step title or prose verb: a path that already exists is `M` even when the step prose says "add". `R` covers both pure relocation and relocation-with-rewrite; the extent of content change is carried by `**What Changes**`, not by the token.

`**Closure criterion**` is one checkable sentence that states when the step is done: the command whose output proves it, the path and the content it must hold, or the condition a reviewer can confirm by reading, never "it works". The implement segment's review checks that it holds. A step without tests carries no `**Test Command**`.

The fields after the task checkbox line are a closed set per kind (the provisional plan adds the temporary `**Scenarios**` field until the final write-back removes it): `**Tests**` for a step with tests (empty until the tool writes it, then with `**Test Command**`), and `**Files Affected**`, `**What Changes**`, and `**Closure criterion**` for a step without tests. `**Verified**` is the one field build writes: the implement segment adds it right after `**Closure criterion**` when it closes the step, holding the observed result or `not checked — <reason>`. Do not invent another, and do not write `**Scenarios**`, `**What Will Be Done**`, `**Existing Tests Broken**`, or a `## Required Documentation` section.

Order steps by dependency, and size each one as one logical commit. This is a size measure only: `/sai-build` still makes one local commit. Steps should be small enough for the implement segment to complete as one GREEN, review, and commit cycle.
When a Step changes mandatory fields, constraints, or results of an existing contract, review its current consumers and shared fixtures, including runtime assertions, not only compilation references, and decide whether a consumer needs its own step: a consumer that is production code tested by the same tests stays in the step, a consumer that no test can pin goes to a step without tests. This criterion is agent-owned semantic analysis; deterministic preflight cannot prove its completeness.

Generated outputs extend **Files Affected** of a step without tests: use `A <directory>/<prefix>*<suffix> — generated count=<positive integer>`. The directory is an exact repository-relative directory; the family has one basename `*`, a non-empty literal prefix and suffix, and no nested wildcard. Declare only a known bounded output family. The manifest carries that declaration as a derivative, not an executable path. Apply resolves the declared family to exactly that count of regular files before close, rejects overlaps/extra/missing outputs, and commits only the resolved exact paths. Workers cannot change the declaration or widen it. Use exact `A/M/D/R` entries for all other files.

Every verify-first marker in `design.md`'s `## Risks / Trade-offs` is an ordering constraint on this sequence: the work that resolves or disproves the marked risk MUST be sequenced before the step the marker names, placed inside an earlier step or as its own earlier step, and NOT satisfied by prose alone in the gated step. Verify-first ordering composes with the dependency ordering above; where the two conflict, surface the conflict to the coordinator rather than silently dropping either constraint.

Reference specs for what to build, design for how to build it. Step numbering is final within this file: the implement segment sizes its own steps from these Steps and records any regrouping as a deviation.

### Commit atomicity

Each `## Step N` is one GREEN, review, and commit cycle over its plan tests, and the implement segment chooses and regroups its own steps from execution evidence. Three rules bind the plan:

- **One cycle per Step.** A Step delivers one testable behavior that the implementer can finish and commit on its own, and its tests turn green without the tests of later Steps.
- **A contract-breaking change travels with all its callers.** When a Step changes a signature, removes or renames an exported symbol, or alters any contract other files depend on, the same Step delivers every caller and consumer: production callers are updated by its GREEN, existing tests of the old contract are updated by you, and files no test pins go to a step without tests that lists them. Never leave a caller for a later Step.
- **Every behavior is covered by a test, or the step is closed by criterion.** A step that changes behavior a test can pin cites the tests of your plan; a step whose output no test can usefully pin carries a closure criterion.

The implement segment compares each step's changed files with what the plan makes known (your stubs, the tests of `**Tests**`, and the `**Files Affected**` of steps without tests) and reports any path its steps change that none of them names.

After all implementation steps, end the file with one mandatory section, `## Implementation Context`, with one field:

- `**Test Command**`: the verified command that design-lite delivered in the brief, written first as its own code span with no placeholder in it, then, where the runner supports scoping, the scoping idiom as a second code span in **parameterised** form (the concrete flag and the concrete test-project/path argument, with a substitutable placeholder for the test identifier; do NOT pin a specific Step's filter value). The resolver takes the first span without a placeholder as the runnable command and the span with one as the idiom. When the brief carries the sentinel, write `None — no test runner in this project`. Do not research it again; copy it. When a value is taken from `SAI_LEARNINGS.md`, take **only the command line**, never the `*Observed:*` provenance line or a bullet marker.

## Cited-path existence gate (blocking)

After the manifest fold and before reporting, produce your proof per the brief: `check-cited-paths.js sai-2 {name} --cwd <root>`, `file-manifest.js verify` and `format` (`current`). For cited paths, `A` paths may stay absent; correct invalid `M`/`D`/`R` paths, using basename candidates as suggestions only. When no candidate exists, name the tried candidates and proceed without this check. This is an explicit optional-gate exception to the tool-resolution policy's default stop rule; it does not authorize a prose replacement for the checker.
