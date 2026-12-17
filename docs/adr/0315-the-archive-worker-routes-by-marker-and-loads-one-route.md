# ADR 0315: The archive worker routes by marker and loads one route

<!-- adr-index: refs 0309 -->

## Status

Accepted.

## Context

`sai/commands/archive/worker.md` loaded everything both of its stretches could need on every creation: `public-chat.md`, `instructions.md` (with `tool-resolution.md`, `tool-call-notes.md`, and `issue-origin-preservation.md`), `retirement-declaration.md`, `command-execution.md`, `safe-operations`, `commit-rules.md`, and `foreign-index-preservation.md`, about 73.8k with the fetch skill. The message stretch of `/sai-archive` and of the Direct Build final commit uses only `commit-rules.md`; the Direct Build execute order uses the three execution policies. The worker also declared a `needs_input` shape that neither route reaches, and, loading `public-chat.md` and receiving the chat-language line, it could write the commit message it returns as `summary` in the chat language or with the chat prefix, although the coordinator commits that `summary` verbatim. ADR 0309 made the backfill worker route by marker the same way.

## Decision

`worker.md` keeps only the common part: the contract, the chat-language lines it strips, the two markers and the altered-envelope rule, the report rule (never `needs_input`), and the non-normative-input rule. `--archive-commit-message` loads `steps/commit-message.md` (with `commit-rules.md`): the `summary` is the commit message, in English, with no prefix and no other text. `--direct-build-execute` loads `steps/direct-build-execute.md` (with `command-execution.md`, `safe-operations`, and `foreign-index-preservation.md`), which holds the closed order, its validation, draft materialization, steps 0–3 with `archive-plan.js declare` and `origin`, and the consumed-order rules, unchanged in substance. Tool paths resolve through the fetch skill in path mode.

## Alternatives Considered

- Keep one worker file and mark the route loads `Fetch?`: the execute order's procedure would still ride on every message stretch.
- Split the execute order into its own worker: a new matrix entry, agent file, and binding for both harnesses, while the Direct Build coordinator already sends both markers to one worker.

## Consequences

The message stretch loads about 13k beside the protocol instead of about 57k, and the execute order about 17k plus `safe-operations`. The commit message is English whatever the chat language. The Direct Build coordinator, its resume card, and `/sai-direct-build` send the same markers and are unchanged.

## Provenance

Change `archive-prompt-standard`, decision "A.22 — `worker.md` routes by marker; each route loads only what it uses", decision "A.21 — The message stretch's `summary` is the commit message: English, no prefix, chat-language lines ignored", and decision "A.20 — The archive command drops the `needs_input` path".
