# `sai-cache-warmer` skill

| | |
|---|---|
| Kind | Skill, also a slash command (`/sai-cache-warmer`); `disable-model-invocation: true` |
| Size | Always loaded: 4.9k; with every on-demand file: 4.9k. |
| Sources | `skills/universal/sai-cache-warmer/SKILL.md` |
| Tool | `skills/universal/sai-cache-warmer/wait.js` (`prepare`, `wait`), beside the installed skill; contract: `wait.js --help` |
| Wrappers | `commands/{claude,opencode}/sai-cache-warmer.md` (they `Read` the installed `SKILL.md`, project copy first, and follow it in the current conversation) |
| User page | [`docs/commands/sai-cache-warmer.md`](../../../commands/sai-cache-warmer.md) |

## Role

Keeps the current conversation active with periodic waits until a local target
time plus one minute, at the user's explicit request only. `wait.js` resolves
the interval and target and performs each single wait; the main agent owns every
continuation and recovery. No subagent, scheduler, or session API is involved,
and nothing about provider, model, or configuration changes. Cache retention and
savings are not guaranteed.

## Flow

**Prompts:** Always loaded: 5.4k; with every on-demand file: 5.4k.

```mermaid
flowchart TD
    subgraph WR["commands/{harness}/sai-cache-warmer.md (0.5k)"]
        W["Read SKILL.md (4.9k) (project, then global)<br/>absent → not installed (stop)"]
    end
    W --> O
    subgraph SK["skills/universal/sai-cache-warmer/SKILL.md (4.9k)"]
        O>"§ Resolve values<br/>sai/tools/subagent-reports.js open<br/>(install root of the skill) → input directory"]
        O --> P>"wait.js prepare --input-file {arguments, interval, target}<br/>(one new file per call)"]
        P -->|needs_input| Q(["Ask only the named fields<br/>Interval: 5 / 15 / 45 min · Target: now + 1h / 2h / 3h (+ free text)"])
        Q -->|"answer + preserved values"| P
        P -->|confirm_date| CD(["Use target_local? Yes / No"])
        CD -->|"Yes: date = proposed_date"| P
        CD -->|"No: ask the target again"| Q
        Q & CD -->|cancel| END["End the activity"]
        P -->|ready| RDY["Write state once to its input file · show interval and closing time ·<br/>one allowance and cache warning"]
        RDY --> WT>"§ Wait and continue<br/>wait.js wait --input-file state-file<br/>(native background task, yield the turn)"]
        WT -->|continue| WT
        WT -->|"failure, interruption"| REC["§ Recovery and completion<br/>agent recovers toward the same closing time"]
        REC --> WT
        WT -->|finished| DONE["Notify briefly; previous task stays paused"]
    end
```

- `O`: the skill names the transfer tool's location itself (`sai/tools/subagent-reports.js` of the install root that holds the skill), so it needs no `tool-resolution.md` load. Each input file is written with the native file-write tool, never through a pipe or heredoc.
- `RDY` → `WT`: the state never changes and waits never run in parallel, so one state file serves every `wait` of the cycle and of any recovery: one Write and one model round trip less per cycle.
- `WT`: what one wait does (at most the interval or the time left, the clock rechecked, `finished` after a late wake-up) lives in `wait.js --help`, not in the skill. No periodic status checks and no shell sleep loop: every next wait is a new tool call by the main agent.

## Load tree

Root: `skills/universal/sai-cache-warmer/SKILL.md`, installed as `skills/sai-cache-warmer/SKILL.md`. Always loaded: 4.9k; with every on-demand file: 4.9k.

Raw `fetch.js` output:

```text
skills/sai-cache-warmer/SKILL.md  (4.9k)
```

```mermaid
flowchart LR
    N0["skills/sai-cache-warmer/SKILL.md (4.9k)"]
```

## Links

| Node | Page |
|---|---|
| `/sai-context-cache-ttl-benchmark` (the other cache command) | [skills/sai-context-cache-ttl-benchmark.md](sai-context-cache-ttl-benchmark.md) |
