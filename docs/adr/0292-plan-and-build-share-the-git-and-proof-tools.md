# ADR 0292: Plan and Build share the Git and execution-proof tools

<!-- adr-index: refs 0286, 0285 -->

## Status

Accepted. Extends ADR 0286 and ADR 0285 to the implement segment and `/sai-build`; Plan's own contract is unchanged.

## Context

Plan already had a deterministic Git helper (`plan-git.js`: private-index commits, compare-and-swap ref moves, pending records, per-intervention attribution) and a signed execution-proof channel (`plan-proof.js`). The implement segment and `/sai-build` still assembled Git by prose: real-index `git add`, a staged-only check, `git reset --soft` before the squash, and a coordinator rerun of every step test a worker had already run. An interrupted squash could leave staged changes that blocked the next run, user-staged work was at risk, any unreported changed path was adopted as the worker's, and each step's tests ran twice.

## Decision

One Git tool and one proof tool serve Plan, the implement segment (Build's segment 1 and Deep Review's fix segment), and Build. `plan-git.js` keeps its name and gains a `--build-dir` mode: `baseline --base` records the chain base and the dirty-baseline protection once per build directory, whose records survive the implement run directory and a retried build; `checkpoint` makes each Implement step commit and each Build stage or decision-record commit with the caller's Conventional Commits message, chained and never squashed by Implement; `snapshot` and `scope` bound every fix RED, GREEN, expert and review-patch turn, with caller-selected adoption of unreported changes inside the write surface and guarded test paths; `finalize` squashes the proven chain onto the run base with its committed content, adds the correction paths, and is bound to the snapshot of the passing verification. A changed path no claim and no surface explains is never committed or undone: Implement escalates it, Build's stages report it and go on.

`plan-proof.js` is unchanged in mechanism. Implement approves each step's test command as a GREEN check and a fix RED check; the worker runs it and returns the receipt; the coordinator verifies it against its held approval and key and runs itself only what valid current proof does not cover. Build's expert proves the failed tests of its correction rounds the same way. A failed check stays a failure.

Deep Review's fix segment uses both tools through the shared Implement card; its assessment commits, expert stage and final squash keep their own procedure.

## Alternatives Considered

- A separate Build Git engine: duplicates the private-index, CAS and recovery guarantees Plan's tool already proves.
- Renaming the tool to a neutral name: every Plan caller, help, test and doc would move for no behavior change; the help names every caller instead.
- Keep mandatory coordinator reruns: simpler, but every step's tests run twice and worker evidence is never authenticated.

## Consequences

The implement coordinator stages nothing in the real index, so user-staged work survives step commits and the squash. An interrupted step commit or squash completes from its pending record instead of committing twice or leaving a blocking index. Implement's prose keeps timing, decisions and failure handling; the tools' `--help` owns sub-commands, verdicts and examples per caller, each run through the tool in a test.

## Amendment: evidence-bound ownership, restoration and candidate

The build-mode records no longer trust replaceable data alone:

- **Adoption.** `checkpoint` records each temporary commit, before its ref move, in a commit ledger kept in the worktree's Git directory and keyed by the run identity of the build directory and the chain base. `baseline --adopt-head` adopts a commit only when it is the ledger's entry at its position; ancestry or a matching tip alone proves nothing, and a missing ledger or foreign commit refuses without rewriting history.
- **Accepted content.** `scope` records the content of every path it accepts; `checkpoint` and `finalize` refuse (`unaccepted-content`) a path whose content changed since. A path no scope accepted is the coordinator's own edit.
- **Restoration.** `snapshot --preserve-file` stores the pre-intervention content and index entry of the named paths (`--keep-preserved` carries the earliest content across a stage's passes); `restore` writes back only preserved, scope-attributed paths that did not change after their scope and whose index entry did not move, and refuses everything otherwise. It replaces `git checkout HEAD` for GREEN's guarded tests and `git checkout <build_head>` for a failed expert stage in Build and Deep Review.
- **New siblings.** `scope --admit-new` admits a claimed new file beside a product file into the product in the same call.
- **Candidate.** `snapshot --candidate` builds the tree `finalize` would commit and refuses when the working tree differs from it outside the dirty baseline; `finalize` refuses any other tree. The verified tree and the committed tree are the same, and E2 reuse compares snapshot tokens, which bind dirty contents, instead of `HEAD^{tree}`.
- **Proof coverage.** `plan-proof.js verify` counts a changed path as covered only by the inputs of a selected check that verified. Workers iterate with the approved check itself, and a check that did not cover the change joins the coordinator's one selected run.

## Provenance

Change `build-run-and-close`, decisions 3.4, 3.6 and 3.7; amended by `build-run-and-close-review`, corrections RB3.1–RB3.11, RB3.17, RB3.19, RB3.22 and RB3.23.
