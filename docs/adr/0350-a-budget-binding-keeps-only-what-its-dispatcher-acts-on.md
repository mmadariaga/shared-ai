# ADR 0350: A budget binding keeps only what its dispatcher acts on

<!-- adr-index: refs 0202, refs 0256 -->

## Status

Accepted. Refs ADR 0202, which keeps one live explorer per coordinator and lets agents warm their own prompt cache, and ADR 0256, which loads the budget dispatch policies lazily.

## Context

Every budget binding (`skills/{claude,opencode}/budget-{executor,explorer,subagent}/SKILL.md`) sends its dispatcher to `subagent-coordinator.md` § Budget helpers, § Continue, and § Dispose before it dispatches, continues, or disposes the agent, and the explorer and subagent bindings send a disposing dispatcher to `cache-warming.md` § The switch. Their § Warming and dispose sections still restated both: the one-shot dispose, the one live explorer and its dispose points, and who adds the warming switch. The Claude § Execution contract and § Task contract listed the agent policy's rules to a dispatcher that never applies them.

## Decision

A binding keeps what its dispatcher acts on and finds in no source it has already loaded: the spawn prompt, the obstacle rule, the route and dispatch calls, the model resolution, who reads § The switch, that parallel searches start additional explorers, that the executor has no tool-call cap, and that the subagent stops after about 30 tool calls and reports what remains. The dispose after a one-shot result, the one live explorer for sequential searches and its dispose points, and the switch rules come from `subagent-coordinator.md` § Budget helpers and `cache-warming.md` § The switch; the route-start dispose of explorers comes from `sai/commands/explore/body.md`. § Execution contract and § Task contract stay as sections.

## Alternatives Considered

- Keep the restatements: every `budget` load carries them three times, and `cache-warming.md` says bindings never restate § The switch.
- Delete § Execution contract: the section is required, and "no tool-call cap" is dispatcher information (BA.2 B).

## Consequences

A `budget` load drops from 12.4k to 10.9k on Claude Code (12.5k to 11.4k on opencode), and a `budget-ro` load from 6.1k to 5.6k. Dispatchers send the same messages and envelopes, apply the same switch rules, keep one live explorer per coordinator run, and dispose at the same points.

## Provenance

Change `budget-agents-prompt-standard`, decisions "BA.2 — Executor binding: § Warming keeps its one instruction; § Execution contract keeps only the cap", "BA.6 — Explorer binding: § Warming and dispose keeps only what § Budget helpers and § The switch do not say", and "BA.9 — Subagent binding: § Warming and § Task contract keep what the dispatcher acts on".
