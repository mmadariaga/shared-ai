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
- [How to use it](#how-to-use-it)
  - [Divide and conquer](#divide-and-conquer)
  - [Choose your implementation strategy](#choose-your-implementation-strategy)
- [Main commands](#main-commands)
- [Utility commands](#utility-commands)
- [Backlog integration](#backlog-integration)
- [Cost-Effective Strategies](#cost-effective-strategies)
- [Project highlights](#project-highlights)
- [Installation](#installation)
- [Post Install](#post-install)
- [Model defaults](#default-opencode-models)
- [Third Party Tools](#third-party-tools)
- [Upgrades](#upgrades)
- [Uninstall](#uninstall)

## Why use this

**You stay in control.** The AI is a peer, not a decision-maker. Choose how much to delegate: approve the plan before any code is written, use unattended routes to review only at selected checkpoints, or fully delegate once the change is clear.

**Spec-driven.** The planned route captures what, why, and the acceptance criteria before code is written, then implements against those contracts. Direct Build and Backfill provide an explicit code-first exception for small changes while still leaving the project documented. Acceptance criteria remain as durable project documentation alongside ADRs and DDRs, giving future changes the context and behavioral contracts they need to add one feature without silently breaking another.

**Knowledge stays in the project.** Each phase writes its own artifact under `openspec/changes/{change-name}/` and `openspec/specs`. When you come back months later — or hand it off to someone else — the reasoning is already there, organized by concern instead of buried in chat history.

**[Cost-effective by design.](#cost-effective-strategies)**

- Each task runs on the cheapest model that can do the job. A CLI tool lets you customize models and effort levels for each project.
- The YAGNI philosophy (You Aren't Gonna Need It) focuses work on what the change actually requires, so tokens aren't wasted on unnecessary scope.
- For codebase research, the research agent prefers CodeGraph for structural questions and `git grep` for text searches, reading specific files directly when needed.
- Framework advantage: SAI already writes specs, ADRs, and DDRs and maintains their indexes, so research counts on it and knows where to start.

**Planned builds verify behavior, not just code.**

- `/sai-plan` writes the tests first, in code: a plan RED worker leaves the interface stubs and the failing tests of the whole change, committed failing, and the build then runs GREEN only, step by step, with a RED worker used only for the findings of a review or audit that need a new test.
- Separate agents own tests and production code, so the implementer cannot weaken a failing test just to pass.
- Checks that need human judgment remain visible rather than being silently marked complete.

**Adversarial review out of the box.**

- Explore challenges the plan or implementation before handing it back to you.
- Run `/sai-deep-review` for a deeper code review and relevant security, performance, and accessibility audits.

## How to use it

Start with an idea in `/sai-explore`, or import existing work using the
[backlog integration](#backlog-integration) skills before exploring it. You can also
pass an issue URL (GitHub issue, GitLab issue or work item, Azure DevOps work item):
`/sai-explore <issue-URL>` imports it and explores only the sections it leaves open.

```text
/sai-explore                       # clarify the change and choose a route
# Choose Plan - Unattended, review the plan, then:
/sai-build <change-name>            # implement, expert and review stages, one commit
/sai-deep-review <change-name>      # deeper review, audits, and the fixes it judges justified
/sai-archive <change-name> [--push yes|no]  # sync specs, archive, optionally push
```

`/sai-build` authorizes local commits as it works: it runs
the implement segment, then an expert stage and a review stage in which the
review worker patches the expert's version, then a final verification, and
squashes the run into one local commit. It asks up to two start questions: whether to publish
a PR/MR ready for review or as a draft when the run ends (answered in advance with
`--publish [yes|no|draft]` or the `pr.publishAfterRun` setting), and whether an
[adversarial expert review](#adversarial-expert-review) checks the built code (answered with
`--expert-review [no|auto|ask]` or the `expertReview.build` setting).

Need broader specialized audits? Add `--full` or `--path <dir>` to `/sai-deep-review`.
Use `--runtime` to run performance diagnostics and browser checks (the flag is the
authorization; add `--url <url>` for the accessibility dev server), or `--parent-branch <branch>` to choose the comparison branch.
See [review options](docs/review-triage.md) for scope and cost trade-offs.

Deep review asks at its start which audits to run (`--unattended` asks nothing),
then selects and applies fixes automatically. The fixes run through the fix RED
(only when a finding needs a new test) and GREEN, the full suite runs once at the
end when the run changed a production file, and the run's temporary commits are
squashed into one final local commit. To apply a finding the run left open, run
`/sai-build`; for an excluded one, first remove its ` (EXCLUDED: …)` mark from the
report. See
[findings and exclusions](docs/review-triage.md#findings-the-run-fixes).

### Divide and conquer

When a change is too large to implement and review safely as one unit, `/sai-explore` breaks it into smaller, dependency-ordered slices:

- **Slice 0 can be a behavior-preserving refactor** when the current design has no clean extension point for the feature.
- **Slice 1 can be a Walking Skeleton** that establishes a thin end-to-end path, allowing the remaining independent slices to proceed in parallel.
- **A throwaway POC can run first** when technical viability is unproven or a bug has competing root-cause theories, running an experiment that discriminates between the candidates you agreed on before the project commits to one.

### Choose your implementation strategy

Once the idea is clear, `/sai-explore` displays the crystallized proposal, optionally reviews it with an independent expert (see [adversarial expert review](#adversarial-expert-review)), asks in three conditional rounds (backlog, branch and assignment; publication approval; route, Direct Build continuation, branch base and publication) that cover backlog capture through `/to-backlog`, local branch preparation through `/new-change-branch`, and the route choice, each answer authorizing only its own action. The continuation answer applies only to Direct Build. The optional questions accept Yes, No, or free text (a slice set's branch question has three choices). New branches are named `<type>/<id>_<name_with_underscores>`; for a multi-slice proposal the branch question offers one shared branch, one chained branch per slice, or none. Each skill keeps its validation and details. Planning or implementation starts only after rounds 1 and 2 finish or are skipped and you explicitly choose a route; the branch is created right after that choice. See the [Explore usage page](docs/commands/sai-explore.md).

| Option | Choose it when | What happens |
|--------|----------------|--------------|
| **Plan - Unattended** | The change needs careful design and you want to approve the plan before coding. More rigorous, but uses more tokens. | Runs [`/sai-plan`](docs/commands/sai-plan.md): prepares, checks, reviews, and commits specs and design, then stops for your feedback. Run `/sai-build` when ready. |
| **Direct Build - Unattended** | The change is small and clear, such as a focused fix. Less planning overhead. | Implements and reviews the change, reconstructs specs, archives it, and makes one final local commit that carries the archived change and, when [change telemetry](#change-telemetry-experimental) is on, its telemetry; local temporary commits per stage are squashed into it. No push unless you answered yes to the publication question. |
| **Manual** | You want to run planning yourself, in another chat or later. | Gives you the change document to paste into `/sai-plan` in a new chat; no worker starts here. Then continue as in [How to use it](#how-to-use-it). |

For sliced work, you choose again for each slice. Ambiguous decisions still come back to you on unattended routes.

A change with no spec-level behavior, such as a pure refactor, tooling, or documentation change, can skip specs. When `/sai-explore` judges a change to be such a case, it asks whether the change document declares `Specs: none — <reason>` in its `## Change` section. You can also ask for the line yourself. Then `/sai-plan` writes only `proposal.md` and sets `skip_specs: true` in `.openspec.yaml`, `/sai-plan` and `/sai-build` work from the proposal, `/sai-status` shows the specs as `skipped`, and `/sai-archive` syncs no delta.

Choose the planned route when you need tests-first implementation. Direct Build
does not use the same RED → GREEN process; check its results before publishing.

### Adversarial expert review

Each product is reviewed by the workers and framing that produced it, so a defect
that producer and reviewer share can reach you. Five command entries offer an
independent, adversarial opinion at the moment their product is about to settle,
on a model you choose in `setup` for the `sai-adversarial-expert-review-worker`
role. Each one resolves its answer from the `--expert-review [no|auto|ask]` flag
where it has one, the answer a resumed run recorded, and its project setting
(`expertReview.explore`, `expertReview.plan`, `expertReview.build`, or
`expertReview.deepReview`), then asks its own question when none answered:

- **`/sai-explore`** asks right after it prints the crystallized change documents,
  before the backlog, branch, route, and publication questions, unless
  `expertReview.explore` answers. The reviewer reads every document of the set
  against its agreed Goal, Scope, Capabilities, and Edge cases, and returns
  findings in the shared artifact review format with corrected copies of the
  documents it would change. You decide once whether to keep the recommended
  corrections, keep all of them, or discard all of them (with `auto` the
  coordinator decides), and each kept correction is re-validated and re-emitted as
  an amendment, then printed again.
- **`/sai-plan`** asks at its start, beside the publication question:
  `--expert-review [no|auto|ask]`, where a bare flag is `auto`. With `auto` or
  `ask`, the reviewer reads the whole plan once after both segments: specs,
  design, plan tests, and stubs. It corrects them directly, and the design worker
  accepts or rejects each change, for at most three feedback rounds; the expert's
  last version stands. With `ask`, you are asked once only when a disagreement is
  left after the last round. The final verification (the mechanical checks and
  every plan test still red by assertion) then runs, and the plan is squashed into
  one local commit.
- **`/sai-build`** asks the same start question. With `auto` or `ask`, the
  expert owns the build after the implement segment: it corrects the production
  files the run changed (test files excluded), and the build worker accepts or
  rejects each change. The review worker then patches the expert's version, and
  the expert accepts or retires each patch. Each stage runs at most three
  feedback rounds and ends in a temporary commit; the final verification and the
  squash into one commit follow. With `no`, the build goes straight to the final
  verification.
- **Direct Build** (the `/sai-explore` route and `/sai-direct-build`) resolves
  its answer once at Start — `--expert-review [no|auto|ask]` on
  `/sai-direct-build`, then `expertReview.build`, then the Start question — and
  runs the checkpoint at `step-6c`, after the backfill execution and before the
  archive preparation. The expert then owns the files the run changed and the
  change artifacts already on disk (`proposal.md`, `specs/`, `.openspec.yaml`):
  it corrects them, and the implementer accepts or rejects each change, for at
  most three feedback rounds. Its corrections get a temporary commit, which the
  final commit squashes. `ask` asks once, after the last round, whether to keep
  the corrections; a headless `/sai-direct-build` that cannot present the Start
  question ends without `Direct build done.`
- **`/sai-deep-review`** asks at its start, in the same round as the audit
  selection, unless `--expert-review` or `expertReview.deepReview` answers (and
  `--unattended` makes it `auto`). With `auto` or `ask`, the expert performs the
  Assessment that decides which findings get fixed, then reviews the fixes in an
  expert stage of at most three feedback rounds. With `no`, the coordinator runs
  the Assessment and no expert stage runs.

In the Plan - Unattended route only `auto` runs the checkpoint. The four settings
are editable in the **Expert
review** section of the post-setup menu; see [project settings](docs/project-settings.md#expert-review).

In every case the worker corrects only what it is allowed to touch: a correction
outside its allowed paths is reverted and reported, and a kept correction that
fails its check reverts every worker change, so the product equals its state
before the checkpoint. The closing report lists the kept and discarded findings
with one reason each, the findings that carried no correction, and the scope
observations. A missing or failed reviewer report costs one line and the run
continues as after `no`, except in `/sai-deep-review`, which stops with no final
commit and keeps its temporary commits for a rerun. A run with a `no` answer
creates no worker, and nothing is pushed by this checkpoint.

## Main commands

| Command | Role | Output |
|---------|------|--------|
| [`/sai-explore`](docs/commands/sai-explore.md) | Clarify the idea and choose how to build it | Proposal handoff, reviewed plan, or completed Direct Build |
| [`/sai-plan`](docs/commands/sai-plan.md) | Plan a change in one run: specs, then design; accepts a change document, a change name, or a backlog issue URL whose Maturity is `Ready to propose`; optionally publish a draft PR/MR and optionally run an adversarial expert review (both answered at the start) | `proposal.md`, `specs/`, `design.md`, `tasks.md`, the interface stubs and failing plan tests, in one local commit; a `yes` or `draft` answer to the start question is the only approval publication needs |
| [`/sai-build`](docs/commands/sai-build.md) | Build a change in one run, with an adversarial expert stage and a patching review stage (answered at the start) | Production code that turns the plan tests green, and one local commit of the whole build |
| [`/sai-deep-review`](docs/commands/sai-deep-review.md) | Coordinate code review and the specialized audits you select at Start, then fix the findings it judges justified; `--full` or `--path` give the review, the triage, and the audits one wider scope; `--unattended` runs with no question | Reports and temporary commits, squashed into one final local commit |
| [`/sai-archive`](docs/commands/sai-archive.md) | Sync specs and archive the completed change | Archived change, optional local commit, and optional push |

The [pipeline reference](docs/sequential-pipeline.md) describes the segments these commands chain. See [review options and fix selection](docs/review-triage.md) for audit scope and handling findings.

## Utility commands

Use these workflows alongside the main pipeline in Claude Code and opencode.

| Command | Purpose |
|---------|---------|
| [`/sai-commit`](docs/commands/sai-commit.md) | Draft a message for staged changes and commit after approval. |
| [`/sai-backfill`](docs/commands/sai-backfill.md) | Reconstruct proposal/specs from a code-first change. |
| [`/sai-direct-build`](docs/commands/sai-direct-build.md) | Build a change from a stored change document file in one unattended run, with one local commit. |
| [`/sai-merge`](docs/commands/sai-merge.md) | Merge, rebase, or squash-rebase with conflict resolution and decision-record repair. |
| [`/sai-worktree`](docs/commands/sai-worktree.md) | Create or remove separate Git working folders so you can work on changes in parallel. |
| [`/sai-status`](docs/commands/sai-status.md) | Check progress for one change or all active changes without modifying files. |
| [`/sai-retire-docs`](docs/commands/sai-retire-docs.md) | Find outdated decision records and specs; archive only the candidates you approve. |
| [`/sai-retrospective`](docs/commands/sai-retrospective.md) | Review past SAI command runs and discuss errors, instruction drift, and improvements, read-only. |
| [`/sai-context-cache-ttl-benchmark`](docs/commands/sai-context-cache-ttl-benchmark.md) | Explicit context-cache lifetime experiment in main or same-model subagent mode on opencode and Claude Code; a missing tool capability reports `unavailable` without sending probes. |
| [`/sai-cache-warmer`](docs/commands/sai-cache-warmer.md) | Explicit periodic waits in this conversation until a local target time plus one minute, on Claude Code and opencode; cache retention and savings are not guaranteed. |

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

### Token-Efficient Languages

Agents reason internally in English to reduce token costs, but respond to you in your language, or in the project chat language (`explore.chatPublicLanguage`) when the project sets one for its `sai-*` commands. Generated documents and code default to English unless you request another language.

### Task-Matched Model Selection
SAI uses different models for different kinds of work, balancing quality and cost. You can customize them per project during setup; see the [default opencode models](#default-opencode-models).

### CodeGraph Integration

Install [CodeGraph](#third-party-tools) to reduce repeated code searches and
the tokens they consume. Project `setup` builds its index when available;
SAI also works without it.
`setup` also reads the installed `codegraph` and `openspec` versions and, when
one is below the minimum SAI supports (CodeGraph 1.6.4, OpenSpec 1.13.1), warns
and offers to upgrade it. After a CodeGraph upgrade it offers `codegraph index`
for an existing `.codegraph/` index, because an index built by an older version
survives the upgrade. Declining never blocks setup, and `doctor` reports an
outdated version as a warning.

With a CodeGraph index, `/sai-build` runs each step's own
tests plus the tests affected by its changed files. A stale index is synced or
rebuilt and a transient codegraph error is retried once before the selection is
given up; a selection that still cannot be trusted runs a reduced set (the step's
tests, the regression guards, a whole-solution compile, and the related tests it
could resolve) and says why. The full suite runs once, at the end of the build,
on the final tree. In a workspace monorepo, tests run per package with each
package's own command, and the final run bypasses a turbo or nx cache.

### Explore Sub-Agent
Research and documentation lookup can run on lower-cost agents that return concise findings instead of filling the main conversation with raw material. This keeps the focus on decisions while reducing cost.

### Executor Sub-Agent

A lower-cost agent can run tests, builds, and linters and report the result briefly, without flooding the main conversation with logs.

### Budget Sub-Agent

Small, well-scoped tasks can go to a lower-cost agent while the main agent handles decisions and synthesis. See [docs/skills.md](docs/skills.md).

### Change telemetry (experimental)

Measure what each change costs. With `experimental.changeTelemetry` on, `/sai-plan`, `/sai-build`, and the Plan - Unattended and Direct Build - Unattended routes of `/sai-explore` write `telemetry.md` in the change folder when they close: tokens, cache hits, cache misses and their overcost, and cost per agent, segment, and command, including the exploration that produced the change and the cache-warming wakes. Anything the harness did not record shows as `unavailable`, never zero. It is off by default; turn it on in `setup` → **Telemetry**. See [change telemetry](docs/project-settings.md#change-telemetry).

## Project highlights

### Spec-Driven Development
Alongside code and tests, SAI records each change's purpose and acceptance criteria. That context helps future developers and AI agents understand why the change was made, instead of leaving the reasoning only in the original requester's head.

### Built-In Code Quality
SAI follows existing project conventions and favors focused changes over speculative abstractions, so the result stays easier to maintain.

### Multi-Pass Review
Review looks for bugs, weak tests, maintainability issues, and missed requirements. `/sai-deep-review` writes its review and audit reports, then selects and applies the fixes it judges justified; `/sai-build` applies the open findings of the reports already in the change. Resolved findings stay visible with a ` (FIXED)` mark so you can distinguish them from open work. See [findings and exclusions](docs/review-triage.md#findings-the-run-fixes) to control what a later `/sai-build` run applies.

### RED → GREEN
The plan RED worker of `/sai-plan` writes the failing tests and the stubs once for the whole change (RED), and `/sai-build` then has a separate agent turn them green step by step (GREEN) without changing the tests; a step with no meaningful test carries a closure criterion that the review checks. If a step's tests already pass, the coordinator checks whether the behavior already exists: when it does, it skips GREEN and records a deviation; otherwise it has the fix RED realign the tests. A review or audit finding that needs a new test goes through the fix RED first.

### Record important decisions
Architecture and domain decision records (ADRs/DDRs) explain choices that future
changes should not undo casually. SAI proposes one when all three criteria apply:
1. **Hard to reverse** — the cost of changing later is meaningful.
2. **Surprising without context** — a future reader would wonder "why did they do it this way?"
3. **Real trade-off** — genuine alternatives existed and one was chosen for specific reasons.

Design marks each qualifying decision with its record family. The implementing command (`/sai-build`, `/sai-deep-review`, or Direct Build) creates the record when its run completes, so the record describes the code that was built.

### Consistent project terminology
Project terms live in `GLOSSARY.md`. Planning reuses them in names, and review checks that new code stays consistent with the project's language.

## Installation

Requires **Node.js 22 or newer**. On opencode it requires version **2.2.0 or later** (tested on 2.2.5) with `experimental.subagent_depth` set to 3 or higher; `doctor` checks both. Provider workflows additionally need their own authenticated CLIs; SAI does not install or authenticate them.

Install shared-AI once for Claude Code, opencode, or both; then run setup in each project you want to use (on Claude Code, setup installs the commands). A read-only `doctor` command checks the installation, and `uninstall` removes managed files.

### npx installer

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
If something looks wrong, run the read-only health check:

```bash
npx --allow-git=all github:mmadariaga/shared-ai doctor
```

See [doctor options](docs/doctor.md) for offline and machine-readable checks.

## Post Install

To change models later, run `setup` again and choose **Model customization** → **Customize models**.
Select individual commands and agents, or load a preset. Opencode supports any
available model; Claude Code supports Anthropic models.

Use the menu's estimates to choose:

- `CONTEXT` — how much material the task needs to handle, from Small to Large.
- `DIFFICULTY` — reasoning demand, from `↑` to `↑↑↑`; use stronger models for harder work.

Choose models by role: `/sai-plan` and the design worker need sound planning,
the `/sai-build` coordinator needs orchestration and evidence-based arbitration,
and GREEN follows the plan.
The defaults do not impose a strict capability ranking between phases. See
[model defaults and customization](docs/models.md).

### Per project installation / override

Use `setup` for project-specific models. For custom instructions, a project-local
command or agent overrides the global file with the same name, except Claude Code
commands, which have no global file:

| Harness | Commands | Agents |
|---------|----------|--------|
| opencode | `.opencode/commands/` | `.opencode/agents/` |
| Claude Code | `.claude/commands/` (project only) | `.claude/agents/` |

On Claude Code the SAI commands exist only in each project's `.claude/commands/`:
the installer never writes them to the user-global root, and it removes any copy
left there, because Claude Code would run that copy instead of the project wrapper.
Run `setup <project-path>` in each project that needs them. A repository without
`setup` has no SAI commands on Claude Code, and the installer outside a git
repository only installs the global parts.

Put custom instructions after the standalone comment in a managed command or agent:

```md
<!-- User customizations below this line -->
```

Installation preserves `model` and `effort` on Claude Code, or `model` and
`variant` on opencode (commands use `model: provider/model#variant`), plus every
byte after that comment. Everything else is overwritten with the current
definition. Older files without the comment retain only their model/reasoning
settings; other edits are overwritten, without a backup.

Upgrading from a version that installed the Claude Code commands in the
user-global root (`~/.claude/commands/`) deletes those copies, and their `model`,
`effort`, and custom instructions are not carried over to the project wrappers.
Copy any customization you want to keep before upgrading, then set it again in
each project's `.claude/commands/` or through `setup` → **Model customization**.

Running the installer also refreshes the SAI command and agent overrides in the
current git repository, and creates its missing Claude Code command wrappers.
Run `setup <project-path>` to refresh another project; on opencode no local
overrides are created unless you customize models. Unrelated filenames
and symbolic links are left alone. Other projects are not scanned.

Retired files are different from current overrides: installation and setup delete
the exact paths declared obsolete in the manifest, even if edited. Renamed agents
are deleted without migrating their tunables or instructions to the new name.
Current-name definitions retain their own settings. Retirement never removes
directories recursively or follows linked directories below the harness root;
unlinking a retired file symlink leaves its target untouched. A linked global
harness root is still cleaned, but a linked project `.claude` or `.opencode`
root is skipped entirely.

The global harness root is resolved the same way by the installer, `doctor`,
uninstall, the generated permission rules, and the fetch tool. On Claude Code it
is `CLAUDE_CONFIG_DIR` when that variable is set, and `~/.claude` otherwise. On
opencode it is the directory `opencode debug paths` reports, then
`XDG_CONFIG_HOME/opencode`, then `~/.config/opencode`. When the resolved root
changes (for example `CLAUDE_CONFIG_DIR` is set after an install in `~/.claude`),
every component works only on the new root: the old copy is neither migrated nor
removed, `doctor` reports the files missing from the new root, and a reinstall
regenerates the permission rules with its absolute path. The fetch tool follows
symbolic links, so a linked install root is a supported layout; its scope check
is lexical and does not compare real paths.

To pre-answer the language, backlog provider, and PR provider questions, run `setup` and use
the entries of the post-setup menu: **Language settings** and **Backlog and PR settings**
open their own submenus (the second one also holds the **Auto-approve publication** row), **Expert review** sets the
[adversarial expert review](#adversarial-expert-review) mode of each checkpoint, the **Telemetry** row turns on
[change telemetry](#change-telemetry-experimental), and **Cache warming** opens the screen
that sets the warming timings of each harness (Claude Code and opencode)
separately. Each value you choose is saved at once. See [project settings](docs/project-settings.md).

### Default opencode models

Both Claude Code and opencode name the generic helpers `budget-explorer`,
`budget-executor`, and `budget-subagent`. Existing opencode users should review
the [agent migration instructions](docs/skills.md#migrating-existing-opencode-agents),
especially project-local overrides and external dispatch references.

The default mix uses DeepSeek V4.1 Flash for coordination, implementation, and
the light helpers, and GPT Luna for code review and the adversarial expert review. It aims for reliable results at moderate cost. See the
[full model table](docs/models.md) or replace the mix through `setup`.

### Example presets

Choose a preset matching your subscriptions, then adjust it for your project.
Save custom mixes under your own name: installation refreshes `[sai-default]-`
presets but keeps personal presets and does not change your project's selections.

| Preset | Choose it for |
|--------|---------------|
| `[sai-default]-oGo-Deepseek.json` | OpenCode Go models throughout: DeepSeek V4.1 Flash for every role except the adversarial expert review worker, which uses GLM 5.3. |
| `[sai-default]-claude+oGo-Opus+Deepseek.json` | opencode with a Claude subscription: Claude Opus for the main coordinators (explore, plan, build, direct build) and the adversarial expert review worker, DeepSeek V4.1 Flash for the other workers and helpers. |
| `[sai-default]-oAI-LUNA.json` | OpenAI Luna for every role, with GPT-5.6 Luna for demanding work, except the adversarial expert review worker, which uses GPT-6.1 Sol. |
| `[sai-default]-oAI-SOL.json` | OpenAI Sol for the more demanding planning/build work, Luna for lighter tasks. |
| `[sai-default]-OPUS.json` | Claude Code: Opus for demanding work, Sonnet and Haiku for lighter tasks. |

Load a preset with `npx --allow-git=all github:mmadariaga/shared-ai setup` → **Model customization** → **Load preset** → **OpenCode** or **Claude Code** → preset name.

### Choosing your models

Use benchmarks to shortlist models, then test them on your project: a good
overall ranking does not guarantee good results for your tasks. Compare the
prices available through your own providers and subscriptions.

![Intelligence vs Cost (Oct 2026)](Intelligence-vs-Cost-(22-Oct-'26).png)
[+ Info](https://artificialanalysis.ai/?models=gpt-6-1-sol-xhigh%2Cmimo-v2-6-flash%2Cglm-5-3-flash%2Cgpt-6-luna-xhigh%2Cclaude-haiku-5-5-high%2Cmimo-v2-6-pro%2Cclaude-sonnet-5-5-high%2Cclaude-opus-5-5%2Cgpt-6-1-sol-high%2Cclaude-haiku-5-5-xhigh%2Cgrok-4-7%2Cgpt-6-luna%2Cclaude-haiku-5-5%2Cqwen3-8-flash-next%2Cgpt-6-1-sol-medium%2Cclaude-haiku-5-5-medium%2Cgpt-6-1-sol%2Cgrok-4-6%2Cmuse-spark-1-3-xhigh%2Cclaude-opus-5-5-xhigh%2Cgpt-6-1-sol-low%2Cclaude-opus-5-5-medium%2Cclaude-opus-5-5-high%2Cminimax-m3-1-flash%2Cdeepseek-v4-1-flash-1017%2Cqwen3-8-27b&coding-agents=execution-time&intelligence=agentic-index&intelligence-efficiency=cost-per-task&total-cost=intelligence-vs-total-cost&cost=intelligence-vs-cost-per-task#intelligence-efficiency-tabs)

Other rankings that can help you choose:

- Edge case and code quality focused benchmark: https://aicodingdaily.com/leaderboard
- Bug Hunt Bench (score vs cost): https://bughunt.productcompass.pm/?preset=featured&view=scatter
- Cybersecurity benchmark (CVE rediscovery): https://x.com/pilvar222/status/2113260594547524087
- Front-end web development: https://arena.ai/leaderboard/code/webdev

## Third Party Tools

**[CodeGraph](https://github.com/colbymchenry/codegraph)** is offered during
installation. Recommended to reduce code-search overhead and token use; its
index stays local. Project `setup` prepares the index. SAI works without it.

Matt Pocock's **[writing-for-agents](https://github.com/mattpocock/skills)** is offered during installation if it is not already installed. Installing it is recommended because it helps improve `/sai-explore` results.

## Upgrades

Run the installation script again, restart Claude Code or opencode, then run
`setup` in each project and check the result with `doctor`:

```bash
npx --allow-git=all github:mmadariaga/shared-ai
npx --allow-git=all github:mmadariaga/shared-ai setup /path/to/your/project
npx --allow-git=all github:mmadariaga/shared-ai doctor
```

Instructions, tools, and agent files from different versions do not work
together, so upgrade every harness you use.

On Claude Code, upgrading from a version that installed the commands in the
user-global root deletes those copies without migrating their `model`, `effort`,
or custom instructions; see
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
