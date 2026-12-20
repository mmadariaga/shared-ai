> **POST-HOC RECORD** — This proposal records the approved prompt-standard pass over `/sai-worktree`, decisions WT.1–WT.6 and editorial notes E.1–E.3, applied on top of the agent ↔ subagent protocol passes (P.1–P.34), the `/sai-plan`, `/sai-build`, `/sai-backfill` (B.1–B.23), `/sai-merge` (M.1–M.32), `/sai-archive` (A.1–A.25), `/sai-commit`, `/sai-direct-build` (DB.1–DB.17), `/sai-deep-review` (DR.1–DR.23), `/to-backlog` (TB.1–TB.24), `/to-pr` (TP.1–TP.17), backlog-assignment (BIS.1–BIS.13), spec worker (SW.1–SW.17), plan RED (RW.1–RW.17), GREEN (GW.1–GW.14), budget agents (BA.1–BA.11), `/sai-retrospective` (RT.1–RT.9), skills (BU.1, FE.1–FE.6, FB.1–FB.6, FN.1–FN.4), `/sai-retire-docs` (RD.1–RD.7), skill-pages (SO.1–SO.2, TL.1, CW.1–CW.5, CB.1–CB.5), and `/sai-status` (ST.1–ST.6) passes. Specs were edited in place; ADR 0358 and ADR 0359 record the qualifying decisions.

## Why

`sai/commands/worktree/body.md` was a 0.9k `<TASK>` shell whose only work was to fetch `sai/commands/worktree/instructions.md` (5.9k) on every run; no other file loaded it, so the split bought no deferred load, only an indirection. The shell read "User's request: the wrapper's `arguments_value`" while the step file said `$ARGUMENTS` is ignored, and its chat-language line named a worker dispatch the command never makes. `tool-resolution.md` sat behind a `Fetch?` "at this read" whose condition holds on every run (`/sai-worktree` is an outer command, so the chat-language read always runs), costing one extra `fetch.js` call and Read turn, while the tool step named the policy as a bare pointer. The step file restated the tool help (a sub-command table), `remember.md` § Closed-choice prompts, `tool-resolution.md`, and `safe-operations`.

The card branches on result fields and refusal reasons (`deletable`, `proposedName`, `indexAnnouncement`, `indexing.status`, `statusLines`, `branchDeletionApplicable`, `dirty`, `unmerged`, `merge-check-skipped`) that `worktree.js --help` did not name, and the top-level help stated no exit codes.

## What Changes

**Worktree card (`sai/commands/worktree/body.md`)**

- WT.1: one card — `# `/sai-worktree``, the header loads, `## Goal` (objective; done when the user picks `Exit`; no OpenSpec prerequisite; the wrapper's `arguments_value` is ignored; the tool decides, the session presents; the mutation scope with its two exceptions; the five-element question anatomy named; the free-text and invalid-reply rule), `## The worktree tool` (invocation literal, "Show tool output verbatim", the three exit rules, the unparsable-payload rule), and `## Step 1`–`## Step 4`. `<TASK>` … `</TASK>`, "Follow instruction on <TASK> step by step", "## Load behaviors / instructions (in order)", "## Run / User's request", "or worker dispatch", and the `## Role` identity line leave. `sai/commands/worktree/instructions.md` is deleted. Header load order: verified-precondition-handback (`Fetch?`), public-chat, chat-language, obstacle-escalation (`Fetch?`), safe-operations, tool-resolution, remember.
- WT.2: ``Fetch `@sai/policies/tool-resolution.md` `` is unconditional among the header loads; the ``Fetch? … at this read`` goes.
- WT.3: gone, with the covering source: the tool-path restatement (`tool-resolution.md`, always loaded); the sub-command table (`--help`, WT.4); the "touches no production code and no `openspec/`" sentence (the mutation-scope sentence and `remember.md`); the native-picker mechanics (`remember.md` § Closed-choice prompts); the free-slot parenthesis, the `create` refusal-cause list and its separate step, the `index` status list, the `deletable` parenthesis, the detached-target sentence, and the `delete-branch` exit-0 sentence (`--help`, WT.4); the "any other exit 1, or exit 2" items (§ The worktree tool); the closing "Return to Step 1" items (Step 2 owns it). "exit 0 — removed; … no confirmation was needed" becomes "Picking a clean target is the confirmation of its removal" (`safe-operations`: a user selection the command defines as pre-authorizing the operation). Every user literal, question, option order, confirmation, `--force` rerun, and early return is kept.
- WT.5: Delete keeps `remove` then `delete-branch`; the card does not name `destroy`.

**Tool (`sai/tools/worktree.js`)**

- WT.4: `USAGE` gains top-level `notes` with the exit codes and the refusal payload (`ok: false`, `action`, `refused: true`, `reason`, `message`, plus the fields each reason lists). Per sub-command notes: `inventory` (the `git worktree prune` it runs; `worktrees[]` fields `name`, `path`, `branch` null when detached, `detached`, `isMain`, `isCurrent`, `deletable` false for the main and the current worktree; `proposedName`, `proposedBranch`, `proposedPath` as the smallest free `worktree-<n>` slot, reused; `mainWorktreeDir`, `siblingRoot`, `mainRepoName`, `mainBranch`, `mainDetached`, `currentWorktreeDir`); `create` (branch derivation; `name`, `path`, `branch`, `indexAnnouncement`; reasons `invalid-name`, `directory-exists`, `invalid-branch`, `branch-exists`, `git-refused`); `index` (never fatal; exit 2 on a missing path; `path`, `indexing` with `status` `created` | `unavailable` | `failed` and `message`); `remove` (`name`, `path`, `branch`, `forced`, `statusLines`, `branchDeletionApplicable` false for a detached worktree; reasons `not-registered`, `not-deletable`, `dirty` with `statusLines`, `git-refused`); `delete-branch` (deletes a branch merged into the main worktree's branch; `branch`, `forced`, `merged`, `mergeCheckSkipped`, `mainBranch`; reasons `branch-missing`, `unmerged`, `merge-check-skipped`, `git-refused`); `destroy` (result fields, reasons `mismatch`, `remove-failed`, `delete-branch-failed`, and that it serves `/sai-explore`'s POC lane). Non-help stdout, exit codes, and exports (`main, parsePorcelain, deriveBranch, findFreeSlot, usage, USAGE`) are unchanged.
- E.1: the header comment says `destroy` serves the `/sai-explore` POC lane.

**Manifest**

- Retirement `retired-worktree-instructions` (class `sai`, path `commands/worktree/instructions.md`, harnesses `claude` and `opencode`) with the SHA-256 of each of the 7 distinct committed versions of the file at `sai/commands/worktree/` and its earlier path `sai/instructions/worktree.md`.

**Specs (only sentences a decision made false)**

- `worktree-command-distribution`: § Shared slimmed body and instruction — the body opens with its heading and objective instead of a `<TASK>` block, loads `tool-resolution.md` and `remember.md` in its header, and carries the selector loop itself (no separate instruction file); scenario "Body starts with the TASK block" → "Body starts with its heading and objective"; scenario "Body loads the safety layer only" reads the header loads and drops "the worktree instruction"; § Existing glob projections — the installer scenario drops `sai/commands/worktree/instructions.md`; § OpenSpec prerequisites omitted — the requirement and the scenario "The exception is documented" name `sai/commands/worktree/body.md`.
- `source-layout`: the folded-instructions scenario drops `worktree` from the list of commands with `sai/commands/{name}/instructions.md`.
- Rechecked and unchanged: `worktree-execution` (O.2 left open), `worktree-selector-loop`, `worktree-deletion`, `worktree-creation`, `worktree-inventory`, `worktree-create-indexing`, `worktree-tool-engine` (its consuming-instruction sentence still holds through `tool-resolution.md`), `legacy-orchestration-retirement` (the card still loads public-chat and obstacle-escalation and reads `arguments_value`), `agent-tool-usage-help` (already lists `worktree`).

**Tests**

- `test/worktree-tool.test.js`: the card test reads `sai/commands/worktree/body.md`, slices on `## Step 3` / `## Step 4`, keeps every behavioral pin, replaces the tool-resolution restatement pins with a pin on the unconditional ``Fetch `@sai/policies/tool-resolution.md` ``, and pins `**Exit 1**: the tool refused and nothing was mutated`. New help-drift test on a throwaway repository: every top-level key of each sub-command's success and refusal payload (inventory and its entries, create, index and `indexing`, remove dirty and forced, delete-branch unmerged, merged, merge-check-skipped, and forced, destroy mismatch and success) appears in that sub-command's `--help` or the top-level notes, and every `new Refusal('<reason>'` appears in a sub-command help.
- `test/helpers/flow-diagrams.js`: the `instructions.md` role and the "chat language read" edge label of `tool-resolution.md` leave.

**Docs**

- WT.6: `docs/internal/flow-diagrams/commands/sai-worktree.md` — the `Card` row names only `body.md`; the `Tool` row says `destroy` belongs to `/sai-explore`'s POC lane; § 1 replaces the `IN` frame with `worktree/body.md › § Goal · § The worktree tool` (one box for the header loads, one for the chat-language read with `project-settings.js get`) and `› Steps 1–4` (each box names its `§ Step`); the prose names `remember.md` § Closed-choice prompts and the sub-command `--help`. `node test/helpers/flow-diagrams.js --write` regenerated the sizes and the Load tree (no `instructions.md` node; `tool-resolution.md` and `tool-call-notes.md` always loaded).
- E.2: `docs/commands/sai-worktree.md`, `README.md` (the `/sai-worktree` row), and `docs/on-demand-commands.md` (the `/sai-worktree` row) hold unchanged. E.3: the wrapper `description` stays.
- ADR 0358 (Refs 0142, Refs 0356) and ADR 0359 (Refs 0357); index entries under a new `/sai-worktree` heading and, for 0358, under § Harness wrappers & the shared instruction layer.

## Load before and after

Characters (`wc -c`). Claude Code; opencode adds 69 (wrapper +12, `fetch` skill +57).

| Moment | Before | After | Tool calls / turns |
|---|---|---|---|
| Start, every run (wrapper + `fetch` skill + card + public-chat + chat-language + [`instructions.md`] + safe-operations + [tool-resolution + tool-call-notes] + remember + token-efficient-languages) | 478 + 10,354 + 931 + 4,448 + 3,052 + 5,940 + 1,866 + 2,771 + 874 = 30,714 (opencode 30,783) | 478 + 10,354 + 4,549 + 4,448 + 3,052 + 1,866 + 7,787 + 2,687 + 2,771 + 874 = 38,866 (opencode 38,935) | `Skill` fetch, one `fetch.js` batch, Reads in one turn, 2 `Skill`; `tool-resolution.md` and `tool-call-notes.md` join the first batch and `instructions.md` leaves it |
| Chat-language read | + tool-resolution 7,787 + tool-call-notes 2,687 = +10,474 → 41,188 (opencode 41,257) | 0 → 38,866 (opencode 38,935) | before: `fetch.js` + Reads, path-mode `fetch.js`, `project-settings.js get` (3 turns); after: path-mode `fetch.js`, `project-settings.js get` (2 turns) |
| One Create iteration (inventory, selector, name question, `create`, announcement, `index`, notice) | 0 | 0 | unchanged: ≈4 turns, then the next inventory |
| One clean Delete iteration (inventory, selector, target, `remove`, branch question, `delete-branch`) | 0 | 0 | unchanged: ≈5 turns, then the next inventory |
| Dirty worktree / unmerged branch / skipped merge check | 0 | 0 | unchanged: +1 question and a `--force` rerun on `yes` |
| Stop on an unexpected condition | + `obstacle-escalation.md` 6,426 | + 6,426 | 1 `fetch.js` + 1 Read |
| Improvised hand-back | + `verified-precondition-handback.md` 1,831 | + 1,831 | 1 Read |
| Tool help, read only when needed | top 960; `inventory` 245; `create` 320; `index` 197; `remove` 263; `delete-branch` 291; `destroy` 583 | 1,237; 719; 661; 337; 499; 569; 905 | +1 when read |
| Through the chat-language read (every run) | 41,188 | 38,866 (−2,322) | one `fetch.js` call and one Read turn fewer |
| Load tree (flow page `Size`) | 17.6k / 36.3k (tool-resolution counted as conditional) | 25.8k / 34.0k (tool-resolution always loaded) | — |

## Shared callers

- `/sai-explore` POC lane (`sai/commands/explore/steps/poc-lane.md`, `create` and `destroy`): unchanged; `worktree.js` keeps every non-help stdout, exit code, and export, and only `USAGE` and the header comment changed.
- Unchanged: every shared policy (`public-chat.md`, `chat-language.md`, `remember.md`, `tool-resolution.md`, `tool-call-notes.md`, `question-context.md`, `obstacle-escalation.md`, `verified-precondition-handback.md`), the `safe-operations` skill, both `fetch` skills, both `sai-worktree` wrappers (description, model and effort lines, fetch line, envelope), the `worktree-command` profile, models, efforts, and presets.

## Guardrails

- No OpenSpec prerequisite; no arguments; the selector `Create`, `Delete`, `Exit` in that order on every render; every outcome returns to Step 1; the mutation scope with its two exceptions (`git worktree prune`, the best-effort CodeGraph index); tool output verbatim; a refusal is final and `--force` runs only where a step names it after the user's confirmation; `safe-operations` loaded; both delete questions asked separately; chat language.

## Observations left open

- O.1 `question-context.md` named, not fetched; O.2 the `worktree-execution` spec contradicts the `worktree-command` profile; O.3 the profile grants; O.4 `--json` versus the text form; O.5 unpinned question texts; O.6 `tool-call-notes.md` riding along with `tool-resolution.md`; O.7 chat-language and public-chat; O.8 model and effort.
