# ADR 0275: Explore's readiness statement lives in the closure rule

<!-- adr-index: supersedes 0038 -->

## Status

Accepted.

Supersedes [ADR 0038](./0038-shared-unnumbered-emission-gate-subsection.md).

## Context

ADR 0038 placed a shared **Emission gate** subsection between the numbered crystallization items of `explore.md`, so the single-change and sliced protocols could reference one definition of the readiness signal. That numbered list no longer exists: `common.md` is loaded on every Explore turn, and its Emission gate restated the stage order that `crystallization-protocol.md` already owns, while its one live rule, the Readiness Statement, was already applied inside the **Pre-crystallization closure** bullet. The sibling **Rationale ownership** paragraph restated where agreed rationale goes, which the change document format and **Approach comparison** already say.

## Decision

`common.md` keeps no Emission gate and no Rationale ownership paragraph. The Pre-crystallization closure bullet defines the Readiness Statement in one line where it is used: a one-line judgment that the idea is solid enough to enter `Crystallize`, folded into the first reminder after the idea solidifies, once per stable idea, never closing a turn nor advancing a stage. The crystallization order lives only in `crystallization-protocol.md`.

## Alternatives Considered

- **Keep the Emission gate as the definition and point to it.** Rejected: an always-loaded paragraph whose only reader is one bullet of the same file, plus a restated stage order that drifts.
- **Move the gate into `crystallization-protocol.md`.** Rejected: the Readiness Statement is spoken before `Crystallize`, when that file is not loaded.

## Consequences

- About 1.1k characters fewer on every Explore turn.
- One owner each for the readiness signal (the closure rule) and the crystallization order (the protocol).

## Provenance

Change `explore-crystallize-stage-pruning`, decision "D18 — common.md Emission gate + Rationale ownership".
