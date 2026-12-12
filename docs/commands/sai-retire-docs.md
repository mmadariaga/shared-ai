# `/sai-retire-docs`

## Command function

Analyzes documented decisions and specifications that may be outdated and proposes which ones can be removed from the active documentation set.

## Flags and behavior modifiers

It has no documented behavior flags.

## In detail

The command reviews the active indexes and documents for architecture decisions, design decisions, and related specifications. It looks for signs that a decision no longer describes the current system, has been replaced, or no longer provides useful guidance.

For each possible candidate, it gathers bounded evidence and explains why it could be removed. It also distinguishes documentation that is genuinely outdated from documentation that remains valid even though the surrounding code has changed.

Each candidate receives one disposition: supported, superseded, orphaned, premise-missing, conflicting, or needs-review. Only superseded, orphaned, and premise-missing candidates can be archived. Candidates come only from the active sections of the ADR and DDR indexes. A capability spec whose requirements all have active homes elsewhere is a candidate too. The command needs no OpenSpec setup; without `openspec/`, spec evidence is unavailable and only the records are analyzed.

Before asking to archive an eligible decision record, the command searches the instruction roots (`sai/commands/`, `sai/policies/`, and `skills/`) for passages that apply the decision without citing it. Exact search can miss paraphrases. A read-only reviewer checks that each quote is literal and contains the applicable rule, including its conditions and exceptions. The user sees only the passages that pass review and can remove, keep, or dismiss each one separately. Each removal verifies the current bytes and deletes only the confirmed block. A failed review or a kept, unresolved, or unsuccessfully removed passage blocks that record's archival.

Removal is never automatic. The user receives a separate question for each archival and must explicitly confirm it. An archived decision record moves to its family's `archive/` folder and its index entry moves to the historical section of the same index; a retired specification moves to `openspec/specs/_archived/`. A candidate that other active documents still link to stays in place. Confirmed passage removals take effect before the archival question and are not undone if the record stays active.
