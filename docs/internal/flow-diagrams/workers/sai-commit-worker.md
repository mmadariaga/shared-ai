# `sai-commit-worker`

| | |
|---|---|
| Kind | Routed worker (subagent) |
| Size | Always loaded: 19.3k; with every on-demand file: 21.1k. |
| Card | `sai/commands/commit/worker.md` |
| Binding | `sai/orchestration/workers/bindings/commit-worker.md` |
| Dispatched by | [`/sai-commit`](../commands/sai-commit.md) (Start step 3) |

## Role

The commit message author of one `/sai-commit` invocation. It reads the staged
state with `commit.js collect`, drafts a Conventional Commits message faithful to
`git diff --cached`, and asks every question (pushed amend, sensitive files,
authorization) as a `needs_input` report. It runs read-only git only, writes no
repository file, and never commits.

## Flow

**Prompts:** Always loaded: 18.0k; with every on-demand file: 18.0k.

```mermaid
flowchart TD
    R["§ Messages<br/>strip --report-dir, --report-file, and the two Chat language lines;<br/>the rest is arguments_value or the answer value"] --> S1
    subgraph WK["commit/worker.md (5.0k) › § Steps"]
        S1>"1. Collect<br/>commit.js collect --json [--amend]<br/>(fields in collect --help)"]
        S1 -->|"nothing staged, not amending"| STOP["No staged changes. Use git add first. (stop)"]
        S1 -->|"amend_target.already_pushed"| QA(["needs_input: Amend the already-pushed commit anyway?<br/>no (Recommended) / yes"])
        S1 -->|"sensitive_files"| QS(["needs_input: Commit these sensitive-looking files?<br/>no (Recommended) / yes"])
        QA & QS -->|yes| S2
        S1 --> S2["2. Compose<br/>commit-rules.md (9.9k), detected_style as the rubric's measures,<br/>then its Self-Critique Checklist (English message)"]
        S2 --> S3(["3. Present and authorize<br/>summary: inventory + Totals + message<br/>Run git commit on the staged changes above?<br/>yes (Recommended) / no / Allow on this session"])
        S3 -->|"yes or Allow on this session"| DONE["completed: commit_message, amend,<br/>acknowledged_sensitive_files"]
        S3 -->|no| DECL["completed: message ready to copy, nothing committed"]
    end
    STOP & DONE & DECL --> PUT>"subagent-worker.md (3.1k) § Save and close<br/>subagent-reports.js put --exclusive --command commit → closing line"]
```

Every question ends the stretch: the coordinator forwards the answer in the next
message to the same worker. `summary` prose and questions follow the chat-language
line; the commit message stays English. **§ Git:** read-only git and
`commit.js collect` only (resolved with the fetch tool in path mode); no
`git add`, `git commit`, `commit.js apply`, or subagent.

> **Links:** [`/sai-commit`](../commands/sai-commit.md)

## Load tree

Root: `sai/commands/commit/worker.md`, installed as `sai/commands/commit/worker.md`. Always loaded: 19.3k; with every on-demand file: 21.1k.

Raw `fetch.js` output:

```text
graph: 1 entries, 4 nodes, 1 conditional, 0 skills, 0 unresolved, 21.2k chars
sai/commands/commit/worker.md  (5.0k)
  sai/policies/public-chat.md  (4.4k)
  sai/policies/commit-rules.md  (9.9k)
  ? sai/policies/verified-precondition-handback.md  (1.8k)
```

```mermaid
flowchart LR
    N0["commands/commit/worker.md (5.0k)"]
    subgraph ALWAYS["Always loaded"]
        N1["policies/public-chat.md (4.4k)<br/>chat voice and language"]
        N2["policies/commit-rules.md (9.9k)<br/>commit message rules"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N3["policies/verified-precondition-handback.md (1.8k)<br/>no improvised hand-backs"]
    end
    N0 --> N1
    N0 --> N2
    N0 -.->|"before an improvised hand-back"| N3
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N3 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

## Links

| Node | Page |
|---|---|
| `/sai-commit` (the coordinator) | [commands/sai-commit.md](../commands/sai-commit.md) |
