# ADR 0371b: Ask every start-up question of Plan and Direct Build in one round

<!-- adr-index: amends 0282 -->

## Status

Accepted. Amends ADR 0282 only where its issue import asked the branch and assignment questions: those questions now come from the start round of this record. ADR 0337's ownership of the assignment apply stays in force.

## Context

`/sai-plan` and `/sai-direct-build` stopped the user several times at start: the branch, its base, the issue assignment, the expert agent, and the publication answer were separate interactions. The user had to keep watching the run, and a run that was waiting for the next answer could not proceed unattended. One interruption with every pending question is better than several interruptions with one question each.

## Decision

`/sai-plan` and `/sai-direct-build` ask every pending start-up question in one Start round, defined once in `sai/policies/start-round.md` and presented through the round policy `sai/policies/question-rounds.md`. `/sai-build` keeps its own questions and their order.

- The round holds the branch question for a new change in each of the three input forms (URL, pasted document, document file). Its base and, when the type cannot be derived, its type are conditional on a `yes`.
- The assignment question is asked only for the URL form, and only when the user is not already the sole assignee.
- The expert agent and publication questions join the round only when no flag, project setting, or recorded answer settles them. `/sai-direct-build` reads `expert.build` before the round and passes the answer to its run, so the run no longer asks it later.
- The round runs after the input and its document check, and before any write or worker dispatch. It gathers what its questions need without writing to the repository or the issue.
- A cancelled, missing, or impossible-to-present answer counts as its negative option. Only an undeliverable Direct Build expert question stops the run before any action. Each answer authorizes only its own action.
- After the round the answers apply in a fixed order: create the branch (with its base, and the base commit that `/sai-plan` records), hold the publication authorization of the branch that is then active, then apply the assignment. A requested branch creation that fails shows its error and stops the run before any agent is created, any issue is assigned, or anything is published.
- The publication question names both possible sources when the round carries the branch question, and its exact target is resolved only after the branch answer is applied.
- `/sai-plan` keeps the branch and assignment answers in `start-round.json` in its run directory before it acts on them, so a resumed run applies an accepted but unapplied answer without asking again.

No setting or flag preanswers the branch question. The reconciliation question of the `ask` expert mode keeps its moment, and obstacle escalations are unchanged.

## Alternatives Considered

- **One round plus a single reconciliation question at the end of `/sai-build`.** Rejected: the review stage would work on changes that could later be reverted.
- **Removing the reconciliation question and listing disagreements in the closing report.** Rejected: the user would lose the veto before the commit.
- **Keeping the branch question limited to the URL form.** Rejected: a change started from a document would never be offered a branch.

## Consequences

- A new change always asks about the branch, even when every other answer is preconfigured.
- With the `ask` expert mode, one later interruption remains for the reconciliation.
- The start policy loads at start in both commands, which raises their initial prompt load; the load caps of the test suite were updated to the measured values.
- A branch creation the user asked for that fails now stops the run, where the earlier flow reported the failure and continued.

## Provenance

Change `batch-start-questions`, decision "One Start round for `/sai-plan` and `/sai-direct-build`".
