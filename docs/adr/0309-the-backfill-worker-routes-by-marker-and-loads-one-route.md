# ADR 0309: The backfill worker routes by marker and loads one route

## Status

Accepted.

## Context

`sai/commands/backfill/worker.md` loaded `instructions.md` (30.6k) unconditionally and carried both of its continuations inline. The archive correction worker, created with `--fix-delta-headers`, never runs Phases 1–5, yet loaded about 93k for a 1.4k section. Every ordinary run loaded the Direct Build execute and correction text it can never receive, because only the Direct Build coordinator and `/sai-archive` send those markers.

## Decision

`backfill/worker.md` is a router. It keeps the envelope stripping (protocol, chat-language, and `--transfer-dir` lines), the marker recognition with where each marker is valid, the report fields, the draft transfer, and the write scope, then loads only the file of the route the first line selects:

- no marker, or `--direct-build-prepare` on a creation message: `instructions.md`;
- `--fix-delta-headers <change-name>` on a creation message: `steps/delta-header-fix.md`, which carries the requirement-level existence rule itself;
- `--direct-build-execute` on a continuation, and the correction continuation after an executed order: `steps/direct-build-execute.md`.

The callers send the same markers as before.

## Alternatives Considered

- Keep one card with every route inline: each route pays for the others on every run.
- One worker per route: more agents to install, project, and dispose, for routes that share the same drafts and transfer directory.

## Consequences

The archive correction worker loads the router and a 2.2k step instead of the whole procedure, and an ordinary run no longer loads the execute order. A route's text has one home, so callers cite the step file instead of a worker section.

## Provenance

Change `backfill-prompt-standard`, decision "B.17 — `worker.md` routes by the message's first line; each route loads only its own file".
