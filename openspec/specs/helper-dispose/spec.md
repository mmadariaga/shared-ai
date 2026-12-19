# helper-dispose Specification

## Purpose
Define when a dispatcher disposes the budget helpers it creates and which of them may receive the warming switch.

## Requirements

### Requirement: Helpers are disposed after their result

A one-shot helper's task message SHALL carry no warming switch. The budget executor SHALL never receive the switch and SHALL never arm. A one-shot helper (`budget-subagent`, `budget-executor`) SHALL be disposed by its dispatcher after its result, under `sai/policies/subagent-coordinator.md` § Dispose, whatever the warming setting. A `budget-subagent` that a card continues with further messages SHALL receive the warming switch of `sai/policies/cache-warming.md` at the end of each message only when its dispatcher disposes it (a coordinator or the `/sai-explore` main session); a worker that continues its own subagent SHALL send no switch. No helper result carries a `warming:` line: the executor and task subagent policies (`sai/policies/executor-agent.md`, `sai/policies/budget-agent.md`) SHALL declare none. The budget executor and budget subagent skills on both harnesses SHALL send their dispatcher to `sai/policies/subagent-coordinator.md` § Budget helpers and § Dispose before every dispatch, continuation, and dispose; that policy is the single source of the dispose after the result, and the skills SHALL NOT restate it.

#### Scenario: Executor result read
- **WHEN** a coordinator reads an executor's saved result
- **THEN** the coordinator reads the named result file and disposes the executor after reading it

#### Scenario: Helper of a worker
- **WHEN** a worker that cannot dispose dispatches its own helper
- **THEN** it sends no warming switch, so the helper never arms

#### Scenario: Task subagent disposed without a warm-up
- **WHEN** a coordinator reads the result of a one-shot `budget-subagent`
- **THEN** the coordinator disposes the subagent after its result, and no `warm-up` order exists to send

### Requirement: Helper skills limit the warming switch to a disposing dispatcher

The `budget-explorer` and `budget-subagent` skills of both harnesses (`skills/claude/` and `skills/opencode/`) SHALL state, in § Warming and dispose, that the warming switch is added only by a dispatcher that disposes the helper (a coordinator or the `/sai-explore` main session), and SHALL point to `sai/policies/cache-warming.md` § The switch as the single source of that rule instead of restating it: a disposing dispatcher reads that section in path mode, and a worker that dispatches the helper reads nothing of that policy. The explorer's dispose points (the route end, abandon or stop, and run close) SHALL come from `sai/policies/subagent-coordinator.md` § Budget helpers, which the `budget-explorer` skills send the dispatcher to read, and the route-start dispose from `sai/commands/explore/body.md`, the one dispatcher with routes; besides the § The switch pointer, the skills SHALL keep only that parallel searches start additional explorers. A content test SHALL check the four skills.

#### Scenario: Worker loads the explorer skill
- **WHEN** a spec or design worker loads the `budget-explorer` skill and dispatches an explorer
- **THEN** the skill tells it to add the warming switch only when it disposes the explorer, so the worker sends none

#### Scenario: Skills on both harnesses agree
- **WHEN** the content test reads the four helper skills
- **THEN** each limits the switch to a disposing dispatcher and points to `cache-warming.md` § The switch
