# ADR 0373: Unattended runs publish by default

<!-- adr-index: refs 0372 -->

## Status

Accepted.

## Context

`/sai-plan`, `/sai-build`, and `/sai-archive` cannot run without a person answering their questions. `--unattended` lets them finish with no question, so each unanswered choice needs a default. Without a default for publication, a run that finishes unattended would end with its result unpublished, and the user would have to come back to publish it, which defeats the purpose of the flag. Publication, however, is the one action that is visible on a shared system, so the default has to be stated and bounded.

## Decision

When `--unattended` runs with no flag, recorded answer, or `yes`/`no` setting for publication, the run publishes by default:

- `/sai-plan` publishes a draft request for the plan.
- `/sai-build` publishes a request that is ready for review.
- `/sai-archive` pushes its branch under the push rule of `archive-plan.js push --unattended`: the push runs for a branch that has an upstream or is a change branch, and does not run for any other branch. `/sai-archive` never creates or updates a request.

The default is recorded like any other answer, so a retry reuses it, and the closing report lists it. The `to-pr.js` unattended guard still refuses a detached HEAD, the default branch, and a request already merged or closed, and a force push is never confirmed by `--unattended`. The defaults are stated in `sai/policies/unattended-run.md`, which the commands load when they run unattended.

## Alternatives Considered

- Not publishing by default: rejected, because the user wants the run to finish with its result published.
- Refusing to start without a publication answer: rejected, because every unattended run would then need a flag or a setting.
- A new request step in `/sai-archive`: rejected, because the request must stay as `/sai-build` left it.
- Always creating, or never creating, a change branch for an issue: rejected in favor of keeping a feature branch that already carries the issue id.

## Consequences

One `--unattended` flag authorizes the push and the request publication of the run without further confirmation. A change branch created from another issue's branch carries that branch's unmerged commits into the request. An unattended `/sai-archive` pushes only a branch that the run can classify as a change branch or that already has an upstream, so an unclassifiable or unrelated branch stays local.

## Provenance

Change `add-unattended-mode`, decision "Publication is the unattended default".
