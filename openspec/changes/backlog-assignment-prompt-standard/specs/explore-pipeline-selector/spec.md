## MODIFIED Requirements

### Requirement: Direct Build automatic chain stays open across an assignment question

For the full Direct Build route, Step 1 SHALL complete `sai/commands/explore/steps/backlog-assignment.md` for each slice before technical dispatch, including `auto_continue`. A matching held answer SHALL apply without a question. Step 1 SHALL keep the chain open while waiting for answers and through retries, dispatching only after verification, explicit Skip or resolution as unlinked. Stop or a declined, absent, cancelled or ambiguous answer SHALL end the chain without dispatch.

#### Scenario: Automatic slice with a matching set-level answer

- **WHEN** a slice starts through `auto_continue` and the set-level assignment answer applies without conflict
- **THEN** Step 1 applies it without a question and dispatches the implementer

#### Scenario: Assignment question during the chain

- **WHEN** the step asks its assignment question for a slice started through `auto_continue` and the user chooses Skip
- **THEN** Step 1 waits for the answer and then continues that slice and the remaining chain

#### Scenario: Stop after a failed assignment

- **WHEN** an assignment fails for a chained slice and the user answers Stop
- **THEN** the chain ends
