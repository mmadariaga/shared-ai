# plan-command Specification

## Purpose
The `/sai-plan` command produces the full plan of a change in one run by chaining its internal spec and design segments.

## Requirements

### Requirement: /sai-plan chains the spec and design segments in one session

`/sai-plan` SHALL follow `sai/commands/spec/coordinator.md` and then `sai/commands/design/coordinator.md` as segments in one session, and then its plan stage, in the shape `/sai-build` uses for implement and review, without loading `composition.md` or `command-runner.md`. It SHALL accept a pasted change document, a `--document-file <path> --document-hash <sha256>` reference, a backlog issue URL, or the name of a change, the last three optionally followed by the user's feedback inline or on the following lines, plus the optional `--publish [yes|no|draft]`, which answers its publication question (a bare `--publish` is `yes`, and `draft` is normalized to `yes` because the plan's request is always a draft). No wrapper SHALL be entered again and no approval SHALL be asked between segments or after the publication answer. Each segment SHALL hand off the artifacts it wrote, its accepted report data, and the verified research references, and Plan SHALL pass each segment card its own inputs without restating the other segment's work. Invoking `/sai-plan` SHALL approve the specs. The Claude Code wrapper `commands/claude/sai-plan.md` and the opencode wrapper `commands/opencode/sai-plan.md` SHALL load the harness `fetch` skill and `sai/commands/plan/coordinator.md` directly, with no boot adapter and no `command-bootstrap.md`.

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

When the spec segment fails, is stopped, or ends on an escalation the user did not resolve, `/sai-plan` SHALL end without starting the design segment and without a closing line. Pending findings SHALL NOT stop a segment that otherwise completed: following the approved decisions, the plan stage's expert pass owns the whole-plan review and reports its open findings. A change left with specs and no design SHALL continue with another `/sai-plan {name}`.

#### Scenario: a stopped spec segment does not start design

- **WHEN** the spec segment of a `/sai-plan` run ends stopped
- **THEN** the design segment does not start and the run ends with the spec outcome and no closing line

#### Scenario: pending spec observations do not stop design

- **WHEN** the spec segment completes with scope observations or pending notices
- **THEN** the design segment starts and Plan carries those items into its one closing report

### Requirement: /sai-plan closes with one concise report

On successful planning, `/sai-plan` SHALL present one concise consolidated plan report carrying artifacts changed or unchanged, verification and expected RED status, the expert outcome, local commits, and material assumptions, warnings, skips, scope observations, research notices, unresolved findings, publication outcome and cleanup residue as applicable. It SHALL consume the segment outcomes, final proof, and expert findings before cleanup. A completed run with `yes` and held exact-target authorization SHALL attempt publication before cleanup. The report SHALL end with exactly: ``Plan done in openspec/changes/{name}/. Review it and run `/sai-build {name}` in a new chat when ready.`` The command SHALL stop before implementation.

#### Scenario: a completed plan prints one report and the closing line

- **WHEN** both segments of a `/sai-plan` run complete
- **THEN** Plan prints one consolidated report, then the `Plan done in openspec/changes/{name}/.` line naming `/sai-build {name}`, any publication of a `yes` answer has already run, the run session is closed, and no implementation is dispatched

#### Scenario: a failed run prints no closing line

- **WHEN** a run fails, is stopped, or ends on an unanswered escalation
- **THEN** Plan prints the outcome and blockers it holds, no Build hint, and no closing line, and publishes nothing

### Requirement: Plan does not accept fast-track or supervised

`/sai-plan` SHALL NOT take `--fast-track` or `--supervised` out of its invocation: each token SHALL fall under the command's ordinary argument rules, activate nothing, and print no fast-track banner.

#### Scenario: fast-track does not activate a mode

- **WHEN** `/sai-plan {name} --fast-track` is invoked
- **THEN** no `> FAST-TRACK MODE ACTIVE` banner is printed and no fast-track behavior is enabled

### Requirement: /sai-plan resolves its publication answer at the start of the run

`/sai-plan` SHALL load `sai/policies/publication-answer.md` in its publication answer section and resolve the answer once in the Start round after the spec segment's document validation, before its first worker is created. It SHALL supply its parsed `--publish` value (bare `--publish` is `yes`, and `draft` is normalized to `yes`), the `publication` field of the `plan-run@1` run view, the allowed values `yes` and `no`, and the wording and options of its question. It SHALL record the resolved answer in `plan-run@1` before dispatch. The question SHALL name the change, SHALL state that a new request is created as a draft and an open request keeps its draft or ready state, and SHALL offer `Publish draft plan` (`yes`) and `Do not publish` (`no`). The answer SHALL be the held confirmation for exactly the plan-document commit, the non-force push of the branch, and the creation or update of its request. Invocation SHALL continue to authorize ordinary local planning commits independently of the publication answer.

#### Scenario: Run ending at its input checks asks nothing

- **WHEN** `/sai-plan` ends because its block file does not verify or its change cannot be resolved
- **THEN** no publication question is asked and no answer is recorded

#### Scenario: The argument wins

- **WHEN** `/sai-plan` is invoked with `--publish no` in a project whose `pr.publishAfterRun` is `yes`
- **THEN** the answer is `no`, it is recorded in `plan-run@1`, and no publication question is asked

#### Scenario: A resumed run reuses its recorded answer

- **WHEN** an interrupted run that recorded `yes` resumes without a `--publish` argument
- **THEN** the run reuses `yes` without repeating the publication question

#### Scenario: The setting answers the question

- **WHEN** no `--publish` argument and no recorded answer exist and `pr.publishAfterRun` returns `yes`
- **THEN** the answer is `yes`, the setting's warnings are printed verbatim, and no publication question is asked

#### Scenario: Ask, absent, or invalid setting leads to the question

- **WHEN** no `--publish` argument and no recorded answer exist and `pr.publishAfterRun` is `ask`, absent, or invalid
- **THEN** the coordinator asks the question that names the branch and its remote

#### Scenario: Detached HEAD

- **WHEN** the answer would come from the question and HEAD is detached
- **THEN** no publication question is asked, no answer is recorded, and the closing report says that nothing is published because HEAD is detached

#### Scenario: Start-up questions come before the publication question

- **WHEN** `/sai-plan <url>` imports the issue and the publication answer must be asked
- **THEN** the eligible branch and assignment questions precede publication in the same round, and publication names both possible sources when a branch is offered

### Requirement: /sai-plan accepts a --publish argument

`/sai-plan` SHALL take `--publish` out of its invocation, in the separate form and in the attached `--publish=<value>` form, and keep it as the first source of the publication answer. It SHALL consume a value only when that value is exactly `yes`, `no`, or `draft`. A bare `--publish` SHALL equal `yes` at the end of the arguments, before another option, or, while the input is still missing, before the word that becomes the input, which it SHALL leave in place; any other next word after the input is complete SHALL end the run as an invalid value. `draft` SHALL normalize to `yes`. A `--publish` that the user's feedback only mentions in prose SHALL NOT answer the question. A value other than `yes`, `no`, or `draft`, or a second `--publish`, SHALL end the run before anything is written with `Cannot start /sai-plan: --publish takes yes, no or draft.`. The Claude Code wrapper's argument hint SHALL name `[--publish [yes|no|draft]]`.

#### Scenario: Invalid publish value

- **WHEN** `/sai-plan my-change --publish maybe` is invoked
- **THEN** the run ends before anything is written and prints `Cannot start /sai-plan: --publish takes yes, no or draft.`

### Requirement: /sai-plan publishes unattended after a successful run with a yes answer

When both segments completed and the answer is `yes`, `/sai-plan` SHALL publish after the last local commit of the run, the telemetry commit included, and before its closing line, by following `sai/commands/plan/publication.md`, which SHALL ask nothing. It SHALL print a one-paragraph outcome: the verified request URL, or the reason nothing was published. A publication that fails or is skipped SHALL NOT stop the run or change its outcome, and no step SHALL be retried with force. With the answer `no`, without an answer, or when the run failed, was stopped, or ended on an unanswered escalation, nothing SHALL be published and nothing SHALL be asked. Plan SHALL record change telemetry before publication and cleanup, SHALL close the run through the `sai-state plan-close` tool after publication, and SHALL print its closing report after that close. The spec and design segments SHALL resolve no publication answer of their own.

#### Scenario: Yes answer publishes at the end

- **WHEN** a run with the answer `yes` completes both segments
- **THEN** the coordinator publishes after its last local commit and before the closing line, asks nothing, and prints the publication outcome

#### Scenario: No answer skips publication

- **WHEN** a run with the answer `no` completes
- **THEN** ordinary local planning commits remain authorized, no publication commit or remote write is made, and no publication question is asked at the end

#### Scenario: Failed run publishes nothing

- **WHEN** a segment fails, is stopped, or ends on an unanswered escalation in a run whose answer is `yes`
- **THEN** nothing is published

#### Scenario: Skipped publication keeps the run completed

- **WHEN** publication is skipped because the branch is the default branch, the provider or remote is missing, authentication fails, or the push is rejected
- **THEN** the closing report gives the reason, planning stays completed, and nothing is retried with force

### Requirement: The /sai-plan wrapper description names its expected input

The `/sai-plan` wrapper description SHALL name a change document crystallized by `/sai-explore`, or its published issue, as the expected input, and SHALL keep every accepted `/sai-plan` input form: a document, a change name, and an issue URL. The description SHALL NOT remove or weaken any accepted input form.

#### Scenario: The wrapper description states the expected input

- **WHEN** the `/sai-plan` wrapper description is read
- **THEN** it names a change document crystallized by `/sai-explore`, or its published issue, as the expected input, and it still lists the change name form
