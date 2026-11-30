# budget-policy-lazy-loading Specification

## Purpose

Defer the budget-agent dispatch policies and the explorer startup rules to the moment of delegation, so a command that loads the `budget` skill pays no policy cost before its first dispatch.

## Requirements

### Requirement: Budget bindings load dispatch policies lazily
Each budget skill file under `skills/claude/` and `skills/opencode/` SHALL fetch `opencode-dispatch.md`, `worker-report-transport.md`, `cache-warming.md`, and `worker-lifecycle.md` only through conditional `Fetch?` directives, taken before dispatching, continuing, or disposing that agent and only when the policy is not already in context. Each binding SHALL keep its subagent name, dispatch mode, and spawn-prompt text unconditionally loaded.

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

### Requirement: Explorer startup rules load at the first explorer dispatch
`sai/commands/explore/body.md` SHALL load the explorer two-phase startup rules through a conditional fetch of `sai/commands/explore/steps/explorer-dispatch.md` before the first pre-crystallization budget-explorer dispatch, and SHALL NOT restate those rules.

#### Scenario: Card defers the startup rules
- **WHEN** `sai/commands/explore/body.md` is read
- **THEN** it names the step file and restates no two-phase startup rule

#### Scenario: First explorer dispatch loads the rules
- **WHEN** the main session is about to dispatch its first pre-crystallization budget explorer
- **THEN** it fetches `sai/commands/explore/steps/explorer-dispatch.md`
