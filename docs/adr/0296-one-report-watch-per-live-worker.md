# ADR 0296: One report watch per live worker

<!-- adr-index: amends 0219; refs 0234 -->

## Status

Accepted.

## Context

ADR 0219 recovers undelivered worker reports with a background `watch` of the report directory. The receiver policy launched the watch each time the coordinator started waiting, stopped it when the result arrived, and relaunched it with every continuation: two of the four coordinator calls around each result were watch bookkeeping. A running watch never offers a ledgered report again, because `receive` records each reference before the coordinator acts on it.

## Decision

One watch runs per report directory for as long as a worker of that directory is alive. It is launched with the first message sent to a worker of the directory, its creation message included, and a result does not stop it. A message is outstanding from the moment it is sent until an accepted report or a `needs_input` report answers it. A watch that ends with reports is relaunched after they are received; one that ends empty or `silent` is relaunched, or is an obstacle, only while a message is outstanding. With no message outstanding the end is no obstacle and nothing is relaunched; the next message relaunches the watch when none runs, and a message sent after such an idle stretch relaunches a watch that still runs, so the silence window counts from that message and an idle stretch never shortens a worker's window. The watch is stopped only at the dispose of the last live worker of its directory, in that dispose's same-turn batch with the stop call and `retire-handle`, and always before the directory is closed. A card whose writable paths change with a message (a new step's brief) relaunches the watch with the new paths file when it sends that message, because the watch reads the file once at launch.

## Alternatives Considered

- Keep the per-message launch, stop, and relaunch: costs two calls per result for no extra detection.
- Never stop the watch: a watch on a closed directory exits with an error and could race the directory removal.

## Consequences

Hung-worker detection and lost-report recovery are unchanged while a message is outstanding, and a silence while the worker has nothing to do is never an obstacle. The budget-agent dispatcher keeps its outstanding-message rule.

## Provenance

Change `agent-subagent-protocol`, decision P.6.
