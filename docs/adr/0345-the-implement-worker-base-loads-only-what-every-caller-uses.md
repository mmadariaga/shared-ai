# ADR 0345: The implement worker base loads only what every caller uses

<!-- adr-index: refs 0341 -->

## Status

Accepted. Refs ADR 0341, the same trim of the Plan producers' shared base.

## Context

`sai/commands/implement/worker-common.md` serves the plan RED, the fix RED, GREEN, and the Direct Build implementer. It loaded `sai/policies/remember.md` (2.8k), whose only rules these workers use are the language skill and the OpenSpec direct-path rule, and two of whose rules (checkbox discipline, subagent delegation) contradict the base's own boundaries. It also loaded `sai/policies/repository-artifact-scope.md` (1.5k), whose widening never applies to a RED card and whose protections (published specs, ADR and DDR records) are out of a RED write surface.

## Decision

`implement/worker-common.md` fetches `token-efficient-languages` directly and states the OpenSpec direct-path rule in one line, instead of `remember.md`. `repository-artifact-scope.md` moves to `implement/green-worker.md` and `explore/direct-build-worker.md`, the two writers of production files, with the rule that their own allowed files are narrower and prevail. `code-quality-priority-stack.md` stays in the base for all four callers.

## Alternatives Considered

- Keep both policies in the base: every RED worker loads 4.3k of rules it cannot apply, two of them contradicting its boundaries.
- Move the quality stack too: its dependency ladder governs test helpers, and moving it would need a copied rule.

## Consequences

The plan RED and the fix RED load 4.3k less, GREEN and the Direct Build implementer 2.8k less; all keep English reasoning and artifacts and the direct-path rule. GREEN and the Direct Build implementer keep the protected surfaces. The Direct Build implementer's own chat-language rule still prevails.

## Provenance

Change `plan-red-worker-prompt-standard`, decisions "RW.12 — `implement/worker-common.md` loads the language skill and the OpenSpec direct-path rule instead of `remember.md`" and "RW.13 — `repository-artifact-scope.md` moves from `implement/worker-common.md` to the GREEN and Direct Build cards".
