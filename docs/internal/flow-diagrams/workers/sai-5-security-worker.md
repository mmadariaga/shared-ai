# `sai-5-security-worker`

| | |
|---|---|
| Kind | Routed worker (subagent) |
| Size | Always loaded: 30.2k; with every on-demand file: 75.1k. |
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

**Prompts:** Always loaded: 30.2k; with every on-demand file: 75.1k.

```mermaid
flowchart TD
    C["Creation: ready prompt only"] --> R["event: ready"]
    R --> M["Step message<br/>--report-dir (first only) · Active step: … — follow &lt;path&gt; · brief"]
    M --> S0
    subgraph STEPS["security/worker.md (1.4k) › § Steps (next.follow order)"]
        S0["resolve-security-scope<br/>no file: scope and parent branch, reported with the next step"]
        S1["discover-module-map<br/>modules, trust boundaries, SCA gate · Not applicable → batch skips to close"]
        S0 --> S1
        S2["resolve-sast-analysis<br/>SAST batch · SCA gate admits no manifest → also carries resolve-sca"]
        S1 --> S2
        S3["resolve-sca<br/>SCA batch"]
        S2 --> S3
        S4["close-security-outcome<br/>Draft · Check · Challenge · Save, verify, and return"]
        S3 --> S4
    end
    S0 & S1 & S2 & S3 -.->|"progress-… report: step_ids done (skipped ones included)"| M
    S4 --> REP["completed: report_path, counts {critical, high, medium, low}"]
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

Root: `sai/commands/security/worker.md`, installed as `sai/commands/security/worker.md`. Always loaded: 30.2k; with every on-demand file: 75.1k.

Raw `fetch.js` output:

```text
graph: 1 entries, 12 nodes, 5 conditional, 2 skills, 0 unresolved, 75.2k chars
sai/commands/security/worker.md  (1.4k)
  sai/commands/audit/worker-common.md  (5.9k)
    sai/policies/remember.md  (2.8k)
      [skill] token-efficient-languages
    sai/policies/worker-report-transport.md  (12.1k)
      sai/policies/tool-call-notes.md  (2.7k)
      ? sai/policies/stage-machine-steps.md  (5.6k)
        ? sai/policies/stage-machine.md  (12.5k)
      ? sai/policies/worker-report-author.md  (2.6k)
      ? sai/policies/worker-report-receiver.md  (18.9k)
      ? sai/policies/worker-report-budget.md  (5.3k)
  sai/commands/security/steps/common.md  (4.8k)
    [skill] budget-ro
    sai/commands/security/options.md  (0.5k)
```

```mermaid
flowchart LR
    N0["commands/security/worker.md (1.4k)"]
    subgraph ALWAYS["Always loaded"]
        N1["commands/audit/worker-common.md (5.9k)<br/>audit worker rules"]
        N2["policies/remember.md (2.8k)<br/>standing session rules"]
        N3["🔗 token-efficient-languages skill"]
        N4["policies/worker-report-transport.md (12.1k)<br/>report file + hash transport"]
        N5["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N11["commands/security/steps/common.md (4.8k)<br/>security step rules"]
        N12["🔗 budget-ro skill"]
        N13["commands/security/options.md (0.5k)<br/>security options"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N6["policies/stage-machine-steps.md (5.6k)<br/>step machines"]
        N7["policies/stage-machine.md (12.5k)<br/>sai-state store and verbs"]
        N8["policies/worker-report-author.md (2.6k)<br/>worker side of reports"]
        N9["policies/worker-report-receiver.md (18.9k)<br/>coordinator side of reports"]
        N10["policies/worker-report-budget.md (5.3k)<br/>explorer, executor, subagent reports"]
    end
    N0 --> N1
    N1 --> N2
    N2 --> N3
    N1 --> N4
    N4 --> N5
    N4 -.->|"progress report to a step machine"| N6
    N6 --> N7
    N4 -.->|"saving a report as a routed worker"| N8
    N4 -.->|"subagent operation or report receipt"| N9
    N4 -.->|"dispatching a budget agent"| N10
    N0 --> N11
    N11 --> N12
    N11 --> N13
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N6,N7,N8,N9,N10 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [budget](../skills/budget.md) ·
> [token-efficient-languages](../skills/token-efficient-languages.md)

## Links

| Node | Page |
|---|---|
| Audit cycle (dispatcher) | [coordinators/audit-cycle.md](../coordinators/audit-cycle.md) |
| `/sai-deep-review` coordinator | [coordinators/sai-deep-review.md](../coordinators/sai-deep-review.md) |
| `budget-explorer` | [workers/budget-explorer.md](budget-explorer.md) |
