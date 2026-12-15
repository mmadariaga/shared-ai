# ADR 0256: Load budget dispatch policies lazily at the first dispatch

<!-- adr-index: amends 0131 -->

## Status

Accepted.

Amends [ADR 0131](./0131-canonicalize-opencode-budget-skill-behavior.md): the OpenCode budget skills no longer carry the Fetch of their matching `sai/policies/*-agent.md` policy; the agent files are its only loaders.

## Context

Every command that loaded the `budget` skill paid for the full budget-agent policy chain on its first turn, before any agent was dispatched: about 100k characters across `worker-report-transport.md`, `cache-warming.md`, `worker-lifecycle.md`, `explore-agent.md`, `opencode-dispatch.md`, `executor-agent.md`, and `budget-agent.md`. The fetch tree of `sai/commands/explore/body.md` hid most of that cost behind the `budget` skill, whose closure the tree stops at. In the measured opencode history of ten days, most `/sai-explore` sessions read the worker lifecycle and cache-warming policies while only a minority dispatched any budget agent, and none dispatched one before its first answer.

## Decision

The lazy rule lives in the `budget` skill and its bindings, so it applies to every command that uses them, not only `/sai-explore`: one edit point, and the saving reaches every coordinator. In each of the six bindings, the fetches of `opencode-dispatch.md`, `worker-report-transport.md`, `cache-warming.md`, and `worker-lifecycle.md` are conditional (`Fetch?`), read only before dispatching, continuing, or disposing their agent, and only when the policy is not already in context; `skills/universal/budget/SKILL.md` keeps loading the three bindings, and the binding text that names the subagent, the dispatch mode, and the spawn prompt stays always loaded. The bindings no longer load the policies that describe the subagent's own contract (`explore-agent.md`, `executor-agent.md`, `budget-agent.md`): the agent files remain their only loaders. The explorer two-phase startup rules of `/sai-explore` moved to `sai/commands/explore/steps/explorer-dispatch.md` and load with `Fetch?` before the first explorer dispatch. Claude Code and opencode follow the same rule.

## Alternatives Considered

- **An explore-only rule that loads the budget skill at the first dispatch.** Rejected: every other command would keep paying the hidden chain.

## Consequences

- A session that dispatches in its first turn saves little; the saving lands on short sessions and sessions that never dispatch.
- Every command that uses the `budget` skill inherits the rule from the bindings, so no command needs its own edit.

## Provenance

Change `lazy-budget-policies`, decision "The lazy rule lives in the `budget` skill and its bindings".
