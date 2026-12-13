# plan-command Specification

## Purpose
The `/sai-plan` command turns a crystallized Ready to Propose block into the full plan of a change in one unattended run, by chaining the `/sai-1-spec` and `/sai-2-design` segments.

## Requirements

### Requirement: /sai-plan chains the spec and design segments in one session

`/sai-plan` SHALL follow `sai/commands/spec/coordinator.md` and then `sai/commands/design/coordinator.md` as segments in one session, in the shape `/sai-build` uses for implement and review, without loading `composition.md` or `command-runner.md`. It SHALL accept a pasted change document, a `--document-file <path> --document-hash <sha256>` reference, a backlog issue URL, or the name of a change, the last three optionally followed by the user's feedback inline or on the following lines, plus the optional `--publish [yes|no|draft]`, which answers its publication question (a bare `--publish` is `yes`, and `draft` is normalized to `yes` because the plan's request is always a draft). No wrapper SHALL be entered again and no approval SHALL be asked between segments or after the publication answer; the artifacts on disk SHALL be the only interface between the segments. Invoking `/sai-plan` SHALL approve the specs. The Claude Code wrapper `commands/claude/sai-plan.md` and the opencode wrapper `commands/opencode/sai-plan.md` SHALL load the harness `fetch` skill and `sai/commands/plan/coordinator.md` directly, with no boot adapter and no `command-bootstrap.md`.

#### Scenario: a block runs both segments

- **WHEN** `/sai-plan` receives a dispatchable change document for a change with no `proposal.md` and no specs
- **THEN** the spec segment runs first and the design segment starts only after the spec segment completed

#### Scenario: a name with feedback reaches both segments

- **WHEN** `/sai-plan add-dark-mode keep the old toggle` runs
- **THEN** the run writes `keep the old toggle` verbatim to its `feedback.md`, and the spec worker and the design worker both receive that file and each applies what concerns its own artifacts

#### Scenario: both harness wrappers load the coordinator directly

- **WHEN** `commands/claude/sai-plan.md` or `commands/opencode/sai-plan.md` is read
- **THEN** it fetches the harness `fetch` skill and `@sai/commands/plan/coordinator.md` and fetches no boot adapter and no `command-bootstrap.md`

### Requirement: Every invocation takes one planning path

Every valid `/sai-plan` invocation SHALL run the spec segment, then the design segment with its plan tests, then the plan stage and the close. What `openspec/changes/{name}/` already holds, complete, partial, or left by an interrupted run, SHALL be input to the workers and SHALL NOT skip a segment, refuse the run, or delete anything; each worker SHALL keep what is correct, complete what is missing, apply the feedback, and report a normal completion with no changed file when nothing needs a change. A valid change name SHALL start the run without an existing change folder, document, or issue; the spec worker SHALL judge whether the inputs suffice and SHALL ask through the cycle's questions, never inventing scope from the name. A missing or unusable input SHALL end the run before anything is written with `Cannot start /sai-plan: pass a backlog issue URL, a pasted change document, --document-file with --document-hash, or a change name.`, and a URL SHALL never be used as a change name. A change that declares `skip_specs: true` SHALL still run the spec segment, which keeps that declaration.

#### Scenario: specs on disk are revised, not skipped

- **WHEN** `/sai-plan {name}` runs on a change that already has `proposal.md` and a spec file
- **THEN** the spec segment runs with those artifacts as input, and its worker changes nothing when they already satisfy the inputs and its verification

#### Scenario: a partly present change is completed

- **WHEN** `/sai-plan {name}` runs on a change that has `proposal.md` but no file under `specs/`
- **THEN** the spec worker completes the missing specs and the design segment follows

#### Scenario: a new name without guidance asks instead of inventing scope

- **WHEN** `/sai-plan new-change` names a change that does not exist and gives no feedback
- **THEN** the spec worker reports what is missing as a question, and an unresolved answer that would change the artifacts is escalated

### Requirement: A segment that does not complete stops the plan run

When the spec segment fails, is stopped, or ends on an escalation the user did not resolve, `/sai-plan` SHALL print that segment's report, SHALL NOT start the design segment, and SHALL end with no closing line. Review findings still pending after the third review round SHALL NOT stop the run: the design segment SHALL start over the specs with those findings listed in the closing report. A change left with specs and no design SHALL continue with another `/sai-plan {name}`.

#### Scenario: a stopped spec segment does not start design

- **WHEN** the spec segment of a `/sai-plan` run ends stopped
- **THEN** the design segment does not start and the run ends with the spec report and no closing line

#### Scenario: pending spec findings do not stop design

- **WHEN** the spec segment completes with findings still pending after its third review round
- **THEN** the design segment starts and the closing report lists the pending findings

### Requirement: /sai-plan closes with its own line

When both segments completed, `/sai-plan` SHALL replace each segment's closing line with its own, say which artifacts were created, and close the planning report with exactly this form, replacing `{build_publish}` with the resolved build publication flag: ``Plan done in openspec/changes/{name}/. Review it and run `/sai-build {name} {build_publish}` in a new chat when ready.`` This literal SHALL close the planning report, not the command interaction. A run with a `yes` publication answer (a `draft` value normalized to `yes`) SHALL publish before this literal, and the run SHALL close after it. The command SHALL stop before implementation.

#### Scenario: a completed plan prints the plan closing line

- **WHEN** both segments of a `/sai-plan` run complete
- **THEN** the planning report closes with the `Plan done in openspec/changes/{name}/.` line naming `/sai-build {name}` with its publication flag, any publication of a `yes` answer has already run, the planning run closes, and no implementation is dispatched.

### Requirement: Plan commands do not accept fast-track or supervised

`/sai-1-spec`, `/sai-2-design`, and `/sai-plan` SHALL NOT take `--fast-track` or `--supervised` out of their invocation: each token SHALL fall under the command's ordinary argument rules, activate nothing, and print no fast-track banner. `/sai-2-design` SHALL NOT be listed among the commands that parse `--fast-track` in `sai/policies/fast-track-flag.md`.

#### Scenario: fast-track is an unknown design option

- **WHEN** `/sai-2-design {name} --fast-track` is invoked
- **THEN** no `> FAST-TRACK MODE ACTIVE` banner is printed and the run ends with its unknown-option message, writing nothing

### Requirement: /sai-plan resolves its publication answer at the start of the run

`/sai-plan` SHALL resolve a publication answer once, after its input checks pass (argument classification, document file and hash verification, change name validation, and the spec segment's document validation) and after the start-up questions, which SHALL ask nothing for a run that did not take the URL path, and before its first worker is created. It SHALL take the first value found in this order and ask nothing after it: the `--publish [yes|no|draft]` argument, where a bare `--publish` is `yes` and `draft` is normalized to `yes`; the answer recorded in the `publication` field of the `plan-run@1` run view, which holds `yes` or `no`; the `pr.publishAfterRun` project setting when it returns `yes` or `no`, and last one question. It SHALL record the answer in `plan-run@1`. A `--publish` value that differs from the recorded answer SHALL replace it, and the closing report SHALL say so. The question SHALL be asked through Claude Code's `AskUserQuestion` or opencode's `question` with the same text and options, SHALL name the change, the current branch, and its remote, SHALL state that a new request is created as a draft and an open request keeps its draft or ready state, and SHALL offer `Publish draft plan` (`yes`) and `Do not publish` (`no`); a cancelled question SHALL count as `no`. On a detached HEAD the coordinator SHALL ask nothing, record no answer, and say in the closing report that nothing is published because HEAD is detached. The answer SHALL be the held confirmation for exactly the plan-document commit, the non-force push of the branch, and the creation or update of its request.

#### Scenario: Run ending at its input checks asks nothing

- **WHEN** `/sai-plan` ends because its block file does not verify or its change cannot be resolved
- **THEN** no publication question is asked and no answer is recorded

#### Scenario: The argument wins

- **WHEN** `/sai-plan` is invoked with `--publish no` in a project whose `pr.publishAfterRun` is `yes`
- **THEN** the answer is `no`, it is recorded in `plan-run@1`, and no question is asked

#### Scenario: A resumed run reuses its recorded answer

- **WHEN** an interrupted run that recorded `yes` resumes without a `--publish` argument
- **THEN** the run reuses `yes` and asks nothing

#### Scenario: The setting answers the question

- **WHEN** no `--publish` argument and no recorded answer exist and `pr.publishAfterRun` returns `yes`
- **THEN** the answer is `yes`, the setting's warnings are printed verbatim, and no question is asked

#### Scenario: Ask, absent, or invalid setting leads to the question

- **WHEN** no `--publish` argument and no recorded answer exist and `pr.publishAfterRun` is `ask`, absent, or invalid
- **THEN** the coordinator asks the question that names the branch and its remote

#### Scenario: Detached HEAD

- **WHEN** the answer would come from the question and HEAD is detached
- **THEN** no question is asked, no answer is recorded, and the closing report says that nothing is published because HEAD is detached

#### Scenario: Start-up questions come before the publication question

- **WHEN** `/sai-plan <url>` imports the issue and the publication answer must be asked
- **THEN** the branch and assignment questions of Start step 5 are asked first, and the publication question names the branch that the branch answer produced

### Requirement: /sai-plan accepts a --publish argument

`/sai-plan` SHALL take `--publish` out of its invocation, in the separate form and in the attached `--publish=<value>` form, and keep it as the first source of the publication answer. It SHALL consume a value only when that value is exactly `yes`, `no`, or `draft`. A bare `--publish` SHALL equal `yes` at the end of the arguments, before another option, or, while the input is still missing, before the word that becomes the input, which it SHALL leave in place; any other next word after the input is complete SHALL end the run as an invalid value. `draft` SHALL normalize to `yes`. A `--publish` that the user's feedback only mentions in prose SHALL NOT answer the question. A value other than `yes`, `no`, or `draft`, or a second `--publish`, SHALL end the run before anything is written with `Cannot start /sai-plan: --publish takes yes, no or draft.`. The Claude Code wrapper's argument hint SHALL name `[--publish [yes|no|draft]]`.

#### Scenario: Invalid publish value

- **WHEN** `/sai-plan my-change --publish maybe` is invoked
- **THEN** the run ends before anything is written and prints `Cannot start /sai-plan: --publish takes yes, no or draft.`

### Requirement: /sai-plan publishes unattended after a successful run with a yes answer

When both segments completed and the answer is `yes`, `/sai-plan` SHALL publish after the last local commit of the run, the telemetry commit included, and before its closing line, by following `sai/commands/plan/publication.md`, which SHALL ask nothing. It SHALL print a one-paragraph outcome: the verified request URL, or the reason nothing was published. A publication that fails or is skipped SHALL NOT stop the run or change its outcome, and no step SHALL be retried with force. With the answer `no`, without an answer, or when a segment failed, was stopped, or ended on an unanswered escalation, nothing SHALL be published and nothing SHALL be asked. Standalone `/sai-1-spec` and `/sai-2-design` SHALL ask no publication question. When Explore's Plan - Unattended route follows this coordinator, Explore SHALL hand over the publication answer of its crystallized set as `--publish yes|no`, and the coordinator SHALL ask no publication question inside that route.

#### Scenario: Yes answer publishes at the end

- **WHEN** a run with the answer `yes` completes both segments
- **THEN** the coordinator publishes after its last local commit and before the closing line, asks nothing, and prints the publication outcome

#### Scenario: No answer leaves the branch untouched

- **WHEN** a run with the answer `no` completes
- **THEN** the branch and the remote stay untouched and no publication question is asked at the end

#### Scenario: Failed run publishes nothing

- **WHEN** a segment fails, is stopped, or ends on an unanswered escalation in a run whose answer is `yes`
- **THEN** nothing is published

#### Scenario: Skipped publication keeps the run completed

- **WHEN** publication is skipped because the branch is the default branch, the provider or remote is missing, authentication fails, or the push is rejected
- **THEN** the closing report gives the reason, planning stays completed, and nothing is retried with force
