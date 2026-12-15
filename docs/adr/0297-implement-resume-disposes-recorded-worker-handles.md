# ADR 0297: Implement resume disposes recorded worker handles

<!-- adr-index: amends 0210 -->

## Status

Accepted.

## Context

ADR 0210 accepts that handles lost to a context compaction are not disposed, on the premise that handles live only in conversation state. The implement segment records each worker's handle in `implement-run@1` (`record ref=worker`), and after a compaction it created `resume` workers while the old ones could still be alive.

## Decision

Before Implement creates a worker with reason `resume`, it disposes the role's last recorded handle from the run view in one same-turn batch: the stop call of the worker lifecycle and `retire-handle` on the report directory taken from `run.report_dirs`. A watch launched before the compaction is conversation state and is not stopped. `No task found`, `none`, or an already-ended worker counts as disposed and spends no attempt; any other failure prints one notice and the run goes on. An opencode-routed worker's `Bash` task id is conversation state too, so its handle is only retired. On opencode, a recorded handle's last `warming:` is taken as `true` for the `dispose`-message rule when `dispose-shells.js` answers `none`. The lifecycle's lost-handle outcome now skips only a handle that neither the conversation nor the run state holds. Other coordinators keep conversation-only handles and add no run-state record.

## Alternatives Considered

- Record handles for every coordinator: adds store state ADR 0210 avoided, for runs that rarely resume.
- Keep skipping recorded handles: a revived old worker can keep writing beside its replacement.

## Consequences

A resumed implement run never has two live workers of one role. The `retire-handle` record makes a revived opencode turn harmless even when its shell cannot be reached.

## Provenance

Change `agent-subagent-protocol`, decision P.8.
