# ADR 0272: Native-picker restatements at call sites are guardrails

## Status

Accepted.

## Context

`sai/policies/remember.md` § Closed-choice prompts is the single source for presenting a closed choice through the harness-native picker (`AskUserQuestion` on Claude Code, `question` on opencode), and it is loaded by most commands. Seventeen prompts still restate the picker, with its per-harness tool names, at the point where they ask a closed-choice question. A pruning pass that applies the single-source rule would delete these restatements.

In practice agents often present a closed choice as plain text when only the policy names the picker.

## Decision

A call site that asks a closed-choice question keeps its "through the harness-native picker (`AskUserQuestion` on Claude Code, `question` on opencode)" restatement, even where `remember.md` is loaded. It is a guardrail against a known failure, not duplication, and pruning passes leave it in place. A pointer that replaces a copied selector, such as `steps/route-selector.md` § Leave selector (`Parar`), keeps the picker clause at the call site.

## Alternatives Considered

- **Point to `remember.md` alone.** Rejected: the restatement exists because the policy alone does not keep agents on the picker.

## Consequences

- The picker clause is accepted repetition across cards, steps, and policies; the policy stays the source of picker capacity and the plain-text fallback.

## Provenance

Change `explore-turn-check-pruning`, decision "Keep the native-picker mention everywhere".
