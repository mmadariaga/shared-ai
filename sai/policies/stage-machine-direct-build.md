# Stage Machine — Direct Build Run State

Fetch `@sai/policies/stage-machine.md` and follow it for the store, and
`@sai/policies/stage-machine-explore.md` for the Explore movement this machine
rides on.

## Direct Build run state

`direct-build-run@1`, on the shared run core, lives in the
explore session beside `explore-slice@1` and holds the identifiers and paths of one
slice's Direct Build run (`sai/commands/explore/direct-build-coordinator.md` § Run
state names its events). Its `checkpoint` of a route item (`build-implement`,
`backfill`, `archive`) is accepted only when the state that item needs is stored, and
a `goto` to a later item is accepted only for a checkpointed one; an accepted rewind
cuts the later checkpoints in the same session-file write. The run state follows the
slice cursor: `goto` to `pending`, a `content` amendment, a reopened slice, and a
re-registration that drops the slice's cursor discard it, a metadata amendment, `fail`,
`cancel`, and `resume-direct-build` keep it, a Direct Build slice that starts fresh
clears every earlier one, and `node <sai-state-path> reset --note "reset the Direct Build run" <id> direct-build-run@1` (run beside
the explore resets at each `/sai-explore` invocation) clears it all. `/sai-direct-build`
writes none of it, and a failed store write leaves the run state in the conversation.
