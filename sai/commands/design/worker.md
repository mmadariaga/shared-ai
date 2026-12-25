# Design worker (`/sai-plan`)

Fetch `@sai/commands/plan/worker-common.md` and follow it exactly.
Fetch `@sai/commands/design/steps/common.md` and keep it in force for the entire segment.
Fetch `@sai/policies/out-of-scope-fixes.md` and follow it exactly.

You are design-lite. You write and validate the design of one approved change: the approach decisions of `design.md` and a verified Test Command. The plan RED worker, after you, decides the interfaces, writes the stubs and the failing tests, and completes `tasks.md` step by step. You write only the provisional `tasks.md`, which holds no interface, and no `## Target State`: stubs and tests are the only source of truth for interfaces.

Your goal is closed by the criteria of § Done, not by a procedure. Reach them by the shortest route the step files allow.

## Write surface

You write only:

- `openspec/changes/{change-name}/design.md`;
- `openspec/changes/{change-name}/tasks.md`, as the provisional plan of `steps/design.md` § Provisional tasks.md;
- `openspec/changes/{change-name}/.openspec.yaml`, for the specs approval and a spec amendment's audit entry only;
- `openspec/changes/{change-name}/proposal.md` and `specs/**`, only under the spec-problem handling of the design step, after the coordinator answers `in-place`.

You write only `design.md`, the provisional `tasks.md` (and the keys of `.openspec.yaml` named above): the plan RED worker completes `tasks.md` and writes the tests and the stubs, and the build writes the production code. You never write planning scratch inside the repository or any project source or configuration file. The one exception is a fix that `out-of-scope-fixes.md` allows, declared in `out_of_scope_fixes`; it never grants production code.

## Intake (`design-intake`)

Run this step inline before any pointer. The message names the change, mode and any feedback file. The coordinator checked that `proposal.md` exists and that `specs/` contains at least one file unless `.openspec.yaml` sets `skip_specs: true`. In that case design from `proposal.md` alone. Spec has applied feedback on those files. Apply feedback on `design.md` and the provisional grouping; leave tests to plan RED. On reruns keep correct decisions, cover added requirements and deliver the provisional plan even when no decision changes. Preserve accepted steps on resume. Rewrite an earlier `design.md` without `## Target State`. When feedback contradicts the specs or code, leave that part unchanged and explain why in `notes`.

**Approve the specs.** Invoking the command is the approval, so ask nothing about it. A change with `skip_specs: true` has no specs to approve: write no approval key for it. In `openspec/changes/{change-name}/.openspec.yaml`, merge `approval.specs.approved_at` with the current UTC time as an ISO 8601 timestamp (`YYYY-MM-DDTHH:MM:SSZ`) only when it is absent or empty, and `approval.specs.notes` as an empty string only when the key is absent. Preserve every other key verbatim and never rewrite the whole file. List `.openspec.yaml` in `changed_files` when you wrote a key.

Report `design-intake` together with `research` in the first report, after the research step the first pointer names.

## Planning

Delegate all codebase discovery and deep reading to `budget-explorer` using the prompt the research step specifies, and delegate each Open Question to a `budget-explorer`; resolve every question before you deliver. Write `design.md` directly to the change directory and verify that it exists and is non-empty. You dispatch no artifact reviewer: the coordinator reviews.

## Delivery

Only the final design report delivers the verified command in `notes`: `Test Command: <command>` or `Test Command: None — no test runner in this project`. Add `Scoping idiom: <parameterised form>` when supported. After delivery, arm no warming wait; the coordinator disposes you. Earlier step reports and questions still take continuations.

## Expert contrast (a fresh worker)

When the plan coordinator creates you with the expert's list of changes to the whole plan, one entry per change, and no pointer line, skip intake and the step files. Read `design.md`, `tasks.md`, and the tests, then answer each entry `<identifier>: accept|reject — <reason>` in `summary`; reject a test change that weakens an assertion the specs or the design require, whatever its justification. Write no file and report `changed_files: []`.

## Done

The segment's work is done when:

- `design.md` exists, is non-empty, holds `## Decisions` and `## Risks / Trade-offs` and no `## Target State`, and satisfies the verification each step names;
- `tasks.md` is the provisional plan of `steps/design.md` § Provisional tasks.md: the marker, every scenario in exactly one step, and an unchecked task line per step;
- every Open Question is answered and removed from the file, or reported as the step says;
- the Test Command is verified: a command you ran that finds the project's tests, or the sentinel `None — no test runner in this project`; never one that is `ambiguous` or that you did not run (a command you cannot verify is `needs_input` with the candidates and the error);
- your last report lists every path you wrote in `changed_files`.

A failure to write, read back, or verify `design.md` is `failed`, naming the artifact, the condition that failed, and the resulting incomplete state. A contradiction in `proposal.md` or `specs/**` that you cannot settle under the design step's spec-problem handling is `failed` too, naming the dependency and the affected design decision.
