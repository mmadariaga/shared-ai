# ADR 0312: The collision tool computes the ADR/DDR renumbering plan

<!-- adr-index: refs 0173c; refs 0201 -->

## Status

Accepted.

## Context

`merge.js collision` returned only the collision frontier and `needs-judgment`; the merge worker then followed `steps/renumbering-plan.md`, a deterministic algorithm in prose (reconcile the surviving source records, date each record from the captured anchors, order the group, assign suffixes oldest `a` first under ADR 0173c, derive the H1 and index label, and find every canonical reference), and the coordinator applied the worker's list by hand. The only step that seemed to need judgment, whether a record survived a rename, is what git's rename detection answers.

## Decision

`merge.js collision` computes the whole plan from the captured provenance on the final tree: a source-introduced record is kept at its path, followed to the path git's rename detection pairs it with, or dropped; the colliding groups are dated from the provenance shas (`git log --follow --find-renames`, earliest add) and ordered by `(introduction timestamp, introduction commit, path)`; the whole group takes suffixes `a`, `b`, `c` in that order; and every canonical reference becomes a line update (filenames in links and OpenSpec mentions, `ADR NNNN` and `adr:NNNN` tokens, relationship tokens, index labels, metadata comments, and correction-table cells in the family's directory). It answers `not-applicable`, `no-collision`, `repair-required`, or `escalation-required`; a token whose old identifier several records shared and that no link or own file ties to one record is `ambiguous`, a link that matches no final record is `orphan`, a record removed from the index but present in the working tree is `delete-modify`, and a group with an undated record is `undated` and left unchanged. A new `merge.js renumber` applies a `repair-required` record that is still valid to the working tree, all or nothing, refuses a changed line, refuses with nothing written a plan whose reference update or rename touches a path of the dirty git state (`--dirty-baseline`, the pre-launch `git status --porcelain`) and names those paths for the coordinator to report as collision escalations, and prints the `git mv` lines in an order that never lands on an occupied path. The coordinator runs those lines and stages the repair. The worker no longer plans renumbering: `steps/renumbering-plan.md` is retired with a `managedHashes` entry, and the merge role drops `applicability`, `renames`, and `reference_updates`.

## Alternatives Considered

- Only the apply side in the tool: the worker would still run a deterministic algorithm in prose.
- Keep the prose: every collision costs a worker creation and a hand-applied list.

## Consequences

A collision no longer creates a worker, and the plan is reproducible and covered by tests. Escalations are reported and never modified, as before; the index stays the coordinator's.

## Provenance

Change `merge-prompt-standard`, decision "M.19 — `merge.js collision` computes the renumbering plan; `merge.js renumber` applies it".
