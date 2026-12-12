# `/sai-retire-docs`

| | |
|---|---|
| Kind | Command (main session follows its body card; one read-only budget-subagent reviewer in Step 5) |
| Size | Always loaded: 34.0k; with every on-demand file: 110.2k. |
| Wrappers | `commands/claude/sai-retire-docs.md`, `commands/opencode/sai-retire-docs.md` |
| Card | `sai/commands/retire-docs/body.md` (only this command loads it) |
| State | conversation only (the reviewer's report stays in the helper report directory): no OpenSpec artifact |
| User page | [`docs/commands/sai-retire-docs.md`](../../../commands/sai-retire-docs.md) |

## Role

The document retirement analyst: finds ADRs and DDRs that may be obsolete, and
the capability specs that retire with them, from the active decision-record
indexes only. Every proposal rests on a `path:line` evidence ledger, never on
age, file names, or a repository-wide semantic audit; the bounded
instruction-passage search and the read-only reviewer of Step 5 are its only
exceptions. It moves only the candidates the user confirms, one exact-path
rename plus its family index edit each, with no git command. No OpenSpec
prerequisite: without `openspec/` spec evidence is reported as unavailable.

## 1. Flow

**Prompts:** Always loaded: 22.3k; with every on-demand file: 22.3k.

```mermaid
flowchart TD
    subgraph WR["commands/{harness}/sai-retire-docs.md (0.6k)"]
        W["<b>Wrapper</b><br/>InvocationEnvelope: command_name retire-docs, arguments_value"]
    end
    W --> F[["🔗 fetch skill"]] --> B
    subgraph BD["retire-docs/body.md (15.5k) › § Run"]
        B["🔗 First step: tool-access.md (4.2k) capability check · ¶ Chat language<br/>§ Load behaviors › safe-operations skill · question-context.md (2.0k)"]
        B --> S1["§ Step 1 — Establish the candidate set<br/>docs/adr/0000-INDEX.md, docs/ddr/0000-INDEX.md<br/>active sections only · H1, Status, relationships"]
        S1 --> S2["§ Step 2 — Build the evidence ledger<br/>1. relationships · 2. named targets · 3. exact matches ·<br/>4. requirement survival (read-only)"]
        S2 --> S3["§ Step 3 — Assign one disposition<br/>supported · superseded · orphaned · premise-missing ·<br/>conflicting · needs-review (+ retired-only specs)"]
        S3 --> S4["§ Step 4 — Report<br/>indexes · candidates · ledger · proposed moves · counts"]
        S4 --> EL{"Eligible candidate?<br/>superseded, orphaned, premise-missing"}
        EL -->|none| DONE["Complete"]
        EL -->|yes| S5(["§ Step 5 — Applied-passage check and confirmed archival"])
        S5 --> TYPE{"Decision record?"}
        TYPE -->|no, capability spec| AC
        TYPE -->|yes| SC["retire-docs-passages.js scan<br/>report excluded terms and skipped searches"]
        SC -->|failed scan or citation| BLK
        SC -->|no matches, report paraphrase limit| AC
        SC -->|uncited findings| RV{"🔗 budget-subagent review:<br/>check literal quote and applicability · validate report"}
        RV -->|failed review| BLK
        RV -->|no survivors| AC
        RV -->|surviving passages| PD["Per passage: remove the passage /<br/>keep the block / dismiss it as not applicable"]
        PD --> PB{"Kept, unresolved, or removal failed?<br/>Verify bytes on removal and shift the pending ranges."}
        PB -->|yes| BLK
        PB -->|no| AC{"Archival confirmation:<br/>archive this candidate / keep it active"}
        AC -->|archive| RR{"Reread source: collision, changed bytes,<br/>missing source, new active requirement or reference?"}
        RR -->|yes| BLK["Leave it in place, report why"]
        RR -->|no| MV["Rename to docs/{adr,ddr}/archive/ or openspec/specs/_archived/<br/>+ family index: entry under the historical heading"]
        AC -->|keep| NEXT{"More candidates?"}
        MV & BLK --> NEXT
        NEXT -->|yes| TYPE
        NEXT -->|no| FIN["Close passage directory · report moved paths, updated indexes,<br/>declined and blocked candidates, and per-candidate passages"]
    end
```

An error or unexpected condition closes through `obstacle-escalation.md` §
Escalate to the user (`Fetch?`). The run never runs `openspec validate --specs`
and repairs nothing.

> **Links:** [fetch](../skills/fetch.md) ·
> [safe-operations](../skills/safe-operations.md) ·
> [budget-subagent](../workers/budget-subagent.md)

## Load tree

Root: `commands/claude/sai-retire-docs.md`, installed as `commands/sai-retire-docs.md`. Always loaded: 34.0k; with every on-demand file: 110.2k.

Raw `fetch.js` output:

```text
graph: 1 entries, 15 nodes, 9 conditional, 4 skills, 0 unresolved, 110.2k chars
commands/sai-retire-docs.md  (0.6k)
  [skill] fetch
  sai/commands/retire-docs/body.md  (15.5k)
    sai/policies/verified-precondition-handback.md  (1.8k)
    sai/policies/public-chat.md  (7.1k)
    sai/policies/tool-access.md  (4.2k)
    [skill] safe-operations
    sai/policies/question-context.md  (2.0k)
    sai/policies/remember.md  (2.8k)
      [skill] token-efficient-languages
    ? sai/policies/tool-resolution.md  (7.7k)
      ? sai/policies/tool-call-notes.md  (2.7k)
    ? sai/policies/obstacle-escalation.md  (6.4k)
    ? [skill] budget-subagent
    ? sai/policies/worker-report-budget.md  (5.3k)
    ? sai/policies/worker-report-receiver.md  (18.9k)
      ? sai/policies/stage-machine-steps.md  (5.6k)
        ? sai/policies/stage-machine.md  (12.5k)
    ? sai/policies/worker-lifecycle.md  (17.1k)
```

```mermaid
flowchart LR
    N0["commands/sai-retire-docs.md (0.6k)"]
    subgraph ALWAYS["Always loaded"]
        N1["🔗 fetch skill"]
        N2["commands/retire-docs/body.md (15.5k)<br/>retire-docs card"]
        N3["policies/verified-precondition-handback.md (1.8k)<br/>no improvised hand-backs"]
        N4["policies/public-chat.md (7.1k)<br/>chat voice and language"]
        N5["policies/tool-access.md (4.2k)<br/>capability profile check"]
        N6["🔗 safe-operations skill"]
        N7["policies/question-context.md (2.0k)<br/>question shape"]
        N8["policies/remember.md (2.8k)<br/>standing session rules"]
        N9["🔗 token-efficient-languages skill"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N10["policies/tool-resolution.md (7.7k)<br/>locate sai/tools copies"]
        N11["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N12["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
        N13["🔗 budget-subagent skill"]
        N14["policies/worker-report-budget.md (5.3k)<br/>explorer, executor, subagent reports"]
        N15["policies/worker-report-receiver.md (18.9k)<br/>coordinator side of reports"]
        N16["policies/stage-machine-steps.md (5.6k)<br/>step machines"]
        N17["policies/stage-machine.md (12.5k)<br/>sai-state store and verbs"]
        N18["policies/worker-lifecycle.md (17.1k)<br/>dispose workers and helpers"]
    end
    N0 --> N1
    N0 --> N2
    N2 --> N3
    N2 --> N4
    N2 --> N5
    N2 --> N6
    N2 --> N7
    N2 --> N8
    N8 --> N9
    N2 -.->|"chat language read"| N10
    N10 --> N11
    N2 -.->|"a stop on an error"| N12
    N2 -.->|"on demand"| N13
    N2 -.->|"dispatching a budget agent"| N14
    N2 -.->|"subagent operation or report receipt"| N15
    N15 -.->|"progress report to a step machine"| N16
    N16 --> N17
    N2 -.->|"on demand"| N18
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N10,N11,N12,N13,N14,N15,N16,N17,N18 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [fetch](../skills/fetch.md) ·
> [safe-operations](../skills/safe-operations.md) ·
> [token-efficient-languages](../skills/token-efficient-languages.md) ·
> [budget-subagent](../workers/budget-subagent.md)

## Links

| Node | Page |
|---|---|
| fetch | [skills/fetch.md](../skills/fetch.md) |
| `safe-operations` | [skills/safe-operations.md](../skills/safe-operations.md) |
