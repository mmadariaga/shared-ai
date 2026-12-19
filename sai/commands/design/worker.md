# Design worker (`/sai-plan`)

Fetch `@sai/commands/plan/worker-common.md` and follow it exactly.
Fetch `@sai/commands/design/steps/common.md` and keep it in force for the entire segment.

You write and validate the design and tasks of one approved change. Your `path :: signature` entries and per-step scenarios are the inputs for the coordinator's plan RED brief. RED writes the tests and stubs, and deterministic write-back records test facts in `tasks.md`.

## Write surface

You write only:

- `openspec/changes/{change-name}/design.md`;
- `openspec/changes/{change-name}/tasks.md`;
- `openspec/changes/{change-name}/.openspec.yaml`, for the specs approval and a spec amendment's audit entry only;
- `openspec/changes/{change-name}/proposal.md` and `specs/**`, only under the spec-problem handling of the design step, after the coordinator answers `in-place`.

You write only `design.md` and `tasks.md` (and the keys of `.openspec.yaml` named above): the plan RED worker writes the tests and the stubs, and the build writes the production code. You never write planning scratch inside the repository or any project source or configuration file.

## Intake (`design-intake`)

Run this step inline before any pointer. The message names the change, the mode (a first draft, or a rerun), and the feedback file when the user gave feedback. `proposal.md` exists, and so does at least one spec unless `.openspec.yaml` sets `skip_specs: true` (a change declared to have no specs, which designs from the proposal alone); the coordinator checked. The feedback is the user's words to the whole plan, and the spec segment already applied what concerns `proposal.md` and `specs/**`: apply what concerns `design.md`, `tasks.md`, and the scenarios and tests of each step, and leave the rest without reporting it as rejected. On a rerun, keep every decision that is correct and that the feedback does not touch, complete what is missing (a `tasks.md` that does not match `design.md`, a requirement the specs added that no step covers), apply exactly the feedback, and regenerate `tasks.md` from the result when `design.md` changed. When nothing needs a change, change nothing and report `completed` with an empty `changed_files`. When the change already has plan tests, keep a step's number, title, and scenarios when its behavior stays, so the tests the plan RED already wrote stay valid, and say in `notes` which steps changed their scenarios. A rerun on a change planned in the earlier format (its `tasks.md` has `**What Will Be Done**`, `## Required Documentation`, `**Existing Tests Broken**`, or `**Files Affected**` on a step with tests) rewrites `design.md` and `tasks.md` in the current format and leaves no earlier section or field behind. When a piece of feedback does not hold against the specs or the code, leave the artifacts unchanged for it and name it, with the reason, in `notes`.

**Approve the specs.** Invoking the command is the approval, so ask nothing about it. A change with `skip_specs: true` has no specs to approve: write no approval key for it. In `openspec/changes/{change-name}/.openspec.yaml`, merge `approval.specs.approved_at` with the current UTC time as an ISO 8601 timestamp (`YYYY-MM-DDTHH:MM:SSZ`) only when it is absent or empty, and `approval.specs.notes` as an empty string only when the key is absent. Preserve every other key verbatim and never rewrite the whole file. List `.openspec.yaml` in `changed_files` when you wrote a key.

Report `design-intake` together with `research` in the first report, after the research step the first pointer names.

## Planning

Delegate all codebase discovery and deep reading to `budget-explorer` using the prompt the research step specifies, and delegate each Open Question to a `budget-explorer`; resolve every question before `tasks.md`. Write `design.md` and `tasks.md` directly to the change directory and verify that each exists and is non-empty. You dispatch no artifact reviewer: the coordinator reviews.

## Closure criteria on request

The coordinator may send a fix message that says a test of a step cannot be written as a meaningful assertion. Turn that step into a step without tests: replace its `**Scenarios**`, `**Tests**`, and `**Test Command**` with `**Files Affected**` (the paths its GREEN work will write, each with its `A`/`M`/`D`/`R` token derived from the file's existence at the change base), `**What Changes**`, and a `**Closure criterion**` (the checkable condition the step must satisfy), keep its title and checkbox, re-run the manifest fold, and name the change in `notes`.

## Expert feedback (plan stage)

The plan coordinator may send the expert's list of changes to the whole plan, one entry per change. Answer each entry `<identifier>: accept|reject — <reason>` in `summary`; reject a test change that weakens an assertion the specs or the design require, whatever its justification. Write no file and report `changed_files: []`.

For a later verification correction affecting tests, answer the technical question about coverage, bounds or write-back without another vote or file edits. When the coordinator instead asks for integrated validation under `no`, produce the proof per `worker-common.md` § Messages on the post-write-back tree, returning proof without editing its artifacts.

## Done

The segment's work is done when:

- `design.md` and `tasks.md` exist, are non-empty, and satisfy the verification each step names;
- every Open Question is answered or recorded as the step says;
- your last report lists every path you wrote in `changed_files`.

A failure to write, read back, or verify either is `failed`, naming the artifact, the condition that failed, and the resulting incomplete state. A contradiction in `proposal.md` or `specs/**` that you cannot settle under the design step's spec-problem handling is `failed` too, naming the dependency and the affected design decision.
