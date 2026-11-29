# design-steps-library Specification

## Purpose
TBD - created by archiving change design-step-gated-instructions. Update Purpose after archive.

## Requirements

### Requirement: Design step instruction library for /sai-2-design

The design worker's instruction mass SHALL be split into exactly five step files under `sai/commands/design/steps/` — `common.md` plus `research.md`, `design.md`, `tasks.md`, and `interfaces.md` — carved so cuts follow progress-plan step ids rather than physical file order, with interleaved sections attached to the milestone they serve. Each progress-plan step SHALL have one dedicated instruction file delivered just-in-time. The library SHALL contain no `review.md` and no `overview.md`.

#### Scenario: each step has exactly one instruction file

- **WHEN** the coordinator delivers a step pointer for `research`, `design`, `tasks`, or `interfaces`
- **THEN** loading that step's file alone provides the complete instruction stretch for that step, with run-long boundaries supplied by `common.md`

### Requirement: common.md is the always-active step surface for design

`sai/commands/design/steps/common.md` SHALL be fetched at dispatch and stay in force for the entire run, carrying the step-delivery meta-rule, generation scope, artifact-only scope, decision style, cost-and-budget discipline summary, and the glossary-format and remember policy fetches. It SHALL NOT fetch `sai/policies/sai-learnings-format.md`; that policy loads in the research step at its point of use, only when a project-root `SAI_LEARNINGS.md` exists.

#### Scenario: dispatch loads common.md once

- **WHEN** the design worker is dispatched
- **THEN** its initial surface includes the worker contract plus `sai/commands/design/steps/common.md`, with every other step path arriving solely through coordinator continuation lines

#### Scenario: the research step loads the learnings format

- **WHEN** the design worker runs its research step in a project with a root `SAI_LEARNINGS.md`
- **THEN** the research step fetches `sai/policies/sai-learnings-format.md`, and neither `common.md` nor the tasks step fetches it

### Requirement: Design decision style resolves grounded choices within the existing gates

`sai/commands/design/steps/common.md` SHALL carry a `## Decision style` section and no `Collaboration style` section. The section SHALL state that `proposal.md` and the specs arrive settled, with discovery, rationale, trade-offs and edge cases agreed before the phase. The design worker SHALL resolve technical choices itself when the evidence justifies them. It SHALL record any assumption that would change behavior the specs describe in `design.md` Open Questions. It SHALL ask only through the existing gates — blocking Open Questions, the explicit spec-amendment authorization, and the artifact-feedback gate — each as a `needs_input` complying with `@sai/policies/question-context.md`, with closed-choice asks presented through the native picker per `@sai/policies/remember.md`.

#### Scenario: Evidence-justified choice is resolved without a question
- **WHEN** design faces a technical choice the evidence justifies
- **THEN** the worker resolves it itself without returning a `needs_input` outside the existing gates

#### Scenario: Spec-changing assumption goes to Open Questions
- **WHEN** design would rely on an assumption that changes behavior the specs describe
- **THEN** the worker records it in `design.md` Open Questions for the existing Open Questions gate
