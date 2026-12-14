# Flow diagrams (internal)

Maintainer-facing flow diagrams of the SAI pipeline. The user-facing pages in
`docs/commands/` say **what** a command does; these pages show **how** the
instruction files chain at run time: who loads what, which state machine moves,
which worker is dispatched, and where the user is asked.

The canonical behavior lives in `sai/`. A diagram is a map of those files, never
a contract: when a diagram and a card disagree, the card wins and the diagram is
stale.

## Layout

One file per node, grouped by kind. A node that references another links to its
file.

| Folder | Node kind | Canonical source |
|--------|-----------|------------------|
| `commands/` | A slash command: wrapper, card load, and the main-session flow | `commands/{harness}/sai-*.md`, `sai/commands/{name}/body.md` or `coordinator.md` |
| `coordinators/` | A card that drives workers, run in the main session or as a coordinator subagent | `sai/commands/**/coordinator.md`, `sai/commands/explore/direct-build-coordinator.md` |
| `workers/` | A routed worker or budget subagent: envelope, work, report | `sai/commands/**/*worker*.md`, `agents/{harness}/` |
| `skills/` | A skill a card loads | `skills/{universal,claude,opencode}/{name}/SKILL.md` |
| `architecture/` | A cross-cutting contract several nodes follow (no Load tree) | the `sai/policies/` files it names |
| `shared/` | A satellite flow with its own steps that more than one caller runs, and that is none of the kinds above | `sai/commands/**/*.md`, `sai/policies/*.md` |

## Page template

Every page has the same sections, in this order:

1. **Header table** — kind, size (generated, right after kind), canonical
   sources, invoked by, harness notes.
2. **Role** — one paragraph.
3. **Diagrams** — Mermaid. Flowcharts for control flow, `stateDiagram-v2` for
   `sai-state` machines, `sequenceDiagram` for coordinator ↔ worker exchanges.
   Every section with a diagram opens with a generated `**Prompts:**` line, and
   its diagrams name the prompt files they draw (a `sequenceDiagram` names them
   in its participant labels, a `stateDiagram-v2` in a note).
4. **Load tree** — generated, never written by hand (§ Load tree and sizes).
   Every page has one, except `architecture/` pages, which draw a contract
   rather than a node and list their source policies in the header.
5. **Links** — at the foot of every section, a `> **Links:**` line with each
   node that section cites; at the end of the page, a table indexing them all.
   A node that has no page yet is written in code font with *(not yet diagrammed)*.

Anything used by more than one command (a skill, a worker, a coordinator) gets
its own page, and every caller links to it. A page lists its callers. A
satellite file (a policy or a card fragment) gets a `shared/` page only when it
has steps of its own and more than one caller; otherwise its callers draw it as
a box.

## Diagram legend

```mermaid
flowchart LR
    step["Step the session runs"]
    decision{"Decision"}
    ask(["User question (native picker)"])
    store[("sai-state machine / store")]
    other[["Sub-flow drawn elsewhere (this page or another card)"]]
    linked["🔗 Box that links: a node with its own page, or a section of this page"]
    tool>"Deterministic tool (sai/tools/*.js)"]
    od["On-demand load (Fetch?)"]
    sa["Runs in a subagent"]
    sl["Runs in a subagent, loaded on demand"]
    subgraph lazyfile["on-demand file (Fetch?)"]
        x["…"]
    end
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class od lazy
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class sa subagent
    classDef lazysub stroke:#2563eb,stroke-width:2px,stroke-dasharray: 2 3
    class sl lazysub
    style lazyfile stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

- The bold first line of a box is the exact title, in the source file, of the
  part that owns it. Its marker says what kind of part it is:

  | Marker | Part of the source file | Example |
  |---|---|---|
  | `§ Title` | A Markdown heading (`#`, `##`, …) | `§ Native route picker` → `## Native route picker` |
  | `¶ Title` | A paragraph or list item opened by a bold lead | `¶ Approach comparison` → `**Approach comparison (conditional discovery).**` |
  | `N. Title` | A numbered step | `2b. Suite gate` → `2b. **Suite gate**` |
  | *(none)* | Plain prose with no title | `First step`, `Chat language` |

  Parts chain with `›` from outer to inner: `§ Load receipt › ¶ Turn check`. A
  `subgraph` frame names the file. The same markers apply in prose.
- `section N` refers to a section of the diagram page itself, never of a card.
- **🔗** opens the label of every flowchart box that links somewhere: a box that
  names a node with its own page (a command, coordinator, worker, or skill), or
  a box that points to `section N` of the page it is drawn on. GitHub renders
  Mermaid boxes without links, so the link sits in the `> **Links:**` line of
  that section: the other page, or an anchor to section N. A box never carries
  🔗 for the page it is drawn on, except for one of its sections; the legend
  above is exempt. The names that trigger it are the `PAGE_NAMES` table of
  `test/helpers/flow-diagrams.js`; a new page adds its names there.
- Edge labels name the condition or the event (`intent=…`, `next.follow`).
- **On-demand loads:** a box or `subgraph` frame whose file or policy is loaded by
  a `Fetch?` line (or an equivalent conditional read) has a dashed orange border
  (`classDef lazy`). It matches the `?` of the Load tree. The edge into it is
  dashed `-.->` when the condition is the edge itself.
- Steps reached through a state machine's `next.follow` are not marked: the
  machine, not a `Fetch?` line, loads them.
- **Subagents:** a box whose work runs in a subagent of the session the page
  draws (a routed worker or a budget agent, including the plan coordinator created by
  `/sai-explore`) has a dashed blue border (`classDef subagent`). A box that is
  both in a subagent and loaded on demand has a dotted blue border
  (`classDef lazysub`). Borders only, no fill: a fill hides the label text in
  GitHub's dark mode. Naming a
  subagent is not enough: the box must dispatch or continue it. Boxes that only
  load or bind an agent stay unmarked, and a worker's own page marks only the
  subagents that worker dispatches. In a `sequenceDiagram`, the subagent
  participants sit in a `box rgba(37,99,235,0.12) Subagents` band: a
  translucent tint, so the text stays readable in light and dark mode.
- The `lazy`, `subagent`, and `lazysub` class definitions are always the ones
  in the legend above, character for character.
- **Sizes:** every instruction file a box or frame names carries its size as
  `fetch.js` prints it: `steps/issue-url-import.md (3.6k)`, thousands of
  characters. Bare names of runtime artifacts (`proposal.md`, `tasks.md`,
  `review.md`, `document.md`, …) carry none, even when an instruction file
  shares the name: write `steps/tasks.md` to mean the step file. The writer
  below fills and refreshes the sizes.
- **Prompts line:** each section opens with `**Prompts:** Always loaded: Xk;
  with every on-demand file: Yk.`, the sum of the instruction files that the
  section's own boxes name, and nothing else: no Load tree of those files is
  expanded, and a file the section does not draw does not count. A box counts
  when its label names a sized file; so do a `subgraph` frame title, a
  `sequenceDiagram` participant label, and a note. Edge labels do not count.
  - *Always loaded* sums the files of the boxes with no on-demand border.
    *With every on-demand file* adds the files of the boxes and frames with the
    `lazy` or `lazysub` border (a box inside an on-demand frame is on demand).
  - A file named by several boxes of the section counts once, and counts as
    always loaded when any of those boxes is.
  - The sum uses exact character counts and rounds once, to 0.1k.
  - A section of a subsection heading (`### 3.1`) gets its own line, from its
    own boxes; the parent section counts only the boxes before its first
    subsection.

  The header's `Size` row measures something else: the whole `fetch.js` Load
  tree of the page's root (§ Load tree and sizes).

## Load tree and sizes

The `## Load tree` section of every page is generated by
`node test/helpers/flow-diagrams.js --write`, which also refreshes every file
size, every 🔗 mark of the flow diagrams, the `Size` row of the header
table (the Load tree's two totals), and the `**Prompts:**` line of every
section. It runs
`skills/universal/fetch/fetch.js` against an installed mirror of the checkout
(bindings materialized from the standalone template, `skills/claude` over
`skills/universal`), so the tree is the harness's own view and CI needs no
install. The section holds:

- **Root and totals:** the page's root file, what is always loaded, and the
  total with every on-demand file.
- **Raw tree:** the `fetch.js` text output, already-listed repeats dropped.
- **Load diagram:** the root, an *Always loaded* frame with every `Fetch`
  file, and an *On demand (Fetch?)* frame, dashed, with every `Fetch?` file.
  Each box carries its size and, for a known file, its role; each conditional
  edge carries its trigger. Every file of the tree appears in it.

A `Fetch?` load that belongs to one step of the flow is marked at that step too,
with the on-demand border.

**Adding or changing a page.** Register its root in `PAGE_ROOTS` and its names
in `PAGE_NAMES`; give a new file a one-line role in `ROLES` and a new `Fetch?`
edge its trigger in `TRIGGERS` (all in `test/helpers/flow-diagrams.js`); then
run the writer. After any change to an instruction file, run the writer and
commit the refreshed pages with it.

## Checks

`npm test -- test/flow-diagrams.test.js` runs in the full suite and CI. It fails
when:

- a relative link or anchor of a page does not resolve;
- a page is missing from the index below;
- a `§` marker names no Markdown heading, or a `¶` marker no bold lead, of any
  file under `sai/`, `skills/`, `commands/`, or `agents/` (a renamed section);
- a flowchart box that names another page or `section N` of its own page does
  not open with 🔗, or a box opens with 🔗 and links nowhere;
- the section of a 🔗 box does not link the page that box names, or the anchor
  of the `section N` it points to;
- a page outside `architecture/` has no Load tree root, or a root has no page;
- a page differs from what the writer generates: its Load tree, a file size, a
  `Size` row, a `**Prompts:**` line, or a 🔗 mark is stale (the failure names the
  writer command);
- a section with a diagram has no `**Prompts:**` line, because its diagrams name
  no prompt file;
- a `lazy`, `subagent`, or `lazysub` class definition differs from the legend;
- a Mermaid diagram does not parse (`mermaid` + `jsdom`, devDependencies).

## Index

### Commands
- [sai-explore](commands/sai-explore.md)
- [sai-plan](commands/sai-plan.md)
- [sai-build](commands/sai-build.md)
- [sai-deep-review](commands/sai-deep-review.md)
- [sai-direct-build](commands/sai-direct-build.md)
- [sai-backfill](commands/sai-backfill.md)
- [sai-archive](commands/sai-archive.md)
- [sai-merge](commands/sai-merge.md)
- [sai-commit](commands/sai-commit.md)
- [sai-worktree](commands/sai-worktree.md)
- [sai-status](commands/sai-status.md)
- [sai-retire-docs](commands/sai-retire-docs.md)
- [sai-retrospective](commands/sai-retrospective.md)

### Coordinators
- [explore Direct Build coordinator](coordinators/explore-direct-build.md)
- [`/sai-plan` coordinator](coordinators/sai-plan.md)
- [plan segment cycle](coordinators/plan-cycle.md)
- [spec segment](coordinators/plan-spec-segment.md)
- [design segment](coordinators/plan-design-segment.md)
- [`/sai-build` coordinator](coordinators/sai-build.md) (with its expert and review stages)
- [implement segment](coordinators/implement-segment.md)
- [`/sai-deep-review` coordinator](coordinators/sai-deep-review.md)
- [review segment](coordinators/review-segment.md)
- [audit cycle](coordinators/audit-cycle.md)

### Workers
- [sai-direct-build-worker](workers/sai-direct-build-worker.md)
- [sai-1-spec-proposal-worker](workers/sai-1-spec-proposal-worker.md)
- [sai-2-design-worker](workers/sai-2-design-worker.md)
- [sai-2-red-worker](workers/sai-2-red-worker.md)
- [sai-3-red-worker](workers/sai-3-red-worker.md)
- [sai-3-green-worker](workers/sai-3-green-worker.md)
- [sai-4-review-worker](workers/sai-4-review-worker.md)
- [sai-5-security-worker](workers/sai-5-security-worker.md)
- [sai-6-performance-worker](workers/sai-6-performance-worker.md)
- [sai-7-accessibility-worker](workers/sai-7-accessibility-worker.md)
- [sai-backfill-worker](workers/sai-backfill-worker.md)
- [sai-archive-worker](workers/sai-archive-worker.md)
- [sai-merge-worker](workers/sai-merge-worker.md)
- [sai-commit-worker](workers/sai-commit-worker.md)
- [sai-expert-worker](workers/sai-expert-worker.md)
- [budget-explorer](workers/budget-explorer.md)
- [budget-executor](workers/budget-executor.md)
- [budget-subagent](workers/budget-subagent.md)

### Skills
- [fetch](skills/fetch.md)
- [from-backlog](skills/from-backlog.md)
- [from-next-backlog-item](skills/from-next-backlog-item.md)
- [to-backlog](skills/to-backlog.md)
- [to-pr](skills/to-pr.md)
- [new-change-branch](skills/new-change-branch.md)
- [safe-operations](skills/safe-operations.md)
- [budget](skills/budget.md) (with `budget-ro`)
- [token-efficient-languages](skills/token-efficient-languages.md)
- [sai-cache-warmer](skills/sai-cache-warmer.md)
- [sai-context-cache-ttl-benchmark](skills/sai-context-cache-ttl-benchmark.md)

### Architecture
- [agent ↔ subagent protocol](architecture/agent-subagent-protocol.md)

### Shared
- [build publication](shared/build-publication.md)
- [publication answer](shared/publication-answer.md)
- [shared Implement ownership conflict](shared/implement-ownership.md)
- [backlog implementation start](shared/backlog-implementation-start.md)

A budget agent and its binding skill (`skills/{harness}/budget-*/SKILL.md`) share
one page under `workers/`: the skill is the dispatcher side, the agent file the
agent side.

### Not yet diagrammed

Every command of the README's command tables has a page. A node referenced
from a page without one is written in code font with *(not yet diagrammed)*.
