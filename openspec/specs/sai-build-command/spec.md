# sai-build-command Specification

## Purpose
Provide a routed implement-then-apply composition command for one OpenSpec change.

## Requirements

### Requirement: Build takes one option grammar from the invocation tool

The `/sai-build` entry grammar SHALL be the one `sai/tools/invocation.js build` declares in its help: `--publish`, `--expert`, `--parent-branch`, and at most one kebab-case change name. The coordinator SHALL forward the external words once, in order and safely quoted, and SHALL add no build-local flag parsing, no synthetic option, and no second parser. An unknown flag or an extra word SHALL be refused by the tool before anything is written.

#### Scenario: An unknown flag is refused

- **WHEN** `/sai-build --fast-track oauth2-auth` is invoked
- **THEN** the entry verdict answers `ok: false` with the tool's message and the run writes nothing

### Requirement: Successful implement transitions immediately

A completed implementation segment SHALL communicate its outcome, then activate the next stage or, when no stage runs, the final verification immediately, without printing standalone implement completion text or an intermediate approval gate.

#### Scenario: No intermediate gate
- **WHEN** implement completes successfully under build
- **THEN** the next stage or the final verification activates immediately and no standalone `Implement done.` line is printed

### Requirement: Phase-one failure blocks apply

A blocked, stopped, or failed segment SHALL end the run without starting any later segment or stage, print its report, and print no closing line. The supervisor SHALL report the observed partial work and commits and the reason for the stop in that one report, and SHALL invent no finding and no success line. Build SHALL print no closing line for a run that did not complete.

#### Scenario: Failed implement stops build
- **WHEN** the first implementation segment returns failed
- **THEN** build prints the segment's report, starts no expert or review stage, and prints no closing line

#### Scenario: Interrupted Build closes without success
- **WHEN** an interruption actually ends Build before its final verification completes
- **THEN** the supervisor identifies the interruption and the observed remaining work and commits in its report without a success line or invented findings

### Requirement: Build is a routed composition coordinator with expert and review stages

The `/sai-build` command SHALL use one ordinary routed coordinator card and the shared chained composition contract. Its implementation segment (`/sai-3-implement`) SHALL run at position 0, followed by the expert stage and the review stage of `build-expert-stages` and then the final verification. It SHALL not use explore supervision, conversation-held dispatch state, a new orchestration primitive, or a build-only design approval gate.

#### Scenario: Build card declares implement then the stages

- **WHEN** the `/sai-build` coordinator card is read
- **THEN** its segments are `/sai-3-implement`, followed by the expert stage and the review stage, and none of them is an apply segment

### Requirement: Build runs no review coordinator and no fix segment

The review coordinator (`/sai-4-review`) SHALL NOT run inside `/sai-build`, and no implementation segment SHALL run after the review stage.

#### Scenario: Build card declares implement, expert, review, then verification

- **WHEN** `/sai-build` starts
- **THEN** the build coordinator executes implementation, then the expert stage, then the review stage, then the final verification, and runs no separate fix segment

### Requirement: Re-entry resumes at the implementation segment

Re-entry after interruption or partial fixing SHALL start at the implementation segment again, and that segment's Resuming section SHALL decide the outcome. Build SHALL never resume a later segment or stage directly and SHALL NOT restate implement's resume classifications. The implementation segment SHALL resume at the first unchecked task.

#### Scenario: Completed re-entry continues into the stages
- **WHEN** the implementation segment of a re-run over a partly implemented change ends completed
- **THEN** build continues with the expert and review stages, or with the final verification when the expert agent answer is `no`

#### Scenario: Incomplete re-entry blocks later work
- **WHEN** the implementation segment of a re-run ends failed or blocked
- **THEN** no later segment or stage starts, and build prints the segment's report without `Build done.`

#### Scenario: Completed re-entry reaches the review stage
- **WHEN** the implementation segment of a re-run over a partly implemented change ends completed
- **THEN** build continues with the expert and review stages

#### Scenario: Blocked re-entry stops the run
- **WHEN** the implementation segment of a re-run ends blocked because an escalation is unresolved
- **THEN** no later segment or stage starts

### Requirement: Build keeps the implement stops and worker isolation

Build SHALL preserve the implementation segment's escalation stops, its three-attempt obstacle budgets, RED blindness to GREEN, and GREEN's test-file prohibition. It SHALL dispatch only the existing RED and GREEN workers, the review worker in build patch mode, and the expert worker, and SHALL add no build worker or matrix entry.

#### Scenario: Non-removable stop prevents completion
- **WHEN** a segment reaches a retained stop
- **THEN** build ends without successful final completion and checkbox state remains the recovery record

### Requirement: Build delegates exhausted-obstacle recovery to implement

When an obstacle of an implementation segment exhausts its three attempts, the implement coordinator SHALL escalate through the native picker before marking, committing, or advancing; build SHALL NOT present a second choice, restart a segment, or mint a second retry grant.

#### Scenario: Build adds no second escalation
- **WHEN** the implementation segment reaches an exhausted obstacle budget during Build
- **THEN** the implement coordinator presents the escalation picker while Build adds no second prompt, grant, or restart

#### Scenario: Build delegates exhausted-obstacle recovery to implement
- **WHEN** the implementation segment reaches an exhausted obstacle budget during Build
- **THEN** the implement coordinator presents the escalation picker while Build adds no second prompt, grant, or restart

#### Scenario: Authorized Build retry resumes only the blocked step
- **WHEN** the user answers `continue` to the implement escalation inside Build
- **THEN** only the blocked step resumes with its obstacle counter reset, and the completed steps and earlier attempt history are retained

#### Scenario: Authorized continue resumes only the blocked step
- **WHEN** the user answers `continue` to the implement escalation inside Build
- **THEN** the implementation segment resumes only the blocked step with that obstacle's counter reset, and retains the completed steps and earlier attempt history

### Requirement: Build final navigation closes the run

When the run completes, build SHALL print the report of each segment and stage that ran, or that no stage ran when the expert agent answer is `no`, then the archive hint, and end with exactly `Build done.`. It SHALL run no audit, SHALL print no recommended audits block, and SHALL NOT chain another segment. The resolved change name SHALL replace `{name}` wherever it appears.

#### Scenario: Successful build closes after the stages

- **WHEN** every segment and stage that ran completes and the final verification passes
- **THEN** build prints the stage reports and the archive hint, and the run ends with `Build done.`

#### Scenario: Successful build closes with Build done

- **WHEN** the run completes with its final commit
- **THEN** build prints the stage reports and the archive hint, and ends with `Build done.`

#### Scenario: Completion prints no audit block

- **WHEN** build prints its successful final completion message
- **THEN** it prints no recommended audits block and runs no audit

#### Scenario: Successful close runs no audit

- **WHEN** build prints its successful close
- **THEN** it prints no audit suggestion and runs no audit

#### Scenario: No-stage close reports that no stage ran

- **WHEN** the expert agent answer is `no` and no stage runs
- **THEN** the close prints that no stage ran, and the archive hint follows only the final commit

### Requirement: Build close names the archive push value

Before `Build done.`, a run that completed with its final commit SHALL print the next command for a new chat: `/sai-archive {name} --push yes` when the publication answer is `yes` or `draft` and the publication step confirmed the push of this branch, and `/sai-archive {name} --push no` otherwise.

#### Scenario: Completed close names the archive push value

- **WHEN** a completed build with its final commit holds the answer `yes` or `draft` and the publication step confirmed the push
- **THEN** the close prints `/sai-archive {name} --push yes` before `Build done.`

#### Scenario: An unconfirmed push names --push no

- **WHEN** a completed build with its final commit holds the answer `no`, skipped its publication, or did not confirm its push
- **THEN** the close prints `/sai-archive {name} --push no`

#### Scenario: A build with no open disagreement names the archive command

- **WHEN** a completed build has no stage disagreement left open after its last round
- **THEN** the close prints the archive hint before `Build done.`

### Requirement: A stopped build prints no archive hint

A run whose final verification still failed after the expert's last round SHALL print its stopped closing report instead, and SHALL print neither the archive hint nor `Build done.`.

#### Scenario: No successful final completion transition

- **WHEN** build stops without completing its final verification
- **THEN** build does not print `Build done.` and uses the stopped-run guidance of its coordinator

#### Scenario: A failed final verification prints no archive hint

- **WHEN** the final verification still fails after the expert's last round
- **THEN** the close prints the stopped closing report that names the temporary commits and the retry instruction, with no archive hint and no `Build done.`

### Requirement: Build resolves one change and its entry verdict before the run opens

`/sai-build` SHALL run `sai/tools/invocation.js build --cwd <project-root> -- <arguments>` once. The tool SHALL validate the explicit name or select the sole non-archive change directory with `tasks.md`, validate its name and check plan startability before returning `ok: true`. Build SHALL reuse the resolved name downstream.

#### Scenario: A refused entry writes nothing

- **WHEN** `/sai-build` names an earlier-format plan, an empty plan, or more than one change
- **THEN** the run prints the tool's `message` and ends before any state read, question, write, or worker dispatch

#### Scenario: An unknown option is refused by name

- **WHEN** `/sai-build` receives a word that starts with `--` and is not `--publish`, `--expert`, or `--parent-branch`, before or after a change name
- **THEN** the run ends with `Cannot start /sai-build: unknown option <word>.`, naming the first such word, before any change is selected, state is read, a question is asked, anything is written, or a worker is dispatched

#### Scenario: Segment 1 receives one resolved name

- **WHEN** the entry verdict answers `ok: true` with `change_name` `{name}`
- **THEN** segment 1 receives `{name}` as a same-session value, and it is not re-entered through a wrapper

#### Scenario: One identity and one branch reach segment 1
- **WHEN** `/sai-build` runs with a change name and `--parent-branch feature/x`
- **THEN** segment 1 is invoked once with `{name}` and `parent_branch` `feature/x` as same-session values, and no option string or wrapper is used again

### Requirement: Build loads Implement after ownership and answers

After an accepted entry verdict, Build SHALL inspect ownership, then resolve publication and expert answers. It SHALL load Implement only when proceeding, supplying the inspected session's id. Implement SHALL open or recover the run with that id before Build records its answers.

#### Scenario: An accepted plan is stopped at ownership

- **WHEN** the accepted change has an interrupted Deep Review and the user stops rather than discards it
- **THEN** Build loads no Implement instructions or execution dependencies and leaves the interrupted run in place

#### Scenario: Build proceeds with a held session

- **WHEN** ownership and both answer policies let Build proceed
- **THEN** Build loads the Implement segment, opens or recovers its run without spawning another session, and records the applicable answers before implementation work
