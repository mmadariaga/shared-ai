# budget-policy-lazy-loading Specification

## Purpose

Defer the budget-agent dispatch policies and the explorer startup rules to the moment of delegation, so a command that loads the `budget` skill pays no policy cost before its first dispatch.

## Requirements

### Requirement: Budget bindings load dispatch policies lazily
Each budget skill file under `skills/claude/` and `skills/opencode/` SHALL read § Budget helpers, § Continue, and § Dispose of `subagent-coordinator.md` in path mode before dispatching, continuing, or disposing that agent, only when the policy is not already in context. A Claude Code skill SHALL load `opencode-dispatch.md` only through a conditional `Fetch?` taken when the agent's `open --agent` answers `opencode`. No skill SHALL fetch `cache-warming.md`: the `budget-explorer` and `budget-subagent` skills SHALL send a dispatcher that disposes the agent to read only § The switch in path mode, a worker that dispatches the agent SHALL read nothing of that policy, and the `budget-executor` skills, whose agent never arms, SHALL read none of it. Each binding SHALL keep its subagent name, dispatch mode, and spawn-prompt text unconditionally loaded.

#### Scenario: Skill load starts no dispatch policy
- **WHEN** a command loads a budget skill and does not dispatch that agent
- **THEN** none of the four dispatch policies is fetched for that agent

#### Scenario: First dispatch fetches the chain
- **WHEN** a command dispatches that budget agent for the first time in the conversation
- **THEN** the four dispatch policies are fetched before the dispatch is issued

### Requirement: Agent behavior policies load only from their agent file
The budget skill files SHALL NOT fetch `executor-agent.md`, `budget-agent.md`, or `explore-agent.md`. The matching agent files under `agents/claude/` and `agents/opencode/` SHALL remain their only loaders.

#### Scenario: Budget skill omits the behavior policy
- **WHEN** a budget skill file is read
- **THEN** it carries no fetch of its agent's behavior policy

#### Scenario: Agent file keeps the behavior policy
- **WHEN** the matching agent file is read
- **THEN** it fetches that behavior policy

### Requirement: Explore explorers start without a ready handshake
`/sai-explore` explorers SHALL start without the ready handshake: the creation message SHALL carry the goal and the output contract that the `budget-explorer` skill of each harness defines, and `sai/commands/explore/body.md` SHALL load no explorer startup step file and restate no two-phase startup rule. The card SHALL load only the `budget-explorer` binding at load, and SHALL fetch the `budget-executor` binding conditionally before the first command-runner dispatch of pre-crystallization Explore. Routed workers SHALL start the same way, with their first task in the creation message.

#### Scenario: Card loads only the explorer binding
- **WHEN** `sai/commands/explore/body.md` is read
- **THEN** it fetches `skills/budget-explorer/SKILL.md` unconditionally, fetches `skills/budget-executor/SKILL.md` only through a conditional directive before the first command-runner dispatch, and names no `explorer-dispatch.md` step file

#### Scenario: First explorer dispatch carries the task
- **WHEN** the main session dispatches its first pre-crystallization budget explorer
- **THEN** the creation message carries the goal and the output contract, and no ready-only dispatch precedes it
