# ADR 0305: The report directory call answers the route of each creation

<!-- adr-index: amends 0221; amends 0240; amends 0304; refs 0268 -->

## Status

Accepted.

## Context

Before every creation of a worker or helper, a replacement included, a coordinator ran two calls at the same moment: the route query of the other harness's dispatch tool (`opencode-dispatch.js route` from Claude Code, `claude-dispatch.js route` from opencode, ADRs 0221 and 0240) and `subagent-reports.js open` for the new agent's report directory. To run the query, each binding resolved and read § Route of its dispatch policy in path mode, and the three Claude Code budget skills restated the same step. `open` already took `--harness`, which is the value that selects the route query.

## Decision

`subagent-reports.js open` takes `--agent <name>` and `--cwd <project-root>`. With `--agent`, it runs the `route` function imported from the dispatch module of the calling harness (`--harness claude`: `opencode-dispatch.js`; `--harness opencode`: `claude-dispatch.js`), never a copy of it, before it creates the directory, and adds `route`, `cause`, and `notice?` to its answer beside `dir`. A helper directory opened with `--parent` takes `--agent` only beside `--harness`, the dispatcher's own harness, which then selects the route query alone. `sai/policies/subagent-coordinator.md` § Directory and expected file states the call once with the rules that go with it: never decide the route yourself, print a `notice` once, ask again for every creation, and keep the creation route for every continuation. Both binding templates create on the route `open` answered and read no § Route; the dispatch policies' § Route keeps only the meaning of the answer. Cards that spell their own `open` call (Plan, Implement, Direct Build) add `--agent`. The `route` subcommands stay, for a directory the coordinator did not open: a worker directory another tool opened (Plan's `plan-open`, Implement's opening verdict) and an explorer's handed directory (Plan's research directory).

## Alternatives Considered

- Keep the separate route query: one extra tool call per creation and a path-mode read of § Route per agent, for no extra information.
- Copy the route logic into `subagent-reports.js`: two sources of the routing rules.

## Consequences

One tool call fewer per creation, replacements and Claude Code helpers included, and no § Route read per creating agent; no model turn is saved, because both calls could already share a batch. `subagent-reports.js` depends on the two dispatch modules, loaded only when `--agent` is given.

## Provenance

Change `agent-subagent-protocol-prompt-standard`, decision "P.27 — `open --agent` answers the route; the separate route query goes from the creation path".
