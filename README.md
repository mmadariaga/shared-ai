# Shared-AI

AI commands for reliable, cost-efficient software development, designed and tested to work well with budget models.

Start with one command: **`/sai-explore`**. It helps you clarify the idea and choose the right path through the remaining phases.

Built on top of [OpenSpec](https://github.com/Fission-AI/OpenSpec): OpenSpec owns the lifecycle and artifact structure. Shared-AI owns the code, quality and cost efficiency layers.

Works great on **opencode v2** (minimum 2.2.0, tested on 2.2.5) with an **opencode-go** subscription + any frontier model provider sub (Anthropic / OpenAI / OpenCode Zen). opencode v1 is not supported. Can also run on **Claude Code**.

## TL;DR

Spec-driven: agree on purpose and acceptance criteria before development. For urgent or small changes that start in code, **`/sai-backfill`** can reconstruct the specification afterward.

Structured as a flexible framework rather than a collection of standalone skills (such as Matt Pocock's).

Install shared-AI once, then set up each project (on Claude Code, `setup` is what installs the commands into the project):

```bash
# 1. Install shared-AI
npx --allow-git=all github:mmadariaga/shared-ai
# 2. In each project where you want to use shared-AI:
npx --allow-git=all github:mmadariaga/shared-ai setup /path/to/your/project
```
[More installation details](#installation).

In the configured project, start with `/sai-explore`:

![Workflow](workflow.png)

## Index

- [Why use this](#why-use-this)
- [Project highlights](#project-highlights)
- [How to use it](#how-to-use-it)
  - [Divide and conquer](#divide-and-conquer)
  - [Choose your implementation strategy](#choose-your-implementation-strategy)
  - [Expert agent](#expert-agent)
- [Main commands](#main-commands)
- [Utility commands](#utility-commands)
- [Backlog integration](#backlog-integration)
- [Cost-Effective Strategies](#cost-effective-strategies)
- [Models](#models)
  - [Model defaults](#model-defaults)
  - [Example presets](#example-presets)
  - [Choosing your models](#choosing-your-models)
- [Installation](#installation)
- [Isolated sandboxes](#isolated-sandboxes)
- [Customization](#customization)
- [Third Party Tools](#third-party-tools)
- [Upgrades](#upgrades)
- [Uninstall](#uninstall)

## Why use this

**You stay in control.** The AI is a peer, not a decision-maker. Choose how much to delegate: approve the plan before any code is written, use unattended routes to review only at selected checkpoints, or fully delegate once the change is clear.

**Spec-driven.** The planned route captures what, why, and the acceptance criteria before code is written, then implements against those contracts. Direct Build and Backfill provide an explicit code-first exception for small changes while still leaving the project documented. Acceptance criteria remain as durable project documentation alongside ADRs and DDRs, giving future changes the context and behavioral contracts they need to add one feature without silently breaking another.

**Knowledge stays in the project.** Each phase writes its own artifact under `openspec/changes/{change-name}/` and `openspec/specs`. When you come back months later — or hand it off to someone else — the reasoning is already there, organized by concern instead of buried in chat history.

**[Cost-effective by design.](#cost-effective-strategies)**

- One agent drafts, an independent [expert agent](#expert-agent) finishes: the expert agent takes over and finishes the result at three points (the crystallized change, the plan, and the implementation), so the agent that produced a draft never judges it alone. A CLI tool lets you customize models and effort levels for each project.
- The YAGNI philosophy (You Aren't Gonna Need It) focuses work on what the change actually requires, so tokens aren't wasted on unnecessary scope.
- For codebase research, the research agent prefers CodeGraph for structural questions and `git grep` for text searches, reading specific files directly when needed.
- Framework advantage: SAI already writes specs, ADRs, and DDRs and maintains their indexes, so research counts on it and knows where to start.

**Planned builds verify behavior, not just code.**

- `/sai-plan` writes the failing tests of the whole change first, and `/sai-build` then turns them green step by step.
- Separate agents own tests and production code, so the implementer cannot weaken a failing test just to pass.
- Checks that need human judgment remain visible rather than being silently marked complete.

**Expert agent out of the box.**

- An independent [expert agent](#expert-agent) takes over and corrects the crystallized change in `/sai-explore`, the plan in `/sai-plan`, and the implementation in `/sai-build` before handing each back to you.
- Optionally, run `/sai-deep-review` for specific security, performance, and accessibility audits.

## Project highlights

### Spec-Driven Development
Alongside code and tests, SAI records each change's purpose and acceptance criteria. That context helps future developers and AI agents understand why the change was made, instead of leaving the reasoning only in the original requester's head.

### Built-In Code Quality
SAI follows existing project conventions and favors focused changes over speculative abstractions, so the result stays easier to maintain.

### Multi-Pass Review
Every `/sai-build` already includes a general adversarial review: it looks for bugs, weak tests, maintainability issues, and missed requirements, and fixes them before the final commit. `/sai-deep-review` is optional: run it when the change needs specific security, performance, or accessibility audits. It writes its reports, then selects and applies the fixes it judges justified. See [findings and exclusions](docs/review-triage.md#findings-the-run-fixes).

### RED → GREEN
The plan phase writes the failing tests (RED) that the build must turn green
(GREEN). This lets you review the design before any feature code exists, keeps
the tests and the implementation in separate hands, and stops the implementer
from weakening a test just to make it pass.

### Record important decisions
Architecture and domain decision records (ADRs/DDRs) explain choices that future
changes should not undo casually. SAI proposes one when all three criteria apply:
1. **Hard to reverse** — the cost of changing later is meaningful.
2. **Surprising without context** — a future reader would wonder "why did they do it this way?"
3. **Real trade-off** — genuine alternatives existed and one was chosen for specific reasons.

The record is written when the implementing command (`/sai-build`, `/sai-deep-review`, or Direct Build) completes, so it describes the code that was built.

### Consistent project terminology
Project terms live in `docs/glossary/`, indexed by `docs/glossary/0000-INDEX.md`, with one file per domain context. Planning reuses them in names, and review checks that new code stays consistent with the project's language.

## How to use it

Start with an idea in `/sai-explore`, or pass it an issue URL (GitHub, GitLab, or
Azure DevOps) to start from existing work.

Small, clear change (Direct Build):

```text
/sai-explore                       # clarify the change, then choose Direct build
/sai-direct-build <backlog-item-url>  # new chat: implement, archive, and commit locally
/to-pr                              # publish the PR/MR after your approval
```

Change that needs a plan:

```text
/sai-explore                       # clarify the change and save it to your backlog
/sai-plan <backlog-item-url>        # specs, design, and failing tests; review the plan
/sai-build <change-name>            # implement, review, and commit locally
/sai-deep-review <change-name>      # optional: security, performance, and accessibility audits
/sai-archive <change-name>          # sync specs and archive the change
/to-pr                              # publish the PR/MR after your approval
```

`/sai-build` and `/sai-deep-review` ask their questions at the start and then run
unattended, ending in one local commit. Nothing is pushed or published without
your answer. See the [command pages](#main-commands) for options.

### Divide and conquer

When a change is too large to implement and review safely as one unit, `/sai-explore` breaks it into smaller, dependency-ordered slices:

- **Slice 0 can be a behavior-preserving refactor** when the current design has no clean extension point for the feature.
- **Slice 1 can be a Walking Skeleton** that establishes a thin end-to-end path, allowing the remaining independent slices to proceed in parallel.
- **A throwaway POC can run first** when technical viability is unproven or a bug has competing root-cause theories, running an experiment that discriminates between the candidates you agreed on before the project commits to one.

### Choose your implementation strategy

When you bring an issue, `/sai-explore` checks agreed sections against the code without asking about drift. It skips validation if you already reported drift or no section is agreed.

Once the idea is clear, `/sai-explore` shows the resulting change document and can
hand it to the [expert agent](#expert-agent). It then asks whether to publish
the change to your backlog, and which route to take. Both routes start in a new
chat: `/sai-explore` prints the `/sai-plan` or `/sai-direct-build` command for you
to run, and that command asks its own branch, assignment, and publication
questions. Each answer authorizes only its own action, and nothing is planned or
built until you run the printed command. See the
[Explore usage page](docs/commands/sai-explore.md).

| Option | Choose it when | What happens |
|--------|----------------|--------------|
| **Direct build** | A bug or a small, clear change without specs, unless a Plan criterion applies. Less planning overhead. | Prints one `/sai-direct-build` example to run in a new chat: it implements and reviews the change, reconstructs specs, archives it, and makes one final local commit. No push unless you answer yes to its publication question. |
| **Plan** | The change needs new specs and tests, careful design, or tests-first implementation, or it is large. For a bug, needing either new specs or new tests is enough. More rigorous, but uses more tokens. | Prints one `/sai-plan` example to run in a new chat: it prepares, checks, reviews, and commits specs and design, then stops for your feedback. Run `/sai-build` when ready. |

`/sai-explore` adds ` (Recommended)` to one of the two labels without reordering them. **Plan** wins if both descriptions fit or neither does. To stop without publishing or choosing a route, answer `Do not publish and stop` to the backlog question. For sliced work, it prints the command for the first slice, and you run it again for each next slice in a new chat. Ambiguous decisions still come back to you on unattended routes.

A change with no spec-level behavior, such as a pure refactor, tooling, or
documentation change, can skip specs; `/sai-explore` offers it when it applies.

Choose the planned route when you need tests-first implementation. Direct Build
does not use the same RED → GREEN process; check its results before publishing.

### Expert agent

The agents that produce a change also judge it, so they can share the same blind
spots. The expert agent flips the roles at the end of a phase:

1. **Ownership changes.** A fresh agent takes ownership of the result and
   corrects it directly, instead of handing back a list of comments.
2. **The original agent reviews.** The agent that produced the result now reviews
   the expert's version adversarially, and the expert accepts or rejects each
   objection. The expert has the last word.

It is the expert stage of the [cost strategy](#cheap-draft-expert-agent).

| Command | What the expert takes over |
|---------|----------------------------|
| `/sai-explore` | The change document, before you choose how to build it. Here you decide which corrections to keep. |
| `/sai-plan` | The whole plan: specs, design, and tests. |
| `/sai-build` and Direct Build | The code the run wrote. |
| `/sai-deep-review` | The decision on which audit findings are worth fixing, and then the fixes. |

Each command asks whether to bring in the expert agent. To stop the question, set a
default per command in `setup` → **Expert agent**: skip it, run it and keep the
expert's version, or run it and ask you when the expert and the agent that
produced the result still disagree. Choose the expert's model in `setup` →
**Model customization**. See [project settings](docs/project-settings.md#expert-agent).

## Main commands

| Command | Role | Output |
|---------|------|--------|
| [`/sai-explore`](docs/commands/sai-explore.md) | Clarify the idea and choose how to build it | A change document, backlog item, or `/sai-plan` or `/sai-direct-build` hand-off |
| [`/sai-plan`](docs/commands/sai-plan.md) | Plan a change from a document, name, or backlog issue marked `Ready to propose`, optionally with feedback. Choose whether to use the expert or publish a draft PR/MR at Start. | Verified specs and design, with interface stubs and failing tests where applicable, in one local commit when there are changes. |
| [`/sai-build`](docs/commands/sai-build.md) | Build a change in one run, with an optional expert agent stage (answered at the start) and a patching review stage that always runs | Production code that turns the plan tests green, and one local commit of the whole build |
| [`/sai-deep-review`](docs/commands/sai-deep-review.md) | Coordinate code review and the specialized audits you select at Start, then fix the findings it judges justified; `--full` or `--path` give the review, the triage, and the audits one wider scope; `--unattended` runs with no question | Reports and fixes in one final local commit |
| [`/sai-archive`](docs/commands/sai-archive.md) | Sync specs and archive the completed change | Archived change, optional local commit, and optional push |

The [pipeline reference](docs/sequential-pipeline.md) describes the segments these commands chain. See [review options and fix selection](docs/review-triage.md) for audit scope and handling findings.

## Utility commands

Use these workflows alongside the main pipeline in Claude Code and opencode.

| Command | Purpose |
|---------|---------|
| [`/sai-commit`](docs/commands/sai-commit.md) | Draft a message for staged changes and commit after approval. |
| [`/sai-backfill`](docs/commands/sai-backfill.md) | Reconstruct proposal/specs from a code-first change. |
| [`/sai-direct-build`](docs/commands/sai-direct-build.md) | Build a change from a change document crystallized by `/sai-explore` (pasted, stored file and hash, or its published issue) in one unattended run, with one local commit and an optional publication. Refuses a change name or free text. |
| [`/sai-merge`](docs/commands/sai-merge.md) | Merge, rebase, or squash-rebase with conflict resolution and decision-record repair. |
| [`/sai-worktree`](docs/commands/sai-worktree.md) | Create or remove separate Git working folders so you can work on changes in parallel. |
| [`/sai-status`](docs/commands/sai-status.md) | Check progress for one change or all active changes without modifying files. |
| [`/sai-retire-docs`](docs/commands/sai-retire-docs.md) | Find outdated decision records, specs, and the instruction passages that still apply them; archive only the candidates you approve. |
| [`/sai-retrospective`](docs/commands/sai-retrospective.md) | Review past SAI command runs and discuss errors, instruction drift, and improvements, read-only. |
| [`/sai-context-cache-ttl-benchmark`](docs/commands/sai-context-cache-ttl-benchmark.md) | Measure how long the context cache lives in this conversation or a same-model subagent. |
| [`/sai-cache-warmer`](docs/commands/sai-cache-warmer.md) | Keep this conversation active with periodic waits until a local target time plus one minute; cache retention and savings are not guaranteed. |

See the [utility command reference](docs/on-demand-commands.md) for options.

## Backlog integration

Bring backlog items into the discussion, save ideas for later, create a branch,
and publish completed work for review. These skills
retain the current conversation in Claude Code and opencode and need no OpenSpec.

| Command | Purpose |
|---------|---------|
| [`/from-backlog <reference>`](docs/commands/from-backlog.md) | Read a GitHub/GitLab issue or Azure Boards work item, including its description and comments, into the discussion. |
| [`/from-next-backlog-item`](docs/commands/from-next-backlog-item.md) | Select and import a highest-priority eligible item from a chosen backlog; takes no arguments. |
| [`/to-backlog`](docs/commands/to-backlog.md) | Capture agreed work in a new item, or update the originating item's title and description, after approval. |
| [`/new-change-branch`](docs/commands/new-change-branch.md) | Create and switch to a local change branch from a base you select; reuse the current discussion for its name. |
| [`/to-pr`](docs/commands/to-pr.md) | Create/update a GitHub PR, GitLab MR, or Azure Repos PR from committed changes; push and publication share one approval. New GitHub/GitLab requests are assigned to you, get matching existing labels, and close their linked issues. |

Use `/from-backlog` when you already know the item, or `/from-next-backlog-item`
to pick from your backlog. Import is read-only; you decide what to do next.
Use `/to-backlog` to save an agreed idea for later. If the conversation started
from an existing item, it updates that item instead of creating another.

Creating a branch is local; PR publication and any push it needs require your
approval.

Importing or publishing requires Node.js and an authenticated provider CLI: `gh`, `glab`, or Azure CLI
with the azure-devops extension. See [Backlog workflows](docs/backlog.md) for
supported references, destination settings, ordering limits, and recovery, and the
[backlog command reference](docs/backlog-commands.md) for options.

## Cost-Effective Strategies

Spend stronger models on decisions and cheaper models on routine work.

### Cheap draft, expert agent

A low-cost model makes the first pass. At the end of the phase, the
[expert agent](#expert-agent) takes ownership and finishes it,
and the low-cost model reviews the expert's version adversarially. The expert
agent's model is configured in Model customization and is not part of the
promise. The expert steps in at the end of three phases:

1. **Explore:** the crystallized change document, before you choose a route.
2. **Plan:** the whole plan from `/sai-plan` (specs, design, and plan tests).
3. **Build:** the implementation from `/sai-build` or Direct Build.

You pay advanced-model rates only for finishing each product, not for producing it.

### Token-Efficient Languages

Agents reason internally in English to reduce token costs, but respond to you in your language, or in the project chat language (`explore.chatPublicLanguage`) when the project sets one for its `sai-*` commands. Generated documents and code default to English unless you request another language.

### Task-Matched Model Selection
SAI uses different models for different kinds of work, balancing quality and cost. You can customize them per project during setup; see [Models](#models).

### CodeGraph Integration

[CodeGraph](#third-party-tools) is an optional local index of your code. With it,
agents answer questions such as "who calls this function?" in one lookup instead of
many searches and file reads, which saves tokens. `/sai-build` also uses it to run,
after each step, only the tests affected by that step's changes, and the full suite
once at the end; see [`/sai-build`](docs/commands/sai-build.md).

Project `setup` builds the index when CodeGraph is installed. SAI works without it.

### Lower-cost helper agents

- **Explore:** research and documentation lookup return concise findings instead of filling the main conversation with raw material.
- **Executor:** tests, builds, and linters run and report the result briefly, without flooding the conversation with logs.
- **Budget:** small, well-scoped tasks go to a cheaper agent while the main agent handles decisions and synthesis.

See [docs/skills.md](docs/skills.md).

## Models

Change models at any time: run `setup` and choose **Model customization** →
**Customize models**, then select individual commands and agents, or load a preset.
opencode supports any available model; Claude Code supports Anthropic models.

### Model defaults

SAI ships [presets](#example-presets) for Claude Code, and for opencode with
OpenAI or OpenCode Go.

### Example presets

Choose a preset matching your subscriptions, then adjust it for your project.
Save custom mixes under your own name: installation refreshes `[sai-default]-`
presets but keeps personal presets and does not change your project's selections.

| Preset | Choose it for |
|--------|---------------|
| `[sai-default]-opencodeGo.json` | OpenCode Go models throughout: DeepSeek V4.1 Flash for every role except the expert agent, which uses GLM 5.3. |
| `[sai-default]-openAI.json` | OpenAI Luna for every role, with GPT-5.6 Luna for demanding work, except the expert agent, which uses GPT-6.2 Sol at medium. |
| `[sai-default]-Claude.json` | Opus at medium effort for the expert agent, `/sai-retire-docs`, and `/sai-retrospective`; Haiku for all other preset roles (medium effort for light roles, high otherwise). The nine coordinator commands run on your session model and are not in the preset. |

Load a preset with `npx --allow-git=all github:mmadariaga/shared-ai setup` → **Model customization** → **Load preset** → **OpenCode** or **Claude Code** → preset name.

### Choosing your models

**Recommended setup:** cheap models for the routine roles; the
`sai-expert-worker` model is chosen in Model customization. This is the
[cheap draft, expert agent](#cheap-draft-expert-agent) strategy, and the
[example presets](#example-presets) follow it.

Use benchmarks to shortlist models, then test them on your project: a good
overall ranking does not guarantee good results for your tasks. Compare the
prices available through your own providers and subscriptions.

![Intelligence vs Cost (Dec 2026)](Intelligence-vs-Cost-(21-Dec-'26).png)
[+ Info](https://artificialanalysis.ai/?models=gpt-6-3-astra-low%2Cclaude-sonnet-5-6-low%2Cgpt-6-luna-xhigh%2Cqwen4-35b-a3b-high%2Cclaude-opus-5-6-medium%2Cgemini-helium-high%2Cgpt-6-3-astra-persistent%2Cclaude-sonnet-5-6-high%2Ckimi-k3-1-pro%2Cgpt-6-luna%2Cgpt-6-3-astra-high%2Cdeepseek-v4-1-flash%2Cgpt-6-2-sol-medium%2Cgpt-6-3-astra-medium%2Cclaude-opus-5-6-high%2Cgemini-4-neon-high%2Cclaude-haiku-5-5-medium%2Cclaude-sonnet-5-6-medium%2Cglm-5-4%2Cqwen4-max&coding-agents=execution-time&intelligence=agentic-index&total-cost=intelligence-vs-total-cost&cost=intelligence-vs-cost-per-task&capability-index=engineering)

Other rankings that can help you choose:

- Edge case and code quality focused benchmark: https://aicodingdaily.com/leaderboard
- Bug Hunt Bench (score vs cost): https://bughunt.productcompass.pm/?preset=featured&view=scatter
- Front-end web development: https://arena.ai/leaderboard/code/webdev

## Installation

Requires **Node.js 22 or newer**. On opencode it requires version **2.2.0 or later** (tested on 2.2.5) with `experimental.subagent_depth` set to 2 or higher. Provider workflows additionally need their own authenticated CLIs; SAI does not install or authenticate them.

Install shared-AI once for Claude Code, opencode, or both; then run setup in each project you want to use (on Claude Code, setup installs the commands). `uninstall` removes managed files.

```bash
# 1. Install shared-AI
npx --allow-git=all github:mmadariaga/shared-ai
```

Repeat `--allow-git=all` for each GitHub-source `npx` invocation below; npm 12 blocks Git references by default.

Choose Claude Code, opencode, or both. The installer offers missing opencode
and the recommended [third-party tools](#third-party-tools).

```bash
# 2. In each project where you want to use shared-AI:
npx --allow-git=all github:mmadariaga/shared-ai setup /path/to/your/project
```

- Installs OpenSpec with your approval if missing and configures the project workflow.
- Builds a CodeGraph index when available.
- Offers model customization for the project.

Restart Claude Code or opencode after installation to load the commands and agents.

## Isolated sandboxes

Run shared-AI in a Docker Sandboxes (`sbx`) sandbox, with Claude Code, OpenCode, or both, and keep your provider keys on the host. The agents see only the folder you mount and the hosts their kit allows. See the [sandboxes guide](docs/sandboxes.md).

## Customization

### Project settings

Run `setup` on a project to pre-answer questions from the post-setup menu:
**Language settings**, **Backlog and PR settings** (including **Publish without human
review of the PR message**), **Expert agent** for each
[expert agent](#expert-agent) checkpoint, and **Cache warming** per
harness. Each value is saved at once. See [project settings](docs/project-settings.md).

### Per project installation / override

Use `setup` for project-specific models. For custom instructions, a project-local
command or agent overrides the global file with the same name, except Claude Code
commands, which have no global file:

| Harness | Commands | Agents |
|---------|----------|--------|
| opencode | `.opencode/commands/` | `.opencode/agents/` |
| Claude Code | `.claude/commands/` (project only) | `.claude/agents/` |

On Claude Code the SAI commands exist only in each project's `.claude/commands/`,
so run `setup <project-path>` in each project that needs them.

Put custom instructions after the standalone comment in a managed command or agent:

```md
<!-- User customizations below this line -->
```

Upgrades keep your model settings and every byte after that comment; the rest of
the file is replaced with the current definition. See
[keeping your configuration](docs/models.md#keeping-your-configuration).

## Third Party Tools

**[CodeGraph](https://github.com/colbymchenry/codegraph)** is offered during
installation. Recommended to reduce code-search overhead and token use; its
index stays local. Project `setup` prepares the index. SAI works without it.

Matt Pocock's **[writing-for-agents](https://github.com/mattpocock/skills)** is offered during installation if it is not already installed. Installing it is recommended because it helps improve `/sai-explore` results.

## Upgrades

Run the installation script again, restart Claude Code or opencode, then run
`setup` in each project:

```bash
npx --allow-git=all github:mmadariaga/shared-ai
npx --allow-git=all github:mmadariaga/shared-ai setup /path/to/your/project
```

Instructions, tools, and agent files from different versions do not work
together, so upgrade every harness you use.

**Customize per project, not in the global installation.** Every upgrade rewrites
the global files, so edits made there are lost. See
[Per project installation / override](#per-project-installation--override).

## Uninstall

```bash
npx --allow-git=all github:mmadariaga/shared-ai uninstall
```

Shows what will be removed and asks for confirmation.

- `--dry-run`: preview without changing anything.
- `--yes`: skip confirmation, for scripts or CI.

Custom instruction overrides, project setup files, opencode configuration, and
external tools are preserved. Removing SAI does not remove your project specs.
