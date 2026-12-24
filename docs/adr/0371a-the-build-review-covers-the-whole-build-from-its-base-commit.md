# ADR 0371a: The build review covers the whole build from its base commit

<!-- adr-index: supersedes 0293 -->

## Status

Accepted.

## Context

`/sai-build` ran its review stage only when the expert agent answer was `auto` or `ask`. With `no`, no independent agent reviewed the build: only the coordinator's own step reviews remained, limited to spec fidelity, test gaming, and excess scope. With an expert, the review worker read only the expert's changes, so an expert that changed nothing left an empty diff and no effective review, and whatever the expert missed was seen by nobody else. ADR 0293 recorded the `build_head` before the expert stage as a `review_base`, so that the review of a retry still read the expert's changes; that base is what this record replaces.

## Decision

The review stage runs under every expert answer (`no`, `auto`, `ask`) whenever the build's product is not empty. It reviews the whole build: the diff from the run base (`build_base`) to the working tree, so it covers every change of the build, the expert's included, and its own patches. The base is always `build_base`. The `review_base` field is removed from `implement-run@1`, and so is the `review_base` event. The review worker keeps patching the working tree with one justification per patch, commits nothing, and writes no `review.md`. A defect that needs a change to a test is not patched: the worker reports it, and it becomes a pending finding of the build and of its published request.

`expert_checkpoint` takes the new value `review`, which means the review stage closed and the expert stage never ran. Under `no` the stage closes with `review`; a rerun that finds it goes to the final verification. Under `auto` or `ask` a rerun that finds it runs the expert stage and then the review stage again, over the whole build. A review that closes after an expert stage ran, or after an expert failure (ADR 0372) closes as `done`, so a rerun repeats neither stage.

This record supersedes only the `review_base` clauses of ADR 0293. The closed `expert` checkpoint that ADR 0293 records stays in force.

## Alternatives Considered

- The review covers only the expert's changes: rejected, because it leaves builds without an effective review whenever the expert changes nothing.
- The review runs only under `auto` and `ask`, as before: rejected, because a build with `no` then has no independent review at all.

## Consequences

Every build that changed code gets an independent review of the whole build, with or without an expert. A review of the expert's diff is no longer empty when the expert changes nothing, and the review of a retry needs no recorded base, because the base is the run base that the build already records.

The accepted trade-offs are that a build with `no` costs more tokens than before, for the review worker and its possible rounds, and that with an expert the review reads again what the expert already read.

## Provenance

Change `build-always-reviews`, decision "The build review covers the whole build from its base commit".
