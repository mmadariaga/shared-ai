# ADR 0368: The watch reports a saved report whose handback did not arrive

<!-- adr-index: amends 0299 -->

## Status

Accepted.

## Context

ADR 0299 detects a hung worker by directory activity, a ping, and a grace window, and it states that the watch never delivers a report: the worker's closing line is the only completion trigger. Claude Code tells a subagent that plain text at the end of its run is not delivered, and only `SubagentHandback` reaches the caller. A Haiku worker ended with the text `Saved <name>.` and delivered only after a harness reminder. When the notice is lost, the coordinator's watch counts the saved report as ordinary activity, so the 20-minute window restarts with the report already on disk and the coordinator waits 20 minutes or more.

## Decision

Correct the closing contract and add the watch result, both in one change. A subagent (a routed worker, the expert, or a budget helper) delivers its closing line through `SubagentHandback` when its session offers that tool, after `put` has saved the report; on Claude Code a refused call is sent with `SendMessage` to the launching agent, and a session without that tool ends its turn with the line as text. The `subagent-reports.js watch` command accepts `--path <expected report>`. Once the expected report exists, the watch waits until the file has stayed unchanged for 60 seconds, then ends with `ended: delivered` and the report path. From then on it never ends `active` or `timeout`, and it ends `closed` if the directory disappears. The margin is a constant of the tool with no option to configure it. Use a 60-second margin: in 32 measured deliveries the notice followed the last `put` within 10 seconds.

`delivered` states only that the file exists. `receive` still validates the report, and an invalid report follows the existing rule. The coordinator receives the file on whichever comes first, the notice or `delivered`, and ignores a late notice or a late `delivered` for a report it already received. A continuation may follow a report received through `delivered`, valid or not.

## Alternatives Considered

- Correct only the closing contract: rejected because a lost notice would still leave the coordinator waiting 20 minutes or more.
- Add only the watch result: rejected because it keeps an instruction that contradicts Claude Code and adds a minute of waiting to every lost notice.

## Consequences

The watch no longer waits for a closing line to receive a saved report, and a lost notice costs about one minute instead of the full window. The 20-minute window, the ping, the 5-minute grace, and `receive` as the only validation of a report stay as ADR 0299 states them. The statement of ADR 0299 that the watch never delivers a report is replaced by the `delivered` result.

The accepted trade-offs are that the watch gains logic for a stall that the retained session records do not show, since the user observed it and its session was not found, and that a lost notice costs about one minute of waiting before the coordinator acts.

## Provenance

Change `deliver-worker-report-notices`, decisions "Correct the closing contract and add the watch result, both in one change." and "Use a 60-second margin."
