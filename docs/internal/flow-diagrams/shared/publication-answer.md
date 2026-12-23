# Publication answer

| | |
|---|---|
| Kind | Shared policy flow |
| Size | Always loaded: 3.4k; with every on-demand file: 3.4k. |
| Source | `sai/policies/publication-answer.md` |
| Callers | [`/sai-plan` coordinator](../coordinators/sai-plan.md) § Publication answer and [`/sai-build` coordinator](../coordinators/sai-build.md) § Answers |
| Harness notes | Claude Code uses `AskUserQuestion`; opencode uses `question` |

## Role

Resolves one publication choice at the caller's decision point. The caller
supplies the wording, options, allowed values, and authorized operations and
records the result at its own point. Plan offers a draft; Build also offers to
mark a request ready for review.

## Flow

**Prompts:** Always loaded: 3.4k; with every on-demand file: 3.4k.

```mermaid
flowchart TD
    subgraph PUB["publication-answer.md (3.4k)"]
        FLAG{"§ Resolve the answer<br/>Explicit parsed choice?"}
        FLAG -->|yes| OV["Use it; report any differing recorded choice at close"]
        FLAG -->|no| PREV{"Valid recorded choice?"}
        PREV -->|yes| KEEP["Reuse the choice and its target evidence"]
        PREV -->|no| SET{"Read pr.publishAfterRun<br/>Print warnings"}
        SET -->|"yes or no"| USE["Use the setting"]
        SET -->|"ask / absent / invalid / unavailable"| TARGET>"🔗 to-pr.js authorization-target"]
        TARGET -->|"detached HEAD or unreadable branch"| SKIP["No pending question or answer; report the cause"]
        TARGET -->|"attached branch and answer pending"| Q(["Name the current source, remote and destination<br/>and the proposed source when offered"])
        OV & USE -->|fresh positive| STEP["Wait for any pending branch step"] --> TARGET
        TARGET -->|"fresh positive already settled"| HOLD
        Q -->|"cancelled / missing reply"| NO["Use no"]
        Q -->|"yes with branch offer"| STEP
        Q -->|"other selected option"| RESULT["Use the selected value"]
        OV & USE -->|negative| HOLD
        KEEP & NO & RESULT --> HOLD["§ Hold the authorization<br/>An affirmative choice needs evidence for the exact target"]
        HOLD --> RET["Return choice to caller for recording"]
    end
```

An affirmative choice covers only the caller's operations for the authorized
target. The closing publication checks that target before writing; an
unsuccessful run or unanswered escalation never publishes.

> **Links:** [`/sai-plan` coordinator](../coordinators/sai-plan.md#2-start-and-answers) ·
> [`/sai-build` coordinator](../coordinators/sai-build.md) ·
> [to-pr](../skills/to-pr.md) (`authorization-target`, tool only)

## Load tree

Root: `sai/policies/publication-answer.md`, installed as `sai/policies/publication-answer.md`. Always loaded: 3.4k; with every on-demand file: 3.4k.

Raw `fetch.js` output:

```text
sai/policies/publication-answer.md  (3.4k)
```

```mermaid
flowchart LR
    N0["policies/publication-answer.md (3.4k)<br/>publication choice and target authorization"]
```

## Links

| Node | Page |
|---|---|
| `/sai-plan` coordinator | [coordinators/sai-plan.md](../coordinators/sai-plan.md) |
| `/sai-build` coordinator | [coordinators/sai-build.md](../coordinators/sai-build.md) |
| to-pr | [skills/to-pr.md](../skills/to-pr.md) |
