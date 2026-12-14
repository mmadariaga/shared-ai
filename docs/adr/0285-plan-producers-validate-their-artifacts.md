# ADR 0285: Plan producers validate their artifacts

<!-- adr-index: refs 0279 -->

## Status

Accepted. Follows the separation between shared expert policy and Plan orchestration in ADR 0279.

## Context

Plan's segment producers and coordinator repeated some validation commands. A transport receipt showed which report arrived, but could not establish which command ran, what it observed, or whether the underlying inputs changed after it ran. In particular, RED write-back changes the integrated plan after RED last sees it.

## Decision

Spec validates its deltas and cited paths; Design validates its design, tasks and manifest; plan RED runs scenario coverage and the planned tests. Design validates the integrated result after write-back when the expert is off; otherwise the expert validates after corrections and reverts. The coordinator retains domain acceptance, receipt checks, scope, transitions and Git. A local broker signs execution evidence for approved commands with a key kept out of the worker brief. The coordinator verifies the signature, output and current inputs, and independently executes checks for which proof is insufficient. A worker-written digest or a report receipt alone is not proof of execution.

Spec and plan RED finish at their segment boundaries. Design ends after its last validation or expert-related feedback. The expert gets one consolidated Design contrast, with one response if there are objections. Up to three verification corrections are a separate budget. In `ask` mode, reconcile the verified corrections once and verify again if reverted.

## Alternatives Considered

- Always rerun every check in the coordinator: reliable, but repeats execution regardless of evidence.
- Trust the accepted report hash: proves integrity of the payload, not the execution or freshness.

## Consequences

Plan may reuse proof for unchanged inputs. Check families without trustworthy execution evidence still need independent execution. Other commands keep their current validation rules.

## Provenance

Change `plan-run-and-close`, decisions 3.1.2 and 3.2.2–3.2.6.
