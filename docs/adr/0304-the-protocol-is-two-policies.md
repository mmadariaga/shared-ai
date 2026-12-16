# ADR 0304: The agent ↔ subagent protocol is two policies, with the schema in the validator's help

<!-- adr-index: refs 0214, refs 0273, refs 0288 -->

## Status

Accepted.

## Context

A coordinator loaded `worker-lifecycle.md` and `worker-report-receiver.md` (about 38k with the transport policy) to run its workers; a worker loaded `worker-report-author.md` and often `worker-report-transport.md`, whose § Role fields restated the validator's table. Budget agents had their own `worker-report-budget.md`.

## Decision

`sai/policies/subagent-coordinator.md` is the single source of the coordinator side (directory and expected file, watch, receive, invalid reports and hung workers, continue, dispose, budget helpers) and `sai/policies/subagent-worker.md` of the worker side (envelope, save and close, long commands, ping, shell hygiene, liveness, budget agents). The report schema and every command's role fields live in `worker-report-validator.js validate --help` (ADRs 0273, 0288). The two standalone binding templates keep only the harness calls and fetch `subagent-coordinator.md`. `worker-lifecycle.md`, `worker-report-receiver.md`, `worker-report-transport.md`, `worker-report-author.md`, and `worker-report-budget.md` are deleted and declared retired paths of the manifest on both harnesses.

## Alternatives Considered

- One policy for both sides: every worker would load the coordinator's rules.

## Consequences

Measured start loads fall on both harnesses, for example the implement coordinator from about 164k to 138k characters and the GREEN worker from about 52.6k to 36.7k (`test/build-load-cap.test.js`).

## Provenance

Change `agent-subagent-protocol-redesign`, decision "P.20 — Two protocol policies, the schema in the validator's help, bindings with harness calls only".
