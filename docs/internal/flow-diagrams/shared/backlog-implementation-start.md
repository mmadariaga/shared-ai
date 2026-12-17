# Backlog implementation start

| | |
|---|---|
| Kind | Shared policy flow (no command, coordinator, worker, or skill of its own) |
| Size | Always loaded: 11.5k; with every on-demand file: 11.5k. |
| Source | `sai/policies/backlog-implementation-start.md` |
| Runs | in the user-facing coordinator, before the first planning or implementation worker, depending on the caller |
| Tool | `to-backlog.js`, which reads its own installation's `to-backlog/providers/registry.json` ([to-backlog](../skills/to-backlog.md), tool only, no skill flow) |
| Guardrail | [safe-operations](../skills/safe-operations.md) before a remote mutation |
| Callers | [Direct Build coordinator](../coordinators/explore-direct-build.md) Step 1 (with the set-level answer of [`/sai-explore`](../commands/sai-explore.md)); [`/sai-plan`](../commands/sai-plan.md) `issue-import.md` ¶ Assignment (¶ Advance approval) |
| Not a caller | [`/sai-direct-build`](../commands/sai-direct-build.md): its card skips it (¶ No assignment); `/sai-build`: never loads it |

## Role

Assigns the backlog issue of a change to the authenticated user or leaves
responsibility unchanged. Implementation callers use the menus shown below.
Plan supplies its own single-issue yes/no question and uses the Advance
approval checks for a yes. An answer holds for one invocation or slice;
only a set-level answer covers later slices.

## 1. Which path runs

**Prompts:** Always loaded: 11.5k; with every on-demand file: 11.5k.

```mermaid
flowchart TD
    IN["Caller resolves the selected issue<br/>(correspondence, Backlog origin:, backlog_origin)"]
    IN -->|"no provenance"| NONE["No remote operation"]
    IN --> AP{"Answer collected earlier?"}
    AP -->|"no"| STEPS[["🔗 Steps 1–4 ask (section 2)"]]
    AP -->|"one issue"| ADV
    AP -->|"whole crystallized set"| SET
    subgraph POL["backlog-implementation-start.md (11.5k)"]
        ADV["¶ Advance approval<br/>assign · keep · replace · Skip, naming the user and issue"]
        ADV --> CHK>"inspect-assignment · issue, user, assignees<br/>equal the approved context?"]
        CHK -->|match| RUN>"propose-assignment → assign (or keep verification)<br/>→ step 4 verify"]
        CHK -->|"conflict / lapsed / changed"| REQ{"Who collected approval?"}
        REQ -->|implementation| STEPS
        REQ -->|Plan| PLAN[["🔗 /sai-plan<br/>Re-ask its yes/no question for the current context"]]
        SET["¶ Set-level answer<br/>reused by every later slice, not consumed"]
        SET --> SK{"Answer"}
        SK -->|skip| NONE2["No remote operation, every slice"]
        SK -->|"assign / intent"| RUN
        SK -->|"keep / replace with<br/>other assignees"| STEPS
        NOOP["Sole-self-assignee no-op keep<br/>actor is the only assignee: nothing mutates"]
    end
    NOOP -.-> CHK
```

An **intent** answer is collected before the issue exists: its user is resolved
by `inspect-assignment` at the first implementation start, with no new question.

> **Links:** [section 2](#2-steps-14) ·
> [Direct Build coordinator](../coordinators/explore-direct-build.md) ·
> [`/sai-plan`](../commands/sai-plan.md) · [`/sai-explore`](../commands/sai-explore.md) (route selector, set-level answer)

## 2. Steps 1–4

**Prompts:** Always loaded: 11.5k; with every on-demand file: 11.5k.

```mermaid
flowchart TD
    subgraph ST["backlog-implementation-start.md (11.5k)"]
        S1>"1. inspect-assignment<br/>verified child-parent identity, or a standalone leaf"]
        S1 -->|"unverified / ambiguous reference"| UD(["User decision"])
        S1 -->|parent| NOP["No assignment for a parent"]
        S1 --> HAS{"Assignees exist?"}
        HAS -->|yes| S2(["2. Keep and start / Replace / Stop"])
        S2 -->|keep| KP>"propose-assignment choice keep<br/>same assignee set?"]
        S2 -->|replace| S3
        HAS -->|no| S3(["3. propose-assignment → show child, user, assignees<br/>Approve / Stop / Skip"])
        S3 -->|Approve| AS>"assign with the returned confirmation"]
        S3 -->|Skip| SKIP["Start, no remote operation<br/>report: left unassigned by user choice"]
        KP --> S4
        AS --> S4>"4. verify-assignment<br/>expected_parent, keep: expected_assignees"]
        S4 -->|"verified: true"| GO["Implementation starts"]
        S4 -->|"uncertain / rejected / not verified"| RT(["Retry / Skip / Stop"])
        RT -->|Retry| S4
        RT -->|Skip| SKIP
    end
```

Fast-track and unattended route consent never approve an assignment or choose
Skip. Plan's start-up question is described on the
[`/sai-plan` page](../commands/sai-plan.md#2-questions-before-the-first-worker).

> **Links:** [to-backlog](../skills/to-backlog.md) (`inspect-assignment`,
> `propose-assignment`, `assign`, `verify-assignment`)

## Load tree

Root: `sai/policies/backlog-implementation-start.md`, installed as `sai/policies/backlog-implementation-start.md`. Always loaded: 11.5k; with every on-demand file: 11.5k.

Raw `fetch.js` output:

```text
sai/policies/backlog-implementation-start.md  (11.5k)
```

```mermaid
flowchart LR
    N0["policies/backlog-implementation-start.md (11.5k)<br/>assignment at implementation start"]
```

## Links

| Node | Page |
|---|---|
| Direct Build coordinator | [coordinators/explore-direct-build.md](../coordinators/explore-direct-build.md) |
| `/sai-plan` (`issue-import.md`) | [commands/sai-plan.md](../commands/sai-plan.md) |
| `/sai-explore` (set-level answer) | [commands/sai-explore.md](../commands/sai-explore.md) |
| to-backlog (tool), safe-operations | [to-backlog](../skills/to-backlog.md) · [safe-operations](../skills/safe-operations.md) |
| `/sai-direct-build` | [commands/sai-direct-build.md](../commands/sai-direct-build.md) |
