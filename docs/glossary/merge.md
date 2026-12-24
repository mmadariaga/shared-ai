# Merge

The /sai-merge command: integration of a branch by commit intent, its run, and its workers.

## Language

**Invariant**: "a condition that holds when the run ends, however the run gets there."
*Avoid*: none

**Reviewer**: "a fresh read-only worker instance, without the history of the run, that reviews the final tree."
*Avoid*: none

## Relationships

- none

## Flagged ambiguities

- **Reviewer** — the review context reserves the alias `reviewer` for its **Review Engine** (avoided there, not here). **Resolution:** the merge context defines **Reviewer** as the fresh instance of the merge worker that reviews the final tree; the review context keeps its own terms.
