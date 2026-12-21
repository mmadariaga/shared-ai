# subagent-wake-resumption Specification

## Purpose

TBD - created by archiving change subagent-receives-cache-warming-wake. Update Purpose after archive.

## Requirements

### Requirement: Subagent resumes a pending put on a cache-warming wake

On disposal, `gone`, a malformed wake or any subsequent wake, a subagent SHALL reply only with `cache warming stopped` and arm nothing. This takes precedence over both wake branches below.

On a valid `continue` or `finished` wake outside stop conditions, the subagent SHALL resume the task in the same turn and follow normal report submission and closing rules if a `put` is pending. A `put` is pending only if required by the task, unsent and not already known to have a closed coordinator wait. The worker SHALL use existing context without querying the coordinator. `finished` ends that wait, not the task.

#### Scenario: Stop overrides pending work

- **WHEN** a worker with an unsent report receives a malformed wake or a wake after disposal or `gone`
- **THEN** it replies only with `cache warming stopped`, without resuming work or re-arming

#### Scenario: Wake arrives while a put is pending

- **WHEN** a subagent with a pending `put` receives a `continue` or `finished` wake
- **THEN** the subagent resumes its task, sends the `put`, and does not end the turn with the wake literal alone

#### Scenario: Pending put waits for an explorer result

- **WHEN** a subagent with a pending `put` that waits for an explorer result receives a wake
- **THEN** the subagent keeps waiting for that result and sends no partial report

### Requirement: Subagent replies only with the wake literal when no put is pending

On a valid `continue` or `finished` wake outside stop conditions, a subagent with no pending `put` SHALL reply only with `warming context cache up`, perform no task work, send no report and emit no event.

#### Scenario: No report required

- **WHEN** an idle subagent receives a valid wake outside stop conditions
- **THEN** it replies only with the wake literal and starts no work

#### Scenario: Wake arrives after the put was sent

- **WHEN** a subagent that has already sent its `put` receives a wake
- **THEN** the subagent replies only with the wake literal

#### Scenario: Wake arrives after the coordinator closed the wait

- **WHEN** a subagent knows the coordinator closed its wait, even while an unsent report awaits an explorer, and receives a valid wake outside stop conditions
- **THEN** it neither sends nor resends the report and replies only with the wake literal

### Requirement: Warm reminder follows the recorded role

`wait.js` SHALL replace only the subagent clause of the reminder on subagent `warm` results, preserving stop instructions and stating the continuation rule. Both `arm` decisions and all main-session results SHALL retain the existing reminder.

#### Scenario: Initial or resumed wait returns

- **WHEN** a `warm` call returns `continue` or `finished`, including immediate completion
- **THEN** the chain's recorded role selects the subagent reminder only for subagents
