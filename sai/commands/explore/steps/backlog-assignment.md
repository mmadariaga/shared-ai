# Backlog assignment

Assign this slice's backlog issue to the authenticated user, or leave its responsibility as the user decided, before the Direct Build implementer starts, so the backlog shows who works on it. Done when the issue is verified assigned or kept, stayed unassigned by a `skip` or Skip answer, has no linked issue, or the user chose Stop.

## Slice scope

An answer given at a question of this step, Skip included, holds for this slice, including a user restart or a resumption, and never for another slice, which uses only the set-level answer. Skip comes only from a user answer and performs no remote operation.

## Resolution

For a held Skip or set-level `skip`, go straight to § Close. Otherwise locate `to-backlog.js` per `tool-resolution.md`. Write `{"documents":[{"document_file":"<document_file>","document_hash":"<document_hash>"}]}` with this slice's `prepare` pair to `<run_dir>/inspect.json`. Run `node <tool-path> inspect-assignment-set --input-file <run_dir>/inspect.json`. A document listed in `unlinked` has no linked issue: go straight to § Close. A `failed` row in `issues`, or a failed inspection, writes nothing and follows § Failure handling.

For each application write `{"provider":"<provider>","reference":"<reference>","answer":"<assign|keep|replace>","expected_actor":"<actor>","expected_assignees":[]}` to `<run_dir>/apply.json`, filling the expected values below. Omit `expected_actor` for an intent; use `keep` for `omit-keep`. Run `node <tool-path> apply-assignment --input-file <run_dir>/apply.json`. Read `outcome`: only `started` with `verified: true` confirms fulfillment. For a verification retry add `"verify_only":true` to the same request.

## Set-level answer

The set-level answer is the answer to the assignment question of `route-selector.md`, held in conversation state for every slice of the set until a new crystallization replaces it. A Direct Build continuation `yes` authorizes no assignment. Its forms are `skip`; `assign`, or its intent form, which names no user before the issue exists; `keep` and `replace`, each with the assignees the round showed for that issue; and the `omit-keep` record, a `keep` of the observed set with no explicit choice, which mutates nothing.

- An answer this slice already holds under § Slice scope comes first: Skip runs no remote operation; Keep, Replace, or Assign reruns `apply-assignment` with it.
- `skip`: run no remote operation.
- Otherwise run `apply-assignment` with the answer, the row's `provider` and `reference`, the `actor` of the round's inspection as `expected_actor` (none for an intent; after `started`, keep the `actor` it returns as the user for the later slices), and the shown assignees as `expected_assignees` (`[]` for `assign`).
- `ask`: ask § Question for this slice. Its answer never replaces the set-level answer.
- No held set-level answer, after a compaction or a resumption: ask § Question with the row's state.

## Question

Show the issue URL, the authenticated user, every current assignee (a `null` parent shown as "no parent"), and the assignees each option leaves. Ask once, for this slice: with assignees, **Keep** / **Replace with {actor}** / **Skip** / **Stop**; without, **Assign {actor}** / **Skip** / **Stop**. Wait. Keep, Replace, or Assign runs `apply-assignment` with that answer and the shown user and assignees as the expected values; another `ask` asks again with the new state. Skip follows § Slice scope. Stop, or a declined, absent, cancelled, or ambiguous answer, starts nothing.

## Failure handling

After `uncertain` or a result that is not verified, report the verified state and ask **Retry** / **Skip** / **Stop**; Retry reruns `apply-assignment` with `verify_only: true`, because a replayed write could apply twice. After a `failed` row, ask the same question; Retry reruns § Resolution. After `rejected` nothing changed: ask the same question with Skip as the recommended option; Retry reruns `apply-assignment` without `verify_only`. Retry and Skip continue the chain from this slice; Stop or an absent answer starts nothing and ends the chain.

## Consent

Selecting Direct Build, its unattended run, and a continuation `yes` never approve an assignment or choose Skip, and `publication.autoApprove` does not cover assignment. Ask through `AskUserQuestion` on Claude Code and `question` on opencode. Fetch? `@skills/safe-operations/SKILL.md` before the first `apply-assignment` call that is not `verify_only`, if it is not loaded.

This step changes only assignees: no branch switch, closure, label change, state transition, or parent assignment.

## Close

Record for the coordinator's report the outcome: assigned, kept, no linked issue, Stop, or, after Skip, that the work item stayed unassigned by user choice and the assignees last verified.

Then record the slice's `assignment` in `direct-build-run@1` (the exact forms are in `direct-build-explore.md` § Store), because the implementer starts only after it exists: `done` when the assignment or the kept state is verified, `skipped` for a Skip answered at a question of this step, and `n/a` for a slice with no linked issue or a set-level `skip`. An `uncertain` or unverified result records nothing until its `verify_only` retry or a user decision settles it; Stop records nothing and starts nothing.
