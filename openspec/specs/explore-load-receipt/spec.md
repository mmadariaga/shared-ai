# explore-load-receipt Specification

## Purpose
TBD - created by archiving change explore-load-receipt. Update Purpose after archive.

## Requirements

### Requirement: Explore load ends with a load receipt

The `/sai-explore` load SHALL be the sequence of reads and calls of the command, from the wrapper through `sai-state spawn`, and SHALL end with a load receipt. The load receipt SHALL be the `id` returned by `sai-state spawn`. Only that tool output SHALL count as the receipt, and only when it was produced after the most recent `/sai-explore` invocation in the chat; a receipt produced before the latest invocation SHALL NOT count. `sai/commands/explore/body.md` SHALL hold this rule in a `## Load receipt` section, its single source.

#### Scenario: Receipt from the latest invocation counts

- **WHEN** `sai-state spawn` returned an id after the most recent `/sai-explore` invocation in the chat
- **THEN** the load receipt is present and the explore turn handles its message

#### Scenario: Receipt from an earlier invocation does not count

- **WHEN** the only spawn id in the chat was produced before the most recent `/sai-explore` invocation
- **THEN** the load receipt is treated as missing

### Requirement: Every explore turn checks the load receipt

Every turn after a `/sai-explore` invocation SHALL start by reading the exploration's state, then looking for the load receipt. A paused or closed exploration SHALL NOT be an explore turn: it SHALL run no recovery load and apply no explore contract, and the load receipt left in the chat SHALL NOT reopen it. The state SHALL be the `run.exploration` of the latest `explore-idea@1` response in the chat; when the chat holds none, the turn SHALL run `sai-state spawn` with the stable key and emit `intent=status` to `explore-idea@1` to read it before any recovery load. With the exploration active, the turn SHALL look for the load receipt. With the receipt present, the turn SHALL handle its message. With the receipt missing, including after an interrupted load, a compaction that removed the receipt, or a stale cached wrapper, the turn SHALL first complete the load (the instruction loads and `sai-state spawn`, with the invocation's arguments) and then handle its message. A recovery load, meaning a turn that is not an invocation, lacks the load receipt, and completes the load before answering, SHALL run `sai-state spawn` without `--reset` and SHALL NOT reset any explore machine. It SHALL keep the current stage, the agreed lists, and the slice inventory, because `sai-state spawn` with the same key returns the existing session.

#### Scenario: Missing receipt triggers a recovery load

- **WHEN** an explore turn starts and no load receipt from the latest invocation exists
- **THEN** the turn completes the load first and only then handles the turn's message

#### Scenario: Recovery load keeps progression state

- **WHEN** a recovery load runs within the same invocation after stage progress, agreed lists, or a slice inventory were recorded
- **THEN** the load runs `sai-state spawn` without `--reset`, no machine reset runs, and the current stage, the agreed lists, and the slice inventory are kept

#### Scenario: A paused or closed exploration is not reopened

- **WHEN** a turn starts after the exploration was paused or closed, including after a context compaction that removed the latest response
- **THEN** the turn reads `run.exploration` (through a `status` emit when the chat holds none), runs no recovery load, and applies no explore contract

### Requirement: Spawn failure stops the load

When `sai-state spawn` fails during the load, the load SHALL stop with the store error visible, because nothing of explore can run without the `id`, and the next explore turn SHALL retry the load through the turn check.

#### Scenario: Spawn failure is retried on the next turn

- **WHEN** `sai-state spawn` fails during the load
- **THEN** the load stops with the store error visible and the next explore turn retries the load through the receipt check

### Requirement: Explore wrappers carry a receipt pointer only

The canonical wrapper sources `commands/claude/sai-explore.md` and `commands/opencode/sai-explore.md` SHALL each carry one context-pointer line placed first after the frontmatter, leading with `Receipt:` and pointing to `@sai/commands/explore/body.md § Load receipt`. The wrappers SHALL NOT restate the receipt rule; the rule text SHALL live only in `body.md`. The installed Claude Code and opencode `sai-explore` wrappers SHALL carry the same pointer line.

#### Scenario: Pointer leads the wrapper body

- **WHEN** either wrapper source is read
- **THEN** the first line after the closing frontmatter delimiter starts with `Receipt:` and names `@sai/commands/explore/body.md § Load receipt`, and the wrapper contains no deferred-message rule text

#### Scenario: Installed wrappers keep the pointer

- **WHEN** the Claude Code or opencode installer projects `sai-explore.md`
- **THEN** the installed wrapper contains a line starting with `Receipt:` that names `@sai/commands/explore/body.md § Load receipt`

### Requirement: An invocation resets both explore machines

On an invocation turn, meaning a user message that runs `/sai-explore`, the load in `sai/commands/explore/body.md` SHALL run one call, `sai-state spawn --key <stable-key> --reset explore-idea@1 --reset explore-slice@1 --reset direct-build-run@1`, which opens or reuses the session and resets the three machines in the same write. The invocation SHALL start from the initial stage, empty agreed lists, no slice inventory, and no stored Direct Build run state, even when the chat holds the load receipt of an earlier invocation.

#### Scenario: Second invocation starts fresh

- **WHEN** the user runs `/sai-explore` again in a chat whose earlier invocation recorded stage progress, agreed lists, a slice inventory, or a Direct Build run state
- **THEN** the load runs one `sai-state spawn` call with `--reset explore-idea@1 --reset explore-slice@1 --reset direct-build-run@1`, and the new invocation starts at the initial stage with empty lists, no slice inventory, and no Direct Build run state
