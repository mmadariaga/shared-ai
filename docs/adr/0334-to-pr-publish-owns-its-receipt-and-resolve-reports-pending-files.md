# ADR 0334: `to-pr.js publish` owns its receipt and `resolve` reports pending files

<!-- adr-index: refs 0217 -->

## Status

Accepted. Refs ADR 0217.

## Context

Each publication ran `prepare` only to create a private temporary directory and copy its receipt path into `publish`, which already wrote that receipt exclusively and returned it in every result. Each run also opened with `collect {}` only to read `pending`, although `resolve` already ran the same collection internally and kept only the remotes.

## Decision

`publish` (attended and `--unattended`) takes `harness` (`claude` or `opencode`) instead of `receipt`, creates a new private `to-pr-` directory per call through `temp-root.js`'s `makeTempDir`, writes the receipt there with the exclusive `wx` flag, and returns `receipt` as before. A `receipt` field on `publish` is rejected with a message naming `harness`; `recover` and `resume` keep taking the returned receipt. The `prepare` verb retires. `resolve` adds `pending` (the porcelain status its internal collection reads) to its result, every other field unchanged, so the skill announces pending files from `resolve` and the opening `collect {}` goes. `target` and `authorization-target` are unchanged.

## Alternatives Considered

- Keep `prepare` and the opening `collect`: two tool calls per run whose only output the model copied or the tool already held.

## Consequences

A publication run makes two SAI tool calls fewer, standalone and under `/sai-plan` and `/sai-build`. A new receipt per attempt, never overwritten, is now enforced in one place.

## Provenance

Change `to-pr-prompt-standard`, decisions "TP.14 — `publish` creates its own receipt; `prepare` retires" and "TP.17 — `resolve` returns `pending`; the opening `collect {}` goes".
