# explore-discussion-stance Specification

## Purpose

Defines the discussion stance that `/sai-explore` carries in its own instruction contract, so the session acts as a thinking partner without loading an external OpenSpec skill.

## Requirements

### Requirement: Explore states its own discussion stance

The `sai/commands/explore/instructions.md` contract SHALL carry a `## Discussion stance` section of at most about 2,000 characters describing explore as a stance rather than a workflow: curious, focused, visual with plain ASCII, adaptive, grounded in the code it reads, and unhurried. It SHALL state that the stance never loosens the read-only rule or the leave rule.

#### Scenario: The stance is part of the instruction nucleus

- **WHEN** a `sai-explore` session loads `sai/commands/explore/instructions.md`
- **THEN** the discussion stance is present in that nucleus, measures at most about 2,000 characters, and names its curious, focused, visual, adaptive, grounded, and unhurried direction

### Requirement: Explore loads no OpenSpec skill

`sai/commands/explore/body.md` SHALL NOT fetch `@skills/openspec-explore/SKILL.md`, and the explore load SHALL contain no OpenSpec skill at any point; the flow SHALL take its stance and its leave rule from its own contract.

#### Scenario: The explore load carries no OpenSpec skill

- **WHEN** the fetch closure of `sai/commands/explore/body.md` is resolved at invocation start
- **THEN** no `openspec-explore` skill is loaded and no OpenSpec `SKILL.md` appears in the load
