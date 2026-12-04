# ADR 0260: The expert writes the exclusion marks of deep-review findings under a scoped write set

## Status

Accepted.

## Context

`/sai-deep-review` judged its findings in a coordinator-only Assessment pass. The adversarial expert owns the judgment of a review in `/sai-plan`, `/sai-build`, and Direct Build, so `/sai-deep-review` must give the expert the same ownership. ADR 0244 limits the build expert to production files, so that the expert cannot weaken the test oracles it reviews. A review report's headings carry no oracle, so that protection does not require the expert to be kept away from them.

## Decision

In `/sai-deep-review`, the adversarial expert performs the Assessment. It appends ` (EXCLUDED: <reason>)` to the heading of each fixable finding it excludes, in the run's report files only. The coordinator diffs the tree against the build head and undoes any other change, treating it as an obstacle.

## Alternatives Considered

- **The coordinator writes the marks from the expert's verdicts.** Rejected: it adds a hand-off between the expert and the coordinator, and the marks protect no test oracle, so the hand-off buys nothing.
- **The expert returns verdicts only.** Rejected for the same reason: the coordinator then writes the same marks, with the same hand-off cost and no oracle gain.

## Consequences

- The expert gains a second write scope, the report headings, beside the production files of ADR 0244. The coordinator diff check guards that scope.
- The squash of `/sai-deep-review` covers the run's reports and marks, so the run leaves one commit, as `/sai-build` does.

## Provenance

Change `deep-review-expert-owned-review`, decision "The expert writes the exclusion marks itself".
