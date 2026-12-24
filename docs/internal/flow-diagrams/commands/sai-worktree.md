# `/sai-worktree`

| | |
|---|---|
| Kind | Command (main session follows its body card; no worker) |
| Size | Always loaded: 27.4k; with every on-demand file: 35.6k. |
| Wrappers | `commands/claude/sai-worktree.md`, `commands/opencode/sai-worktree.md` |
| Card | `sai/commands/worktree/body.md` (only this command loads it) |
| Tool | `sai/tools/worktree.js` (`inventory`, `create`, `index`, `remove`, `delete-branch`; `destroy` belongs to `/sai-explore`'s POC lane) |
| State | none: a selector loop in the conversation |
| User page | [`docs/commands/sai-worktree.md`](../../../commands/sai-worktree.md) |

## Role

An interactive selector loop over the repository's linked git worktrees: render
the inventory, offer Create / Delete / Exit, run the chosen action through
`worktree.js`, and render again until `Exit`. The tool makes every decision
(free slot, branch derivation, refname, dirty and unmerged checks); the session
presents results and collects answers. `--force` runs only after the user
confirms losing changes or an unmerged branch. No OpenSpec prerequisite.

## 1. Load and selector loop

**Prompts:** Always loaded: 25.8k; with every on-demand file: 25.8k.

```mermaid
flowchart TD
    subgraph WR["commands/{harness}/sai-worktree.md (0.5k)"]
        W["<b>Wrapper</b><br/>InvocationEnvelope: command_name worktree (arguments ignored)"]
    end
    W --> F[["🔗 fetch skill"]] --> H
    subgraph BD["worktree/body.md (4.5k) › § Goal · § The worktree tool"]
        H["🔗 header loads: public-chat.md (4.4k), chat-language.md (3.1k), safe-operations skill,<br/>tool-resolution.md (7.8k) (+ tool-call-notes.md (2.7k)), remember.md (2.8k)"]
        H --> CL["¶ Chat language<br/>project-settings.js get"]
    end
    CL --> S1
    subgraph ST["worktree/body.md (4.5k) › Steps 1–4"]
        S1>"§ Step 1 — Render the inventory<br/>worktree.js inventory (prunes stale bookkeeping)<br/>name — path — branch · main / current"]
        S1 --> S2(["§ Step 2 — Selector<br/>Create / Delete / Exit"])
        S2 -->|Exit| EX["End the command"]
        S2 -->|Create| C1(["§ Step 3 — Create<br/>1. proposedName, or free-text name"])
        C1 --> C2>"2. worktree.js create [name]"]
        C2 -->|"exit 0"| C5>"3. Report name, path, branch<br/>4. Print indexAnnouncement → worktree.js index &lt;path&gt;<br/>→ one-line result (never fails Create)"]
        S2 -->|Delete| D1{"§ Step 4 — Delete<br/>1. deletable targets?"}
        D1 -->|yes| D2(["2. Pick a target"])
        D2 --> D3>"3. worktree.js remove &lt;path&gt;"]
        D3 -->|"reason: dirty"| DQ(["Remove it anyway and lose these changes?<br/>yes → remove --force"])
        D3 -->|"exit 0"| D4(["4. Delete branch &lt;branch&gt;?<br/>(only when branchDeletionApplicable)"])
        DQ -->|yes| D4
        D4 -->|yes| D5>"5. worktree.js delete-branch<br/>unmerged or merge-check-skipped → confirm → --force"]
    end
    C2 -->|"exit 1 or 2: message verbatim"| S1
    C5 --> S1
    D1 -->|none| S1
    DQ -->|no| S1
    D4 -->|no| S1
    D5 --> S1
```

Every closed-choice question follows `remember.md` § Closed-choice prompts and
`question-context.md`'s anatomy; a free-text reply counts only for the custom
worktree name. Exit 1 is a final refusal with nothing mutated; exit 2 is a
usage or git failure. Both print verbatim and return to Step 1. Each
sub-command's `--help` owns its result fields and refusal reasons. The only
mutations outside a user-selected action are the inventory's `git worktree
prune` and the best-effort CodeGraph index of a new worktree.

> **Links:** [fetch](../skills/fetch.md) ·
> [safe-operations](../skills/safe-operations.md)

## Load tree

Root: `commands/claude/sai-worktree.md`, installed as `commands/sai-worktree.md`. Always loaded: 27.4k; with every on-demand file: 35.6k.

Raw `fetch.js` output:

```text
graph: 1 entries, 10 nodes, 2 conditional, 3 skills, 0 unresolved, 35.6k chars
commands/sai-worktree.md  (0.5k)
  [skill] fetch
  sai/commands/worktree/body.md  (4.5k)
    sai/policies/public-chat.md  (4.4k)
    sai/policies/chat-language.md  (3.1k)
    [skill] safe-operations
    sai/policies/tool-resolution.md  (7.8k)
      sai/policies/tool-call-notes.md  (2.7k)
      sai/policies/tool-source.md  (1.6k)
    sai/policies/remember.md  (2.8k)
      [skill] token-efficient-languages
    ? sai/policies/verified-precondition-handback.md  (1.8k)
    ? sai/policies/obstacle-escalation.md  (6.4k)
```

```mermaid
flowchart LR
    N0["commands/sai-worktree.md (0.5k)"]
    subgraph ALWAYS["Always loaded"]
        N1["🔗 fetch skill"]
        N2["commands/worktree/body.md (4.5k)<br/>worktree card"]
        N3["policies/public-chat.md (4.4k)<br/>chat voice and language"]
        N4["policies/chat-language.md (3.1k)<br/>chat language read and hand-off"]
        N5["🔗 safe-operations skill"]
        N6["policies/tool-resolution.md (7.8k)<br/>locate sai/tools copies"]
        N7["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N8["policies/tool-source.md (1.6k)"]
        N9["policies/remember.md (2.8k)<br/>standing session rules"]
        N10["🔗 token-efficient-languages skill"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N11["policies/verified-precondition-handback.md (1.8k)<br/>no improvised hand-backs"]
        N12["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
    end
    N0 --> N1
    N0 --> N2
    N2 --> N3
    N2 --> N4
    N2 --> N5
    N2 --> N6
    N6 --> N7
    N6 --> N8
    N2 --> N9
    N9 --> N10
    N2 -.->|"before an improvised hand-back"| N11
    N2 -.->|"a stop on an error"| N12
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N11,N12 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [fetch](../skills/fetch.md) ·
> [safe-operations](../skills/safe-operations.md) ·
> [token-efficient-languages](../skills/token-efficient-languages.md)

## Links

| Node | Page |
|---|---|
| fetch | [skills/fetch.md](../skills/fetch.md) |
| `safe-operations` | [skills/safe-operations.md](../skills/safe-operations.md) |
