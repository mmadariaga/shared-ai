# ADR 0370: The code owner has the last word on the build review

<!-- adr-index: refs 0369 -->

## Status

Accepted.

## Context

With the review stage running under every expert answer (ADR 0369), the review worker's patches need someone to accept or retire each one. With an expert, the expert answers them. With `no`, no expert exists, and with `auto` or `ask` the expert can also fail for good during its stage or later. Each of these cases needs one rule for who decides open disagreements, so that the build never stops for lack of an answer and never publishes a patch nobody accepted.

## Decision

The code owner decides. The code owner is the expert while the expert stage ran and delivered, until it fails for good. Otherwise the implementer owns the build: under `no`, and after an expert failure. The code owner answers each review patch as accept or retire, undoes each retired patch by editing the file, answers the review worker's counter-arguments, and corrects a failed final verification in at most three rounds.

The run state records the owner in the `code_owner` field of `implement-run@1`, with the values `expert` and `implementer`. Under `no` the coordinator records nothing, because the answer alone names the implementer, and a later rerun with `--expert auto` or `ask` must give the build to its expert. It emits `implementer` when the expert fails for good: during its stage (the code from before the stage is restored), or later (the accepted changes of its closed stage stay, and the open list of that round goes to the implementer as a fresh list). The field survives a rerun, so a rerun keeps the implementer as owner. The implementer answers through the card `sai/commands/implement/review-patch-list.md`, and its reports are validated with `--command implement`. As owner the implementer edits only the product, and the out-of-scope-fixes policy does not widen that surface.

When the implementer, its replacement included, fails for good as code owner, the build stops with no final commit and no publication. In the review stage, the patches of that stage are undone first.

## Alternatives Considered

- The review worker decides open disagreements when no expert exists: rejected by the user in favor of the code owner, because the review worker is not the author of the code.
- The user decides open disagreements: rejected, because it adds a question to every build with `no`.
- A failed final verification stops at once under `no`, as before: rejected, because the implementer is still available to correct it.

## Consequences

Each build has exactly one code owner at every point, read from the expert answer and the run state, and the same rule covers the expert and no-expert cases. Under `no` the author of the code has the last word on its own patches; open disagreements are reported in the closing report and in the pending findings of the request to compensate.

The accepted trade-offs are that the author of the code decides on its own patches when no expert exists, and that a fix the user commits by hand after a failed verification under `no` starts a new build and leaves the earlier temporary commits unsquashed, as already happens with `auto` and `ask`.

## Provenance

Change `build-always-reviews`, decision "The code owner has the last word on the build review".
