# claude-budget-agent-tunables Specification

## Purpose
Ship the three Claude budget generic agents as managed sources whose `model` and `effort` are user-owned tunables, with the Claude budget skills dispatching through them.

## Requirements

### Requirement: Managed Claude generic agent sources

The repository SHALL provide managed Claude generic agent sources at `agents/claude/budget-explorer.md`, `agents/claude/budget-executor.md`, and `agents/claude/budget-subagent.md`, mirroring the three opencode roles. Each file SHALL declare a `name` matching its basename, a role description that front-loads the agent's role for automatic subagent selection and matches the corresponding opencode agent's description, and a tunable `model` frontmatter line; `effort` is tunable when declared. The source files' frontmatter is the sole authority for shipped seed values. The `budget-explorer` source SHALL additionally declare a capability that reproduces the read-only profile — no file-writing tools; read, search, and web research tools, the codegraph MCP tool, a `Bash` tool the explore policy restricts to research commands, plus `Skill` to execute its fetch bootstrap — so the harness enforces the explorer's read-only guarantee instead of prose. The body of each source SHALL begin with the Claude Code fetch bootstrap preamble of `agent-file-fetch-bootstrap` and ``Fetch `@skills/fetch/SKILL.md` ``, followed by exactly one established Fetch directive targeting the corresponding neutral behavior policy: `budget-explorer.md` SHALL fetch `@sai/policies/explore-agent.md`, `budget-executor.md` SHALL fetch `@sai/policies/executor-agent.md`, and `budget-subagent.md` SHALL fetch `@sai/policies/budget-agent.md`. The bodies SHALL NOT contain hardcoded model tiers, per-spawn model parameters, or harness-specific registration.

#### Scenario: three Claude generic agent sources exist

- **WHEN** the Claude generic agent sources are resolved
- **THEN** `agents/claude/budget-explorer.md`, `agents/claude/budget-executor.md`, and `agents/claude/budget-subagent.md` each exist with `name`, `description`, and `model` frontmatter; any declared `effort` is tunable and a seed without `effort` remains valid

#### Scenario: explorer source is read-only at dispatch

- **WHEN** the `budget-explorer` agent is dispatched
- **THEN** it cannot write files — no write-capable tool is available to it, in any frontmatter form
- **AND** the read-only restriction is harness-enforced rather than only prose in the fetched policy

#### Scenario: each Claude source fetches its matching policy

- **WHEN** the bodies of `agents/claude/budget-explorer.md`, `agents/claude/budget-executor.md`, and `agents/claude/budget-subagent.md` are read
- **THEN** each body begins with the fetch bootstrap preamble and ``Fetch `@skills/fetch/SKILL.md` ``, and then contains one Fetch line targeting the policy of the corresponding role (`explore-agent`, `executor-agent`, or `budget-agent`)
- **AND** no body duplicates the policy content

#### Scenario: budget explorer loads the fetch skill
- **WHEN** the Claude Code `budget-explorer` agent starts and follows its bootstrap preamble
- **THEN** its declared tool set includes `Skill` and it can load the fetch skill before its explorer policy

### Requirement: Claude generic agent projections are tunable-seed managed

The install manifest SHALL declare exactly one projection per Claude generic agent source, each with `destination.class` `agents`, a destination path of `budget-explorer.md`, `budget-executor.md`, or `budget-subagent.md` under the Claude agents directory, `harnesses` limited to `claude`, `strategy` `tunable-seed`, and no tunable-key metadata — the per-harness tunable-keys constant, not per-projection annotations, governs preservation of the destination's `model` and `effort` lines.

#### Scenario: manifest declares the three Claude generic agent projections

- **WHEN** the `projections` array in `sai/install-manifest.json` is read
- **THEN** it contains three entries with `destination.class` `agents`, `harnesses` `["claude"]`, and `strategy` `tunable-seed` whose destination paths are `budget-explorer.md`, `budget-executor.md`, and `budget-subagent.md`

#### Scenario: no Claude generic agent projection carries tunable metadata

- **WHEN** each new Claude generic agent projection rule is inspected
- **THEN** no field on the rule names a tunable key

#### Scenario: pre-existing foreign file at a Claude generic-agent destination

- **WHEN** a file the installer did not create already exists at `~/.claude/agents/budget-explorer.md` (or `budget-executor.md` or `budget-subagent.md`)
- **THEN** the installer overwrites its body and non-tunable frontmatter with the source
- **AND** preserves any `model` and `effort` lines the destination file holds
- **AND** emits a console notice naming the destination path without throwing

### Requirement: Claude budget skills source the model from the agent files

The three Claude budget skills SHALL NOT contain hardcoded model identifiers. `skills/claude/budget-explorer/SKILL.md` SHALL name the `budget-explorer` agent file as the source of the subagent model, `skills/claude/budget-executor/SKILL.md` SHALL name the `budget-executor` agent file, and `skills/claude/budget-subagent/SKILL.md` SHALL name the `budget-subagent` agent file. Agent-file references SHALL mean the resolved agent file under the standard project-local-then-user-global resolution — `.claude/agents/` before `~/.claude/agents/`. The skills SHALL NOT instruct spawns to pass a per-spawn `model:` parameter. Each skill SHALL point to `sai/policies/opencode-dispatch.md` for an agent file that carries `harness: opencode`; an agent that policy routes to opencode runs on the model of the OpenCode agent of the same name.

#### Scenario: no hardcoded model identifier in Claude budget skills

- **WHEN** the three Claude budget skill files are read
- **THEN** neither `haiku` nor `sonnet` (nor any other model identifier) appears as a spawn model instruction
- **AND** each skill names its corresponding agent file as the model's source

#### Scenario: spawns do not pass a per-spawn model

- **WHEN** a caller following a Claude budget skill spawns the budget subagent through the `Agent` tool
- **THEN** the spawn carries no `model:` parameter
- **AND** the subagent runs on the model declared in the corresponding agent file

#### Scenario: agent-file reference resolves project-local first

- **WHEN** a Claude budget skill names its agent file as the model source
- **THEN** the model is read from the project-local `.claude/agents/<name>.md` when one exists
- **AND** otherwise from the user-global `~/.claude/agents/<name>.md`

#### Scenario: opencode-routed budget agent

- **WHEN** the resolved budget agent file carries `harness: opencode` and the route query of `sai/policies/opencode-dispatch.md` answers `opencode`
- **THEN** the agent is created, continued, and disposed through that policy and runs on the model of the OpenCode agent of the same name

### Requirement: Claude explorer synthesis escalation tier retired

The Claude `budget-explorer` skill SHALL NOT declare a second, escalated subagent model tier for multi-step synthesis or cross-file reasoning. Multi-step synthesis and cross-file reasoning SHALL be reserved for the main agent, matching the opencode binding; lookup and research spawns SHALL use the `budget-explorer` agent file's model.

#### Scenario: single model tier for explore spawns

- **WHEN** the `budget-explorer` skill's model guidance is consulted
- **THEN** exactly one subagent model source exists — the `budget-explorer` agent file's `model` frontmatter
- **AND** no escalated subagent model tier is described

#### Scenario: synthesis stays in the main agent

- **WHEN** a research task requires multi-step synthesis or cross-file reasoning
- **THEN** the skill directs that work to the main agent rather than to an escalated subagent spawn

### Requirement: Claude budget skill dispatch literals resolve to the created agent files

Every `subagent_type` literal that names a Claude budget agent SHALL resolve to one of the three agent files this change creates. `skills/claude/budget-explorer/SKILL.md` SHALL dispatch `subagent_type: budget-explorer`, `skills/claude/budget-executor/SKILL.md` SHALL dispatch `subagent_type: budget-executor`, and `skills/claude/budget-subagent/SKILL.md` SHALL dispatch `subagent_type: budget-subagent`. Budget subagent dispatch SHALL NOT use built-in type literals (`Explore`, `General`, `general-purpose`) or any other literal that names no created agent file. The `sai-explore` dispatch literal `Agent(subagent_type: budget-subagent, ...)` in `sai/commands/explore/body.md` SHALL resolve to the created `budget-subagent` agent file.

#### Scenario: skill dispatch literals name the agent files

- **WHEN** the dispatch lines of the three Claude budget skills are read
- **THEN** each names its corresponding created agent file (`budget-explorer`, `budget-executor`, or `budget-subagent`)
- **AND** no built-in type literal or unresolvable literal appears in any budget dispatch line

#### Scenario: sai-explore dispatch resolves to the created agent file

- **WHEN** `sai/commands/explore/body.md` dispatches the budget subagent as `Agent(subagent_type: budget-subagent, ...)`
- **THEN** the literal resolves to the created `budget-subagent` agent file

### Requirement: Claude explorer tool-call caps collapse to a single ceiling

The Claude budget-explorer skill SHALL declare a single tool-call ceiling of 40 calls per execution segment (the spawn and every continuation each get their own 40) and SHALL NOT declare a lookup audit class split. Callers SHALL remain free to tighten the ceiling below 40 for a specific dispatch.

#### Scenario: single ceiling replaces the class split
- **WHEN** the budget-explorer skill tool-call cap guidance is consulted
- **THEN** exactly one ceiling of 40 calls per execution segment is declared with no class split described

#### Scenario: callers may tighten below the ceiling
- **WHEN** a caller declares a stricter cap for a specific dispatch
- **THEN** the stricter cap governs that dispatch while the 40-call ceiling stays default

### Requirement: Claude haiku-target customization materializes model-only overrides
When a Claude customization run confirms a target whose selected model is `haiku`, the effort screen MUST offer exactly `low`, `medium`, `high`, `xhigh`, and `max` for the built-in catalog entry. Confirming one of those values MUST materialize the project-local override with `model: haiku` and the selected `effort`; the user-global managed source file MUST keep its own seeded tunables untouched. Existing saved or preset settings containing only `model: haiku` MUST remain valid through the separate legacy compatibility path and MUST materialize without adding an effort. Factory reset MUST restore the exact factory tunables, including an omitted effort when the global seed omits it.
#### Scenario: Haiku budget-agent override persists explicit effort
- **WHEN** a user selects built-in `haiku` and `high` for a Claude budget agent
- **THEN** the project-local override SHALL contain `model: haiku` and `effort: high`
#### Scenario: user-global seed stays untouched
- **WHEN** the menu customizes a Haiku target backed by a managed Claude budget-agent source
- **THEN** the user-global managed source file's `model` line and any declared `effort` line SHALL remain unchanged
#### Scenario: Legacy model-only Haiku override remains model-only
- **WHEN** an existing saved or preset setting contains `model: haiku` without `effort` and is materialized for a budget agent
- **THEN** the resulting override SHALL contain `model: haiku` without an `effort` line and SHALL NOT convert it to `medium`
#### Scenario: haiku override drops the destination effort line
- **WHEN** a legacy model-only Haiku setting is materialized onto a destination frontmatter that already contains an `effort` line
- **THEN** the resulting override SHALL contain no `effort` line while preserving the user-global source
#### Scenario: Haiku confirms explicit absence of effort
- **WHEN** an existing model-only Haiku setting is confirmed through the legacy compatibility path
- **THEN** the returned setting SHALL contain `model: haiku` with no `effort` property
#### Scenario: Factory reset preserves omitted effort
- **WHEN** the managed global budget-agent source contains `model: haiku` without `effort` and a local override is reset
- **THEN** reset SHALL restore the factory model-only setting without an effort line
