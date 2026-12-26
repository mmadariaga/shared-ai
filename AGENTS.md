# shared-ai — AGENTS.md

Instruction library that orchestrates an AI-assisted development pipeline on top
of [OpenSpec](https://github.com/Fission-AI/OpenSpec). It installs global commands
for **Claude Code** and **opencode**; `bin/` and `sai/tools/` are installer and
engine tooling, not an application.

Read lazily. This file holds orientation and the few rules that break things when
missed. Every contract lives in its own file: follow the pointer instead of
looking for a copy here.

## Useful commands

```bash
npm test                        # full suite (node --test)
npm test -- test/<file>.test.js # one file
npm run test:mutation           # Stryker

npx --allow-git=all github:mmadariaga/shared-ai             # install
npx --allow-git=all github:mmadariaga/shared-ai setup <dir> # refresh a project
npx --allow-git=all github:mmadariaga/shared-ai doctor      # drift report
npx --allow-git=all github:mmadariaga/shared-ai uninstall   # safe removal
```

From a checkout, the same entry points are `node bin/install.js <verb>`.

## Architecture

```
explore → spec(1) → design(2) → implement(3) → review(4) → audits(5-7) → archive
                      ↑                    ↓
               specs approval      fixes + local commits
```

- One source of truth per change: `openspec/changes/{change-name}/`.
- A wrapper (`commands/{harness}/sai-*.md`) carries the capability profile,
  a fetch of one card, and a model unless it inherits the Claude Code session
  model (see **Model default**). The card
  (`sai/commands/{name}/coordinator.md` or `body.md`) loads the policies and step
  files it needs. Routed workers do the technical work and report by file
  reference.
- **Claude Code** and **opencode** are both first-class: same cards, policies,
  and routed worker bindings, rendered per harness from the manifest.
- Compositions: `/sai-plan` = spec → design, `/sai-build` = implement → review →
  fix, `/sai-deep-review` = review → audits → assessment → fix. The audits run
  outside the shared orchestration, in the shape of the review segment of `/sai-deep-review`.

## Repository structure

| Path | What |
|------|------|
| `sai/commands/` | Command cards (`coordinator.md` or `body.md`) and their `steps/` libraries. |
| `sai/policies/` | Cross-cutting contracts the cards fetch. The policy file is the single source. |
| `sai/tools/` | Deterministic tools invoked by prose (`archive-plan.js`, `merge.js`, `change-document.js`, `test-select.js`, `subagent-reports.js`, …). |
| `sai/orchestration/` | Checked-in per-harness routed binding templates; installed bindings are materialized from them (the shared Orchestration Core is retired). |
| `sai/install-manifest.json` | What install, `doctor`, and `uninstall` project, for both harnesses. |
| `commands/`, `agents/`, `skills/` | Sources materialized into the harness roots. Never edit an installed copy. |
| `bin/`, `sai-state/`, `test/` | Installer and CLI, state machines, and the `node:test` suite. |
| `docs/` | Reference documentation — map below. |

## Documentation

Do not read all of it. Open the page your task needs:

```
README.md                        user-facing presentation and usage guide only (see below)
docs/
├── sequential-pipeline.md       phases 1-7: inputs, outputs, options
├── on-demand-commands.md        commit, archive, merge, backfill, pr, branches
├── commands/<name>.md           one page per command
├── review-triage.md             review scope, audits, findings and exclusions
├── project-settings.md          .sai/settings.jsonc keys
├── change-telemetry.md          what each telemetry.md figure means
├── models.md                    model defaults, presets, customization
├── tool-capabilities.md         capability profiles and effective access
├── doctor.md                    install diagnosis, recovery, temp paths
├── skills.md                    behavior skills and triggers
├── backlog.md                   backlog concepts; backlog-commands.md for usage
├── benchmark.md                 outcome benchmark (repository-only)
├── measurements/                committed cost and token baselines
├── internal/flow-diagrams/      flow map, entry README.md — read first to learn how a command,
│                                coordinator, worker, or skill loads, dispatches, and reports
├── adr/0000-INDEX.md            ADR index — read before an architecture change
└── ddr/0000-INDEX.md            DDR index — read before a domain change
```

`sai/SAI_AGENTS.md` indexes the durable artifacts the pipeline writes into a
project: `docs/glossary/0000-INDEX.md` (with its context files), `SAI_LEARNINGS.md`, and both decision indexes.

## Non-negotiables

- **Wrappers, never skills.** Never edit an OpenSpec `SKILL.md`; the OpenSpec CLI
  regenerates it. Behavior lives in cards, policies, and step files.
- **Both harnesses.** A change names Claude Code and opencode with their own
  mechanism, and mirrors `commands/claude/` into `commands/opencode/`.
- **No AI attribution.** No AI credits in commits, PRs, issues, or comments unless
  the user explicitly asks in the conversation.
- **English artifacts.** Code, reports, commit messages, and PR bodies are written
  in English unless the user asks otherwise; chat follows the project chat language (`explore.chatPublicLanguage`) when it is set, otherwise the user's language; the rule covers the unnumbered `sai-*` commands and the segments they follow (`sai/policies/chat-language.md`).
- **Gated publication.** Commands make local commits. A push, a PR/MR, or an
  issue happens only after an explicit answer: `/sai-archive` asks before its
  push unless `archive.pushAfterRun` or `--push` answers it; `/sai-plan` and
  `/sai-build` publish through their publication gates; `--unattended` on
  `/sai-plan`, `/sai-build`, `/sai-archive`, and `/sai-direct-build` is that answer for their pushes
  and PR publications, and never confirms a force push; `/sai-direct-build` asks
  its publication question at Start unless `--publish`, `--unattended`, or a setting answers it; `/to-pr` and `/to-backlog` publish only
  after their own confirmation, which `publication.autoApprove` gives in advance. Destructive or
  shared-system actions follow `skills/universal/safe-operations/SKILL.md`.
- **PR base.** Every PR of this repository targets the version beta branch its
  work started from (`v<version>-beta`, such as `v0.15.1-beta`), never `main`.
  Publication tools propose the GitHub default branch, `main`: pass the beta
  branch as the base, and show it in the publication question.
- **Generated files.** Never edit an installed command or agent file; edit the
  source under `commands/`, `agents/`, or `sai/`, or the manifest.
- **Decision records.** A qualifying architectural or domain decision gets its
  ADR or DDR and index entry at close
  (`sai/policies/decision-record-creation.md`).

## How to change this repo

- **Card, policy, or step:** edit the canonical file under `sai/`.
- **Prompt writing:** before drafting or migrating a wrapper, card, step, policy, agent file, or skill, read `skills/internal/writing-prompts/SKILL.md` and follow its prerequisite and writing rules.
  For other edits to an existing prompt, load `writing-for-agents` before changing it.
- **Installable surface:** update `sai/install-manifest.json` and keep both
  harness projections mirrored; install, `doctor`, and the tests read the same
  manifest.
- **Command:** add `sai/commands/{name}/`, both wrappers, the manifest matrix
  entry for any worker, a `docs/commands/` page, and the README row.
- **Model default:** edit the wrapper frontmatter and the manifest
  `worker-matrix`, then the pinned Claude Code table in
  `test/claude-default-preset-alignment.test.js`; no other file pins models.
  The nine Claude Code coordinators declare no `model` or `effort` (ADR 0366):
  their list lives in `bin/claude-coordinators.js`, and their opencode wrappers
  keep their models.
- **README audience:** `README.md` is a presentation and usage guide for users.
  Keep internals (worker names, step files, rounds, retirement and path-resolution
  rules, test-selection mechanics) in the `docs/` page it links, not in the README.
- **User-visible prompt change:** when a prompt change alters what the user
  sees or answers (a question, an option, an output, a stop, a setting), update
  the README or the `docs/` page it links in the same change.
- **Prompt flow change:** when a prompt change alters a flow (a step, a branch,
  a section title, a dispatch, a load), update the affected pages under
  `docs/internal/flow-diagrams/` in the same change, following its `README.md`.
  Any change to an instruction file then runs
  `node test/helpers/flow-diagrams.js --write`, which refreshes the generated
  Load trees and sizes; `test/flow-diagrams.test.js` fails until it runs.

## Installation

Installed files are managed by the manifest, with the tunable lines owned by the
user: `model`, `effort`, and the hand-set `harness` line on Claude Code (the nine
Claude Code coordinators have no `model` or `effort`); `model`,
optional `variant`, and `harness` on opencode; plus everything after
`<!-- User customizations below this line -->`. Routed workers are materialized
from `agents/{harness}/worker-template.md` plus the matrix. Restart the harness
after installing. Details and recovery: `docs/doctor.md`.
