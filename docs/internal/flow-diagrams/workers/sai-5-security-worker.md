# `sai-5-security-worker`

| | |
|---|---|
| Kind | Routed worker (subagent) |
| Size | Always loaded: 10.2k; with every on-demand file: 10.2k. |
| Card | `sai/commands/security/worker.md` → `sai/commands/audit/worker-common.md`, `sai/commands/security/steps/common.md` |
| Step files | `sai/commands/security/steps/*.md` (pointers from `security-steps@1`) |
| Report template | `sai/commands/security/security-report.template.md` |
| Binding | `sai/orchestration/workers/bindings/security-worker.md` |
| Agent file | materialized from `agents/{harness}/worker-template.md` + manifest `worker-matrix` |
| Dispatched by | [audit cycle](../coordinators/audit-cycle.md), driven in parallel by the [`/sai-deep-review` coordinator](../coordinators/sai-deep-review.md) § Audits |

## Role

Security audit of one change's scope (--parent-branch, scope options). Writes only
`openspec/changes/{name}/security.md`, or its Not Applicable form, and fixes nothing.
A missing tool or scanner is recorded as unavailable, never an obstacle.

## Flow

**Prompts:** Always loaded: 1.5k; with every on-demand file: 1.5k.

```mermaid
flowchart TD
    M["Step message (the first is the creation message)<br/>envelope (protocol lines + Chat language lines, stripped) ·<br/>Active step: … — follow &lt;path&gt; · brief"]
    M --> S0
    subgraph STEPS["security/worker.md (1.5k) › § Steps (next.follow order)"]
        S0["resolve-security-scope<br/>no file: scope, parent branch from the brief, reported with the next step"]
        S1["discover-module-map<br/>modules, trust boundaries, SCA gate · Not applicable → batch skips to close"]
        S0 --> S1
        S2["resolve-sast-analysis<br/>SAST batch · SCA gate admits no manifest → also carries resolve-sca"]
        S1 --> S2
        S3["resolve-sca<br/>SCA batch"]
        S2 --> S3
        S4["close-security-outcome<br/>Draft · Check · Challenge · Save, verify, and return"]
        S3 --> S4
    end
    S0 & S1 & S2 & S3 -.->|"progress report: step_ids done (skipped ones included)"| M
    S4 --> REP["completed: report_path, counts {critical, high, medium, low} (validator shapes)"]
    M -.->|"answer would change the report"| NI["needs_input (question, options)"]
    STEPS -.->|"lookups, adversary challenge"| BE["🔗 budget-explorer (≤ 8 dispatches per audit)"]
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class BE subagent
```

**`audit/worker-common.md` › § Boundaries:** writes only its report, no git
mutation, no `openspec` command, dispatches only `budget-explorer`.

> **Links:** [audit cycle](../coordinators/audit-cycle.md) ·
> [budget-explorer](budget-explorer.md)

## Report

```yaml
status: completed
summary: string
changed_files: [openspec/changes/{name}/security.md]
report_path: string
counts: {critical, high, medium, low}   # all zero for Not Applicable
```

## Load tree

Root: `sai/commands/security/worker.md`, installed as `sai/commands/security/worker.md`. Always loaded: 10.2k; with every on-demand file: 10.2k.

Raw `fetch.js` output:

```text
graph: 1 entries, 3 nodes, 0 conditional, 1 skills, 0 unresolved, 10.2k chars
sai/commands/security/worker.md  (1.5k)
  sai/commands/audit/worker-common.md  (4.2k)
  sai/commands/security/steps/common.md  (4.5k)
    [skill] budget-ro
```

```mermaid
flowchart LR
    N0["commands/security/worker.md (1.5k)"]
    subgraph ALWAYS["Always loaded"]
        N1["commands/audit/worker-common.md (4.2k)<br/>audit worker rules"]
        N2["commands/security/steps/common.md (4.5k)<br/>security step rules"]
        N3["🔗 budget-ro skill"]
    end
    N0 --> N1
    N0 --> N2
    N2 --> N3
```

> **Links:** [budget](../skills/budget.md)

## Links

| Node | Page |
|---|---|
| Audit cycle (dispatcher) | [coordinators/audit-cycle.md](../coordinators/audit-cycle.md) |
| `/sai-deep-review` coordinator | [coordinators/sai-deep-review.md](../coordinators/sai-deep-review.md) |
| `budget-explorer` | [workers/budget-explorer.md](budget-explorer.md) |
