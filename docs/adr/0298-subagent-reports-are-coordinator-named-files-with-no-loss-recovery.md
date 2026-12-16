# ADR 0298: Subagent reports are coordinator-named files with no loss recovery

<!-- adr-index: supersedes 0234, amends 0214, amends 0231, amends 0295 -->

## Status

Accepted.

## Context

The agent ↔ subagent protocol was built while opencode lost subagent notifications (ADRs 0219, 0231, 0234). Every report travelled as a `{path, sha256}` reference the worker chose and returned; the coordinator checked the hash, recorded each reference in a `.sai-accepted` ledger, and recovered undelivered references by scanning the directory. Progress and terminal reports were told apart by a `progress-` file-name prefix. Each layer cost tool calls and coordinator rules. Modern harnesses (opencode 2.5.1, Claude Code 2.1.347) deliver handbacks and messages; the user set that as the design premise.

## Decision

Reports stay files, but the coordinator names each one. Every message to a worker opens with `--report-dir <dir>` and `--report-file <role>-<n>.json`; the worker validates and saves its answer with `subagent-reports.js put --exclusive --command <cmd>` into that file (written once, exclusively) and ends its turn with a closing line. On the handback the coordinator runs `receive --dir --path <expected> --command <cmd>`: no hash, no ledger, no `already`, and the kind comes from the content (`event` → progress, `status` → terminal, both or neither invalid). A missing expected file is an invalid report under the unchanged ladder (same worker once, then replacement, budget of 3; the expert keeps its single re-ask). `sai-state emit --progress` reads the same named file without `--report-hash`. Budget agents save into the named file without `--command`, and the dispatcher reads it directly (`accept` is gone). No protocol path recovers a lost notification, handback, or tool result. Content hashes of shared artifacts (`research_files`, `draft_references`, `corrected_documents`, `materialize`) stay.

## Alternatives Considered

- Keep the reference and ledger: pays a hash, a ledger write, and recovery rules on every report for a loss no current harness shows.
- Let the worker choose the file name: rejected by the user; correlation would need bookkeeping again.
- Drop validation: rejected (P.9); tools read validated fields directly.

## Consequences

Coordinators and workers lose the reference, ledger, duplicate, and undelivered-report rules. A lost notification is no longer recovered on its own; it surfaces only through the hang watch of ADR 0299. Validation still happens at `put --command` and at `receive`.

## Provenance

Change `agent-subagent-protocol-redesign`, decisions "P.9 — Report validation stays", "P.11 — Per-worker directory as the liveness signal, exact expected file as the completion trigger", "P.13 — The worker's handback is a closing line; the coordinator receives the expected file without a hash", "P.19 — The expected file holds a progress or a terminal report; the kind comes from its content", and "P.25 — Budget agents: simplified transport, no watch of their own".
