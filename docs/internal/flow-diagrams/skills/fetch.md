# `fetch` skill

| | |
|---|---|
| Kind | Skill |
| Sources | `skills/claude/fetch/SKILL.md` (Claude Code), `skills/opencode/…` (opencode), tool `skills/universal/fetch/fetch.js` |
| Loaded by | Every SAI wrapper, before any `@sai/` directive |

## Role

Resolves `Fetch @<path>` directives in instruction files. A `@skills/<name>/SKILL.md`
path loads a skill; any other `@<subpath>` goes to `fetch.js`, which resolves it
against the harness roots (project `.claude/` first, then the user-global root)
and prints the dependency tree of every unconditional and conditional fetch.

## Flow

```mermaid
flowchart TD
    D["Directive in a card"] --> K{"Path kind"}
    K -->|"@skills/&lt;name&gt;/SKILL.md"| SK["Load with the skill tool"]
    K -->|"@&lt;subpath&gt;"| C{"Fetch or Fetch?"}
    C -->|"Fetch"| B["Batch unconditional directives<br/>into one fetch.js call"]
    C -->|"Fetch? (conditional)"| W["Wait until the stated condition holds"] --> B
    B --> T>"node fetch.js --harness &lt;claude|opencode&gt; &lt;subpath&gt;..."]
    T --> TREE["Tree: absolute paths, sizes,<br/>? conditional, ~ already listed, [skill], ! unresolved"]
    TREE --> RD["Read every unconditional node once<br/>(never request it again in this load)"]
    TREE --> LZ["Conditional nodes: read when their parent's condition holds"]
    TREE --> SKL["[skill] nodes: load with the skill tool"]
```

## Using it for these diagrams

The **Load tree** section of every page is the output of this tool run from the
checkout, with the root prefix stripped:

```bash
node skills/universal/fetch/fetch.js --harness claude <card path>
```

It resolves against the **installed** roots, so run it after an install of the
current checkout. It follows `Fetch` lines only; flows reached through a state
machine's `next.follow` are drawn by hand in the page's diagrams.

## Links

| Node | Page |
|---|---|
| `/sai-explore` (example consumer) | [commands/sai-explore.md](../commands/sai-explore.md) |
