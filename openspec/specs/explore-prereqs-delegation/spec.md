# explore-prereqs-delegation Specification

## Purpose

TBD — purpose to be documented.

## Requirements

### Requirement: Review-loop artifact reads stay in the main agent

`sai-explore` SHALL NOT move the post-crystallization review-loop's artifact reads to a subagent. The review-loop SHALL continue reading `proposal.md`, `specs/**/*.md`, `design.md`, `tasks.md`, and `interfaces.md` in the main agent.

#### Scenario: review-loop reads remain main-agent-side

- **WHEN** the user triggers the `review-loop` token or the semantic review invitation
- **THEN** the review-loop reads the requested artifacts in the main agent
- **AND** no budget subagent is spawned for review-loop artifact reads
