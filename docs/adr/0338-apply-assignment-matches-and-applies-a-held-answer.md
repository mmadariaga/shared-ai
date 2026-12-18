# ADR 0338: `apply-assignment` matches and applies a held assignment answer, with a read-only retry

<!-- adr-index: refs 0239, refs 0223 -->

## Status

Accepted. Refs ADR 0239 (the no-op keep it now verifies) and ADR 0223 (publication auto-approval does not cover assignment).

## Context

The assignment start was a fixed compare-then-call sequence written in prose: `inspect-assignment`, compare the issue, actor, and assignees with the approved context, then `propose-assignment` and `assign` (or a read-only keep proposal and `verify-assignment`), then a separate `verify-assignment` that repeated the verification `assign` already ran. A retry after `uncertain` required the model to copy four fields into `verify-assignment`. The per-issue advance approval had no live producer once the round's set-level answer was the only held answer.

## Decision

`to-backlog.js apply-assignment` takes `{provider, reference, answer: assign|keep|replace, expected_actor?, expected_assignees, verify_only?}` and returns `{status, outcome: started|ask|uncertain|rejected, verified, reason, issue, actor, assignees, parent}`. It is implemented once (`sai/tools/backlog-apply-assignment.js`) over each provider's existing four verbs and listed in every registry entry's capabilities. It writes only when the inspected issue, actor, and assignees match the approved context; `keep`, and `assign` with the actor already the sole assignee, are verified read-only; a mismatch returns `ask` and writes nothing; without `expected_actor` it binds and returns the inspected actor (an intent answer). `verify_only: true` inspects and never writes: it is the Retry after `uncertain`. The step's held-answer contract is one `## Set-level answer` section; the per-issue advance approval retires. The existing four verbs keep their contracts.

## Alternatives Considered

- Keep the prose sequence and only drop the duplicate verification: the recheck stays a model obligation and a retry still copies fields by hand.

## Consequences

A slice with a held answer makes two SAI tool calls (`inspect-assignment-set`, `apply-assignment`) instead of four or five, and one provider verification fewer. The no-write guarantees on a mismatch and after `uncertain` are enforced in code and tested per provider.

## Provenance

Change `backlog-assignment-prompt-standard`, decisions "BIS.3 — A held answer is applied by one tool verb, `apply-assignment`", "BIS.5 — One `## Set-level answer` section replaces Advance approval, the no-op keep paragraph, and the intent paragraph", and "BIS.9 — `apply-assignment` takes `verify_only` for Retry after `uncertain` or an unverified result".
