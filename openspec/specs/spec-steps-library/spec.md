# spec-steps-library Specification

## Purpose
Split the `sai-1-spec` worker's instruction mass into one step file per progress-plan step, delivered just-in-time by coordinator pointers, with run-long rules in an always-active `common.md`.

## Requirements

### Requirement: Six-file step instruction library for sai-1-spec

The sai-1-spec worker's instruction mass SHALL be split into exactly five step files under `sai/commands/spec/steps/`: `common.md` plus `research.md`, `proposal.md`, `specs.md`, and `validation.md`. They are carved from the former monolithic sources so that each progress-plan step has one dedicated instruction file delivered just-in-time. The library SHALL contain no `review.md`. The distribution SHALL follow the implemented boundaries:
- `common.md` carries the immediate glossary write rule under `docs/glossary/` with an on-demand glossary-format fetch at the write, the budget-skill fetch, the step-delivery guardrail, the main-agent cost discipline with an on-demand bounded-dispatch-retry fetch before the first explorer dispatch, and verification (the artifact checklist, Rule #1 proposal-to-spec self-consistency, and Rule #2 source-grounding of spec-pinned literals), because validation, artifact feedback, and recovery corrections all re-run it.
- `research.md` carries the structured research guide, the approximately 80% confidence boundary, and the Ready-to-Propose handoff consumption rules.
- `proposal.md` carries the OpenSpec CLI proposal sequence (creation-only `openspec new change`, the `change-document.js plan-metadata` calls, `openspec instructions proposal`), the phase overrides, and the `proposal.md` write. It SHALL load no OpenSpec skill and SHALL NOT write a `**Complexity**` line.
- `specs.md` carries the delta-spec writes from `openspec instructions specs` output, with no OpenSpec skill reference.
- `validation.md` carries the verification run, the cited-path gate, and the `## Completion` decision-summary and validation-report contract. It SHALL NOT contain a Complexity Derivation Rubric or a step that derives a complexity token.

#### Scenario: each step has exactly one instruction file

- **WHEN** the coordinator delivers a step pointer for `research`, `proposal`, `specs`, or `validation`
- **THEN** loading that step's file alone provides the complete instruction stretch for that step, with run-long boundaries supplied by `common.md`

#### Scenario: complexity rubric lives outside the proposal step

- **WHEN** the worker executes the `proposal` and `validation` step files
- **THEN** it finds the OpenSpec CLI proposal sequence, the proposal-template write instructions, the verification run, the cited-path gate, and the completion contract, but no OpenSpec skill fetch, no `**Complexity**` write, and no Complexity Derivation Rubric

### Requirement: common.md is the always-active step surface

`sai/commands/spec/steps/common.md` SHALL be fetched by the worker card at dispatch and kept in force for the entire run, carrying every boundary that outlive any single step, including the meta-rule that the coordinator names each active step via an `Active step:` pointer line on progress continuations and that the worker MUST NOT prefetch any other step file.

#### Scenario: dispatch loads common.md once

- **WHEN** the spec-proposal worker is dispatched
- **THEN** its fixed fetches are `sai/commands/plan/worker-common.md` and `sai/commands/spec/steps/common.md`, with no verified-precondition-handback fetch and no other step file referenced by the worker contract

#### Scenario: step paths arrive solely through continuations

- **WHEN** the worker needs the next instruction stretch before any continuation has arrived
- **THEN** it cannot obtain a step-file path anywhere in its initial surface, making prefetch impossible by design

### Requirement: Proposal step creates the proposal through the OpenSpec CLI

On creation the `proposal` step SHALL run `openspec new change "<name>"` with the block's `Change name`. It SHALL then run `change-document.js plan-metadata` before writing the proposal, run `openspec instructions proposal --change "<name>" --json`, and write `proposal.md` to the returned `resolvedOutputPath` from the returned `template`, `instruction`, and `rules`, applying the returned `context` and `rules` as constraints without copying them into the file; with a document it SHALL then run `plan-metadata` again with `--proposal`. The step SHALL stop before `specs/**`, `design.md`, and `tasks.md`.

#### Scenario: creation run creates the change before instructing the proposal
- **WHEN** the `proposal` step runs for a new change from a Ready to Propose block
- **THEN** the worker runs `openspec new change "<name>"`, then `plan-metadata`, then `openspec instructions proposal` for that name, and writes `proposal.md` at the returned `resolvedOutputPath`

#### Scenario: refinement run skips change creation
- **WHEN** the `proposal` step runs as a refinement of an existing change whose directory already exists
- **THEN** the worker skips `openspec new change` and goes on with `plan-metadata` and `openspec instructions proposal`

#### Scenario: project context comes from the OpenSpec CLI
- **WHEN** `openspec/config.yaml` or `openspec/config.yml` carries `context` or `rules`
- **THEN** the worker takes them from the `openspec instructions proposal` output and reads no config file itself
