# `fetch` skill

| | |
|---|---|
| Kind | Skill |
| Size | Always loaded: 10.4k; with every on-demand file: 10.4k. |
| Sources | `skills/claude/fetch/SKILL.md` (Claude Code), `skills/opencode/fetch/SKILL.md` (opencode, 10.4k), tool `skills/universal/fetch/fetch.js` (its `--help` holds the output contract and exit codes) |
| Loaded by | Every SAI wrapper and agent file of both harnesses (the `/from-backlog` and `/from-next-backlog-item` wrappers excepted: they Read their skill), before any `@sai/` directive |

## Role

Resolves `Fetch @<path>` directives in instruction files. A `@skills/<name>/SKILL.md`
path loads a skill; any other `@<subpath>` goes to `fetch.js`, which resolves it
against the harness roots (project `.claude/` first, then the user-global root)
and prints the dependency tree of every unconditional and conditional fetch.

## Flow

**Prompts:** Always loaded: 10.4k; with every on-demand file: 10.4k.

```mermaid
flowchart TD
    D["Directive in a card<br/>read as skills/claude/fetch/SKILL.md (10.4k) says"] --> K{"Path kind"}
    K -->|"@skills/{name}/SKILL.md"| SK["Load with the skill tool"]
    K -->|"@&lt;subpath&gt;"| C{"Fetch or Fetch?"}
    C -->|"Fetch"| B["Batch unconditional directives<br/>into one fetch.js call"]
    C -->|"Fetch? (conditional)"| W["Wait until the stated condition holds"] --> B
    B --> T>"node fetch.js --harness &lt;claude|opencode&gt; &lt;subpath&gt;..."]
    T -->|"tool cannot run"| NR["Stop the directive, report the fix<br/>(no fallback)"]
    T -->|"one subpath, one file"| CT["Content shape: header + content"]
    CT -->|"too-large"| TL["Read the header path"]
    T -->|"subpath named twice (path mode)"| PL["Path lookup: one root line, no content"]
    T --> TREE["Tree: absolute paths, sizes,<br/>? conditional, ~ already listed, [skill], ! unresolved"]
    TREE -->|"! requested subpath"| UN["Stop that directive, report the stderr message"]
    TREE --> RD["Read every unconditional node once<br/>(never request it again in this load)"]
    TREE --> LZ["Conditional nodes: read when their parent's condition holds"]
    TREE --> SKL["[skill] nodes: load with the skill tool"]
    D -.->|"copy already loaded and still in context"| RU["Follow the loaded copy, no call"]
```

## Using it for these diagrams

`test/helpers/flow-diagrams.js` calls this tool's `evaluate` against an
installed mirror of the checkout to build the Load tree of every page and the
size of every file the diagrams name (README § Load tree and sizes). The tool
follows `Fetch` lines only; flows reached through a state machine's
`next.follow` are drawn by hand in each page's diagrams.

> **Links:** [README § Load tree and sizes](../README.md#load-tree-and-sizes)

## Load tree

Root: `skills/claude/fetch/SKILL.md`, installed as `skills/fetch/SKILL.md`. Always loaded: 10.4k; with every on-demand file: 10.4k.

Raw `fetch.js` output:

```text
skills/fetch/SKILL.md  (10.4k)
```

```mermaid
flowchart LR
    N0["skills/fetch/SKILL.md (10.4k)"]
```

## Links

| Node | Page |
|---|---|
| `/sai-explore` (example consumer) | [commands/sai-explore.md](../commands/sai-explore.md) |
