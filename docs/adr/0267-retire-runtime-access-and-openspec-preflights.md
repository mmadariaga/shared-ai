# ADR 0267: Retire the run-time access and OpenSpec preflights

<!-- adr-index: refs 0102 -->

## Status

Accepted.

## Context

Every command load paid two checks before any work. `sai/policies/tool-access.md` asked the model to compare its declared capability profile with its live tool catalog, and `sai/tools/prereqs.js` (with `prereqs-check.md` and `prereqs-paths.md`) halted `/sai-explore`, `/sai-build`, and `/sai-deep-review` when the OpenSpec CLI, `openspec/`, or `schema: sai-workflow` was missing. The installer already projects the same profile into `allowed-tools`, agent `tools`, and opencode permission rules; `doctor` reports drift of those files; `setup` and `doctor` own the three OpenSpec checks. The model cannot verify effective permissions before a call, and the profile check had no outcome rule, so it cost about 8.6k characters and one or two calls per load and changed no decision.

## Decision

No card or agent file checks its capability profile or the OpenSpec prerequisites at run time. `tool-access.md`, `tool-access.js`, `prereqs.js`, `prereqs-check.md`, and `prereqs-paths.md` are deleted and retired from installs, and no wrapper or agent file names its capability profile. The installer, `setup`, and `doctor` keep the environment checks. A tool that is absent or denied, or a project without OpenSpec, surfaces as the harness's or the tool's own error at first use, and `sai/policies/obstacle-escalation.md` handles it; its § Permission denial already forbids editing permission rules or agent files to lift a denial. The direct-path rule for OpenSpec artifacts lives only in `remember.md`.

## Alternatives Considered

- **Keep the checks.** Rejected: they duplicate install-time guarantees and cannot see the run-time cases they were meant to catch.
- **Load `tool-access.md` only after a rejected call.** Rejected: beyond two guardrails that `obstacle-escalation.md` already states, it described harness internals the model does not need.
- **Move the OpenSpec check to the start of Direct Build.** Rejected: the route parks on the first OpenSpec failure and resumes at the same stage, so no work is lost.

## Consequences

- Each command load is shorter by the policy and tool reads and their calls.
- A missing OpenSpec in `/sai-explore` shows only when a route first needs it, possibly after a long conversation.
- The capability profile JSON files stay installed for tooling; no prompt reads them.

## Provenance

Change `explore-load-pruning`, decisions "Remove the capability profile check" and "Remove the OpenSpec prerequisite preflight".
