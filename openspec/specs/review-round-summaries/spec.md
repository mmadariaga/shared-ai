# review-round-summaries Specification

## Purpose
Give every `/sai-plan` planning round file a fixed findings tally, so the found and pending counts of the plan stage can be read without parsing per-finding states.

## Requirements

### Requirement: Every plan review round file ends with a Summary line of its open findings

The plan stage (`sai/commands/plan/stage.md`) SHALL end every pass file `reviews/design-round-{k}.md` in the run directory with the line `Summary: High=<n> Medium=<n> Low=<n>`, the base form of the summary tally in `sai/policies/artifact-review-contract.md`, and SHALL write one such file per substantive expert pass that actually ran. The counts SHALL be the findings whose state in that file is `open`; `fixed` findings and `scope` observations SHALL NOT be counted.

#### Scenario: a round with open and fixed findings
- **WHEN** a round file lists one `open` High finding, one `fixed` Medium finding, and one `scope` observation
- **THEN** the file ends with `Summary: High=1 Medium=0 Low=0`

#### Scenario: a round that leaves nothing open
- **WHEN** a review pass leaves no finding open
- **THEN** its round file ends with `Summary: High=0 Medium=0 Low=0`
