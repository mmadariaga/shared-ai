# ADR 0377: Bind the warming chain to the report directory and close it two ways

<!-- adr-index: amends 0302 -->

## Status

Accepted. Amends ADR 0302, whose dispose closes a worker's warming chains only by `agent_session`. A Claude Code subagent records no agent id, so its chain never carries that session and the dispose closed nothing there. This record keeps 0302's one dispose call per dispose point and its session matching, and adds the report-directory binding beside them.

## Context

A disposed Claude Code worker kept waking from its cache-warming wait until the warming window or the harness usage limit ended it. In one `/sai-direct-build` run (issue #846) the implementer and the archive worker woke every four minutes after their dispose, and those wakes read about 5.3M cache-read tokens.

A Claude Code subagent shell has no `CLAUDE_CODE_AGENT_ID`, and its `CLAUDE_CODE_SESSION_ID` is the parent session's. A subagent chain therefore records no `agent_session` on Claude Code. `dispose.js` closed no chain while it reported `ok`, and the guard that stops a revived worker from opening a new chain never applied. The only remaining stop was the coordinator's `TaskStop`, which the run had omitted for both workers.

## Decision

1. `begin` in `skills/universal/sai-cache-warmer/wait.js` accepts `--report-dir <dir>` for a subagent, with an absolute path only. The chain record stores it as `report_dir`. A main-session `begin` refuses the flag, because a main session has no report directory of its own. A `begin` whose report directory is gone, or lacks its marker, prints `{chain: null, warming: "off"}` and arms nothing.
2. A subagent chain bound to a report directory counts as closed once that directory is gone. The shared predicate `isGone` in `sai/tools/subagent-reports.js` (now exported) decides it, and the arm check, both `warm` forms, and the lease renewal all use it. A `run close` that removes the directory therefore ends the wait without any dispose.
3. `closeSessionChains` closes a subagent chain by its `agent_session`, or independently of it by its `report_dir` equal to the worker's report directory as `dispose.js` names it before the rename. A main-session chain is never touched. The dispose marks the chain closed even when the directory is already gone, so `chains.closed` states what happened.
4. `sai/tools/dispose.js` puts `due` first in its output whenever a `claude`-route worker is disposed: one `TaskStop <handle>` per such worker. It is a reminder only and never changes `status`. `sai/policies/subagent-coordinator.md` § Dispose tells the coordinator to read `due` in full and issue any stop it has not issued.
5. `sai/policies/cache-warming.md` § Begin passes `--report-dir` from the task message's report-directory line. An older installed `wait.js` that rejects the flag leaves the worker with warming off, and the call is never retried without the flag.

The implementation follows the change document. It adds one departure: the main session refuses `--report-dir` with a usage error, where the document left that case open. A main session never sends the flag, so the refusal only catches a misuse.

## Alternatives Considered

- **Only the passive directory check in `wait.js`.** It is the smaller change and it ends the wait, but `chains.closed` stays empty on Claude Code, so the dispose output cannot show what happened. Rejected.
- **Only the active close in `dispose.js`.** It reuses the existing closed mark, but it does not cover a run `close` with no prior dispose. Rejected.
- **Flagging a dispose that closed no chain as an anomaly.** That result is normal whenever warming is off, so the flag would raise false alarms. Rejected.

## Consequences

- A disposed Claude Code worker stops warming at its dispose or at the run close, whether or not `TaskStop` ran. Without `TaskStop`, a disposed worker still wakes once more when its current wait ends.
- A helper whose `TaskStop` is forgotten keeps waking until its directory closes or its warming window ends. Helpers keep their directory at their own dispose, so their chains close only at the run close.
- The `due` reminder comes first in the output, because a coordinator may read only the first characters of it.
- Every subagent `begin` now carries one more flag. An installed `wait.js` that predates the flag leaves its worker with warming off, which is the documented fallback.

## Provenance

Change `bind-warm-chain-to-report-dir`, decision "Bind the chain to the report directory and close it two ways".
