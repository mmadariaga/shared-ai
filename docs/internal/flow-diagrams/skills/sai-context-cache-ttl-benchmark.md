# `sai-context-cache-ttl-benchmark` skill

| | |
|---|---|
| Kind | Skill, also a slash command (`/sai-context-cache-ttl-benchmark`); `disable-model-invocation: true` |
| Size | Always loaded: 35.9k; with every on-demand file: 35.9k. |
| Sources | `skills/universal/sai-context-cache-ttl-benchmark/SKILL.md`, `measurement.md` |
| Tools | `cache_ttl.js` (runner), `engine.js`, `adapters.js`, `warming_override.js` (`status`, `apply`, `verify`, `restore`), beside the installed skill |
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

**Prompts:** Always loaded: 48.2k; with every on-demand file: 48.2k.

```mermaid
flowchart TD
    subgraph WR["commands/{harness}/sai-context-cache-ttl-benchmark.md (0.5k)"]
        W["Read SKILL.md (11.1k) (project, then global)<br/>Session id: CLAUDE_SESSION_ID (Claude Code)"]
    end
    W --> P1
    subgraph SK["skills/universal/sai-context-cache-ttl-benchmark/SKILL.md (11.1k)"]
        P1["§ Prepare<br/>read measurement.md (11.9k) first<br/>1. mode main or subagent · exact session id (missing → stop)"]
        P1 --> P2["2. subagent: same-model child, kept for the run<br/>(Claude Code: Agent general-purpose, no model override)"]
        P2 --> P4>"4. cache_ttl.js --inspect (no model request)"]
        P4 --> WO1>"§ Warming override<br/>1. status (record-found → restore)"]
        WO1 --> WO2(["2. cache-warming.md (24.8k) · permission to write .sai/settings.local.jsonc"])
        WO2 -->|declined| STOP["Stop, nothing written"]
        WO2 -->|granted| WO3>"3. apply · 4. stop own waits, dispose armed agents → verify"]
        WO3 --> ST(["§ Start<br/>show tool, mode, model, parameters, limits ·<br/>billable, hours long, no other interactions: consent?"])
        ST -->|yes, opencode| OC>"§ opencode<br/>runner in background --acknowledge-consumption ·<br/>answer each probe OK"]
        ST -->|yes, Claude Code| CC>"§ Claude Code<br/>runner start → wait step (background Bash cache-ttl-wait) →<br/>end turn → notification / SendMessage = probe → record"]
        CC -->|"next wait"| CC
        OC & CC --> CL["§ Close<br/>warming_override.js restore · report.json, summary.md"]
        ST -->|declined| CL
    end
```

`restore` is the last tool call before the final report on every path that
applied the override (declined plan, success, failure, cancellation). On Claude
Code a missing `run_in_background`, transcript usage, or `SendMessage` is a
capability gap: `cache_ttl.js finish --unavailable` and stop. A killed
background wait leaves its sample incomplete, never a MISS. Never combine main
and subagent observations.

> **Links:** [sai-cache-warmer](sai-cache-warmer.md) (another warming activity that invalidates a run)

## Load tree

Root: `skills/universal/sai-context-cache-ttl-benchmark/SKILL.md`, installed as `skills/sai-context-cache-ttl-benchmark/SKILL.md`. Always loaded: 35.9k; with every on-demand file: 35.9k.

Raw `fetch.js` output:

```text
skills/sai-context-cache-ttl-benchmark/SKILL.md  (11.1k)
  sai/policies/cache-warming.md  (24.8k)
```

```mermaid
flowchart LR
    N0["skills/sai-context-cache-ttl-benchmark/SKILL.md (11.1k)"]
    subgraph ALWAYS["Always loaded"]
        N1["policies/cache-warming.md (24.8k)<br/>prompt-cache warming"]
    end
    N0 --> N1
```

## Links

| Node | Page |
|---|---|
| `sai-cache-warmer` | [skills/sai-cache-warmer.md](sai-cache-warmer.md) |
