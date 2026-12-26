# start-question-round Specification

## Purpose

TBD - created by archiving change batch-start-questions. Update Purpose after archive.

## Requirements

### Requirement: One Start round asks every pending start-up question

After any applicable `blocker-start-gate` permits the start, `/sai-plan` and `/sai-direct-build` SHALL ask their pending start-up questions in a single Start round: branch, branch base and type, issue assignment, expert agent answer, and publication answer. The blocker decision SHALL precede and remain separate from this round.

#### Scenario: Pending questions are asked together
- **WHEN** a new change starts with validated input, any applicable blocker gate permits the start and more than one start-up question is unanswered
- **THEN** the run shows one round that carries every unanswered question and applies no answer until every answer is in

### Requirement: The round runs after input validation and writes nothing before it

The Start round SHALL run after the input is validated. Before the round, the coordinator SHALL gather what the questions need without writing to the repository or the issue.

#### Scenario: Invalid input asks nothing
- **WHEN** input validation fails
- **THEN** the run ends without showing the round and without writing in the repository

### Requirement: The round carries only unanswered questions

The Start round SHALL omit each question that a flag, a project setting, or a recorded answer already settles, and SHALL NOT be shown when no question remains.

#### Scenario: Every question is settled
- **WHEN** a flag, a project setting, or a recorded answer settles every start-up question
- **THEN** the run shows no round and continues directly

### Requirement: A cancelled or missing answer counts as its negative option

Each answer SHALL authorize only its own action. A cancelled, missing, or impossible-to-present question SHALL count as its negative option. The only exception is an impossible-to-present `/sai-direct-build` expert question, which SHALL stop the run before any branch or issue change.

#### Scenario: Expert question cannot be presented
- **WHEN** a pending expert question cannot be delivered
- **THEN** Direct Build stops before applying any answers, while Plan uses `no`

#### Scenario: Cancelled publication question
- **WHEN** the user cancels the publication question in the round
- **THEN** the run applies the `no` publication answer and publishes nothing

### Requirement: Answers apply in a fixed order after the round

After the round completes, the run SHALL apply the branch answer first, then the publication authorization, then the assignment answer, and then keep the expert agent answer for the run. No step SHALL run before the round is complete.

#### Scenario: Failed branch creation stops the run
- **WHEN** the user answers `yes` to the branch question and the branch creation fails
- **THEN** the run shows the error and stops, creates no agent, assigns no issue, and publishes nothing

#### Scenario: Six pending questions
- **WHEN** all six questions are pending on Claude Code or opencode
- **THEN** consecutive picker calls form one round and no action starts until the last reply

### Requirement: A resumed run does not repeat recorded answers

A resumed `/sai-plan` run SHALL ask a pending escalation first and separately, SHALL NOT repeat recorded answers of the Start round, and SHALL apply a recorded but unapplied branch or assignment answer without asking again.

#### Scenario: Resumed run with a recorded branch answer
- **WHEN** a run resumes and its branch answer was recorded but not applied before the interruption
- **THEN** the run applies the branch answer without showing the branch question again
