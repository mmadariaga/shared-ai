# ADR 0277: `explore-slice@1` owns the slice set's route state

## Status

Accepted.

## Context

Explore kept a conversation mirror of the slice set beside the `explore-slice@1` machine: `last_crystallization_set`, `completed_changes`, `active_change`, and `pending_slices` copied the machine's inventory; `route_choice_reply_pending` was set and cleared but never read; `publication_withheld`, the conversation `branch_strategy`, and the Direct Build continuation variables (`direct_build_continuation_prompted`, `_answer`, `pending_direct_build_change`) held answers the route depends on. A context compaction loses conversation state. With an earlier recorded publication `yes` and a branch creation skipped after a failure, losing `publication_withheld` would push the current branch, which the gated-publication rule forbids. The continuation resolver lived in prose, in two files.

## Decision

The machine is the single owner. Its `run` view carries `set`, `active`, `pending`, `publication`, `withheld`, `branch_strategy`, `continuation`, `route_requested`, and `moves`. New intents: `publication-withhold` lowers the set's publication answer to `no` and never raises it; `continuation --set value=<yes|no>` records the latest continuation answer; `route-request` records a request to choose another route, consumed by the next archive `complete` or an accepted `route-choice`. The archive `complete` resolves and returns `continuation: auto_continue | route_choice | set_complete`, and `auto-continue` is accepted only after `auto_continue`. The new fields share the publication answer's lifetime. `steps/slice.md` and `steps/pipeline-selector.md`, which restated the machine, are retired; the conversation keeps only `slice_branches`.

## Alternatives Considered

- **Keep the conversation mirror.** Rejected: it duplicates the machine and is lost on compaction.
- **A new machine version.** Rejected: the fields are additive and older records load with their defaults.

## Consequences

- A compaction loses no answer that gates a push, an automatic start, or a route.
- The prompts read the `run` view and point to `--help explore-slice@1` for rejections and transitions.
- `explore-slice@1` stays the machine id.

## Provenance

Change `explore-route-selection-pruning`, decision "D4 — the machine is the single source", with "D24 — publication_withheld moves into the machine" and "D28 — Direct Build continuation state into explore-slice@1".
