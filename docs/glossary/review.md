# Review

Read-only reviews, review findings, diagnoses, and the manual review loop of the pipeline.

## Language

**Artifact Review**: "A read-only review of a change's OpenSpec artifacts — `proposal.md` and `specs/**` for sai-1, `design.md`, `tasks.md`, and the plan tests and stubs for sai-2 — that produces structured findings with `High` / `Medium` / `Low` severities only through the manual `sai-explore` post-crystallization **Review Engine** or the incremental review rounds of the plan coordinators (the spec segment, the design segment, `/sai-plan`); spec-proposal and design workers apply the resulting findings as feedback and are not review surfaces."
*Avoid*: artifact audit, artifact check, doc review, artifact review loop

**Cause Locus**: "The coordinator's evidence-backed classification of a non-clean closure by ownership — inside the reporting worker's authorized boundary, inside the boundary of another worker still resumable in this run, or outside every in-run boundary — never by the kind of artifact the cause sits in."
*Avoid*: cause location, recovery scope, failure class

**Diagnosis Key**: "The coordinator-owned normalized identity of one concrete recovery diagnosis as the ordered tuple `(artifact path, concrete point, authorized correction boundary)`."
*Avoid*: diagnosis ID, recovery key, cause key

**Duplicate Diagnosis**: "A later non-clean closure whose normalized **Diagnosis Key** already occupies a slot in the active segment ledger, stopping recovery before dispatch without spending another slot."
*Avoid*: repeated diagnosis, duplicate recovery, retry duplicate

**Finding Identifier**: "The severity-prefixed label that identifies a **Review Finding** within a single review — the severity's initial followed by the finding's sequence within that severity (`H1`, `H2`, `M1`, `L1`) — derived from the finding's `Severity` field, which remains the source of truth."
*Avoid*: finding ID, issue number, pass-local identifier, finding label

**Pending Finding**: "An entry of the build's `pending-findings.md` list, which holds the step review findings left open after the fix rounds, the earlier audit findings left open with a deviation, the review stage findings that need a test change, and the stage disagreements left open; a pre-existing finding is not a pending finding."
*Avoid*: open finding, left-over finding, deferred finding

**Phase Review Pass**: "Retired term. No live worker-owned review surface uses this concept; use **Artifact Review** for the manual **Explore Review Engine** and the plan coordinators' incremental review rounds."
*Avoid*: review round, review iteration, review cycle, reviewer call

**Review Engine**: "The independently invocable unit of an **Artifact Review** that performs the review work — resolving the change directory, checking artifact existence, rereading artifacts from disk, and forming findings with the shared contract's shape and tally — without depending on any picker or navigation state."
*Avoid*: reviewer, review subagent, review transaction, review loop body

**Review Finding**: "A single structured issue identified by an **Artifact Review**, carrying a severity-prefixed identifier, a `High`, `Medium`, or `Low` severity, artifact location, issue statement, and recommended correction."
*Avoid*: review issue, review comment, audit finding

**Review Loop Navigation**: "The manual-mode-only shell of the post-crystallization review loop — the entry paths, the chat-scoped iteration, the five-option picker, `Skip` / `Exit review loop`, the picker re-entry invariant, and the print-for-paste handoff — which drives the **Review Engine** once per review transaction and performs no review work itself."
*Avoid*: review menu, loop shell, review picker, review navigation

**Review Reference Set**: "Retired term. The former worker-owned reviewer context is no longer a live concept; the manual **Explore Review Engine** and the plan coordinators consume their resolved artifact context without creating a worker-owned review surface."
*Avoid*: reviewer context, background files, input set, supporting docs

**Review-Loop Token**: "The literal, English-invariant string `review-loop` that a user types in a `sai-explore` turn to enter the post-crystallization review loop directly, skipping the plain-text global sí/no invitation."
*Avoid*: review keyword, review trigger, `/review-loop`, revisar, review command

**Routing Diagnosis**: "Exactly one of the three coordinator routing labels for a non-clean closure — `worker-authored failure`, `coordinator rejection`, or `continuation/transport loss` — distinct from worker **Failure Class**."
*Avoid*: routing cause, diagnosis class, failure class

**Scope Drift**: "Work evidenced by a selected diff that is absent from the user's supplied statement of intent during **Intent Reconciliation**."
*Avoid*: unplanned work, scope mismatch, scope creep

**Unresolved Cause**: "A non-clean closure for which coordinator evidence cannot locate the cause inside or outside the active worker boundary, carrying no **Cause Locus** claim and spending zero recovery attempts."
*Avoid*: unknown cause, ambiguous cause, unresolved failure

## Relationships

- A **Routing Diagnosis** is assigned for every post-resolution non-clean closure before recovery eligibility; a **Duplicate Diagnosis** stops before ledger exhaustion because its normalized **Diagnosis Key** already occupies a slot in the active segment ledger.
- An **Artifact Review** is performed only by the manual `sai-explore` post-crystallization **Review Engine** or the incremental review rounds of the plan coordinators; workers consume its external findings and never form a second review surface.
- A **Review-Loop Token** firing enters the per-change review loop over the **Tracked Crystallized Set**; when that set is empty the token yields a one-line acknowledgment instead of any iteration.
- A **Review-Loop Token** fires the post-crystallization loop, and each `Review sai-1's artifacts` / `Review sai-2's artifacts` transaction in it is an **Artifact Review**.
- An **Artifact Review** produces zero or more **Review Finding**s, each carrying a **Finding Identifier** derived from its severity within that review.
- A **Review Finding** carries exactly one **Finding Identifier**, derived from its `Severity` field; identifiers never imply identity across reviews.
- A **Review Engine** performs the review work of an **Artifact Review** and is invocable independently of **Review Loop Navigation**.
- A **Review Loop Navigation** drives the **Review Engine** once per review transaction and performs no review work itself.

## Flagged ambiguities

- none
