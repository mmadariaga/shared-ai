# `sai-context-cache-ttl-benchmark` skill

| | |
|---|---|
| Kind | Skill, also a slash command (`/sai-context-cache-ttl-benchmark`); `disable-model-invocation: true` |
| Size | Always loaded: 10.7k; with every on-demand file: 10.7k. |
| Sources | `skills/universal/sai-context-cache-ttl-benchmark/SKILL.md` |
| Tools | `cache_ttl.js` (runner; contract: `cache_ttl.js --help`, per step subcommand too), `engine.js`, `adapters.js`, `warming_override.js` (`status`, `apply`, `verify`, `restore`; contract: `warming_override.js --help`), beside the installed skill |
| Wrappers | `commands/{claude,opencode}/sai-context-cache-ttl-benchmark.md` (read the SKILL.md; the Claude Code wrapper adds the `Session id` line) |
| User page | [`docs/commands/sai-context-cache-ttl-benchmark.md`](../../../commands/sai-context-cache-ttl-benchmark.md) |

## Role

An explicit experiment that measures the observed context-cache lifetime with
timed probes, in the invoking conversation (`main`) or a same-model subagent
(`subagent`). On opencode the runner drives the probes through the session API;
on Claude Code the session drives them itself (inverted control: each background
wait's notification, or a `SendMessage`, is the probe). While it measures, a
warming override turns SAI cache warming off for the project, and it is restored
whatever ends the run.

## Flow

**Prompts:** Always loaded: 11.2k; with every on-demand file: 30.1k.

```mermaid
flowchart TD
    subgraph WR["commands/{harness}/sai-context-cache-ttl-benchmark.md (0.5k)"]
        W["Read SKILL.md (10.7k) (project, then global)<br/>Session id: CLAUDE_SESSION_ID (Claude Code)"]
    end
    W --> P1
    subgraph SK["skills/universal/sai-context-cache-ttl-benchmark/SKILL.md (10.7k)"]
        P1["§ Prepare<br/>1. mode main or subagent · Claude Code capability check (gap → report, stop) ·<br/>exact session id (missing → stop)"]
        P1 --> P2["2. subagent: same-model child, kept for the run<br/>(Claude Code: Agent general-purpose, no model override)"]
        P2 --> P4>"4. cache_ttl.js --inspect, new private --out (no model request)"]
        P4 --> WO1>"§ Warming override<br/>1. status (record-found → restore)"]
        WO1 --> WO2(["2. permission to write .sai/settings.local.jsonc"])
        WO2 -->|declined| STOP["Stop, nothing written"]
        WO2 -->|granted| WO3>"3. apply · 4. verify"]
        WO3 -.->|"session armed a wait, keeps an armed agent, or cannot tell"| CW["policies/cache-warming.md (19.0k)<br/>§ Stop your own wait (path mode)"]
        CW -.-> WO3
        WO3 --> ST(["§ Start<br/>show tool, mode, model, parameters, limits ·<br/>billable, hours long, no other interactions: consent?"])
        ST -->|yes, opencode| OC>"§ opencode<br/>runner in background --acknowledge-consumption ·<br/>answer each probe OK"]
        ST -->|yes, Claude Code| CC>"§ Claude Code<br/>runner start → wait step (background Bash cache-ttl-wait) →<br/>end turn → notification / SendMessage = probe → record"]
        CC -->|"next wait"| CC
        OC & CC --> CL["§ Close<br/>report.json, summary.md · warming_override.js restore last"]
        ST -->|declined| CL
    end
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class CW lazy
```

`restore` is the last tool call before the final report on every path that
applied the override (declined plan, success, failure, cancellation). On Claude
Code a missing `run_in_background`, transcript usage, or `SendMessage` is a
capability gap: before any session creation it is reported and stops the run
with no runner call; after Start, `cache_ttl.js finish --unavailable` records it. A killed
background wait leaves its sample incomplete, never a MISS. Never combine main
and subagent observations.

> **Links:** [sai-cache-warmer](sai-cache-warmer.md) (another warming activity that invalidates a run)

## Load tree

Root: `skills/universal/sai-context-cache-ttl-benchmark/SKILL.md`, installed as `skills/sai-context-cache-ttl-benchmark/SKILL.md`. Always loaded: 10.7k; with every on-demand file: 10.7k.

Raw `fetch.js` output:

```text
skills/sai-context-cache-ttl-benchmark/SKILL.md  (10.7k)
```

```mermaid
flowchart LR
    N0["skills/sai-context-cache-ttl-benchmark/SKILL.md (10.7k)"]
```

## Links

| Node | Page |
|---|---|
| `sai-cache-warmer` | [skills/sai-cache-warmer.md](sai-cache-warmer.md) |
