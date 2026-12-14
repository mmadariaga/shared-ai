# ADR 0293: Build records the closed expert stage and its review base

<!-- adr-index: refs 0292 -->

## Status

Accepted.

## Context

The review stage of `/sai-build` handed its worker the current `build_head` as base, which after the expert stage's temporary commit already contained the expert's changes, so the worker always read an empty diff. A retry interrupted between the stages either reran the expert stage or, with a handled checkpoint, skipped the review entirely, and the base it needed was not recorded anywhere.

## Decision

`implement-run@1` carries `review_base`, a full commit id, and `expert_checkpoint` accepts `expert`. When `/sai-build` opens its stages and holds no `review_base`, it records the current `build_head`; nothing overwrites it before `build_reset`, which drops it with the other build fields. When the expert stage closes, after its temporary commit if any, Build records `expert_checkpoint` `expert`. The review worker diffs from `review_base`. A retry holding `expert` skips the expert stage and runs the review stage against `review_base`, creating an expert when the review needs one. `done` and `skipped` keep their meaning, and the inspection's checkpoint check (HEAD equals `build_head`) covers `expert` too. An empty stage product records `skipped` and creates no worker.

## Alternatives Considered

- Derive the base from `build_head^` after the expert commit: works only inside one invocation and breaks when the expert stage made no commit or a retry recomputes `build_head`.
- Rerun both stages on every retry: repeats expert work and still needs a stable base for the review.

## Consequences

The review stage reviews every change of the expert stage, across retries, with no extra question or call. Deep Review keeps emitting `done` after its own expert stage and never records `review_base`.

## Amendment: the machine enforces the review base

`implement-run@1` accepts the first `review_base` and an idempotent repeat of the same commit, and rejects another commit without mutating state until `build_reset`; `build_head` still advances. The immutability no longer depends on the coordinator's prose.

## Provenance

Change `build-run-and-close`, decisions 3.12, 3.13 and 3.15; amended by `build-run-and-close-review`, correction RB3.21.
