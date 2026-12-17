# ADR 0311: `sai-state` opens and closes the merge run

<!-- adr-index: refs 0201 -->

## Status

Accepted.

## Context

The `/sai-merge` card spelled the run's opening and closing as prose sequences: `spawn` and `status`, closing a stale `running` run, `temp-root.js mkdtemp`, `start`, `record` of the simulation, `stash-base.txt`, `baseline-dirty.txt`, and the removal of the simulation directory on an early end; at the close, `close`, the session close, and the removal of the run, simulation, and report directories only for a completed run. Finding the run that owns a merge or rebase in progress was another prose lookup (the integrated commit, the branches pointing at it, their sessions, and the newest run directory when the store was lost). `/sai-plan` and `/sai-build` already own the same work through `plan-open`, `plan-close`, and `build-open`.

## Decision

Two `sai-state` verbs own the merge run's lifecycle, beside `plan-open` and `plan-close`, with `merge-run@1` unchanged:

- `merge-open --worktree-id --harness --cwd [--branch] [--simulation] [--autostash]`. With a merge or rebase in progress it creates nothing and answers `resumed` (a live run of the named branch; `store: lost` when it rebuilt the run directory from the newest `merge-*` child holding that branch's `provenance.json`), `owned` (another branch's run, named), or `foreign`. Otherwise it closes a live run `stopped` (`stale-closed`, removing the new simulation directory), or opens a fresh run: the run directory, `start`, the `simulation` record, `stash-base.txt`, and `baseline-dirty.txt`. It owns the simulation directory until it records it: an opening failure removes it and the run directory and closes a started run `stopped`.
- `merge-close --id --outcome --harness --cwd` emits `close`, removes the run directory, the simulation directories, and the recorded report directories only for `completed`, removes no other directory of the SAI temp root, reports a failed removal as residue, and closes the session.

The card keeps the decisions around them: the provenance capture, the already-integrated close, the test command, the `launch` event, and the verdict handling.

## Alternatives Considered

- One verb that also runs the provenance and emits `launch`: it would couple `sai-state` to `merge.js`.
- A separate `merge-owner` verb for the in-progress lookup: one more call for the same opening.

## Consequences

A fresh start is one call instead of about seven, the close one call instead of four, and the ownership lookup is a fixed read the tests cover. The coordinator still owns the branch, the launch, and every git mutation; the run key stays per worktree.

## Provenance

Change `merge-prompt-standard`, decision "M.6 — `sai-state merge-open` opens the run state, the run directory, and the pre-launch records", decision "M.22 — `sai-state merge-close` closes the run and removes a completed run's directories", and decision "M.23 — `merge-open` also finds the owner of an operation in progress and the run directory of a lost store".
