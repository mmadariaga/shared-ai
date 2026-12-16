# POC lane

While the lane is the current stage, the pre-crystallization closure (`common.md`) is satisfied by the lane's own pending stop — the candidate-list question or the verdict menu — and no stage-aware reminder is appended.

**Agreed lists survive.** The lane is a detour: it always closes into `Review edge cases`, and a stage whose section is already agreed keeps it — no new list, no second review or question; the user leaves it with `next-step`.

**Candidate (`Cn`).** A candidate is one thing the POC can confirm or rule out: for the **viability** motive a strategy to prove, for the **diagnosis** motive a root-cause theory. A single lane run may mix both kinds when both motives fired on the same idea (E1) — one POC, never one per motive.

**Stop 2 — candidate list agreement (before the POC runs).** Propose the candidates as a numbered list `C1` through `Cn`, each one plain sentence naming what would be observed if that candidate were the right one. Then ask one plain conversational question whether the list captures the competing candidates or needs adjustment, following `@sai/policies/question-context.md` in the ambient conversation language: state that the POC will be built to discriminate exactly these candidates, that agreement comes first so a full POC cycle is not spent on the wrong hypotheses, and the two paths — confirm the list as written, or describe additions, removals, or changes. Preserve the literal `Cn` identifiers, use no native yes/no picker, and require no fixed agreement phrase.

Evaluate the answer as **List stages** (`common.md`) does, except that a confirmation runs the POC in the same turn instead of emitting `next-step`.

**Reversible isolation** (the POC exception of `instructions.md` rule 1). Before the POC runs, create a sibling worktree on an exclusive branch: resolve `worktree.js` per `@sai/policies/tool-resolution.md` and run `node <tool-path> create <repo>.poc-<idea-slug> --json --cwd <invoking-directory>` (`<repo>` the main repository directory name, `<idea-slug>` a short kebab-case slug of the idea). Record the returned `path` and `branch` in the conversation only; they are the only targets of a later destruction. Tell the user the worktree starts from their committed `HEAD`, without uncommitted changes. The POC runs only under the recorded path. A `create` refusal stops the lane before the POC runs: report the reason and ask no destroy question; an existing branch is never reused.

The lane never modifies the user's checkout, branch, or uncommitted changes, and touches no other path or branch: the POC code goes only through the confirmed destruction below, never by deleting the user's tree or `git reset --hard`. Only the verdict survives the lane.

**POC execution (pinned `--no-specs` profile).** Run one POC, scoped to the smallest experiment that discriminates the agreed candidates; it is not an implementation of the change. Fetch `@sai/orchestration/workers/bindings/direct-build-worker.md` and use it: send the `sai-direct-build-worker` an envelope whose first line is `--direct-build --no-specs` and whose second line is `--work-root <recorded path>`, with no file, hash, or report-directory line, and take its returned `changed_files` union for the verdict. Dirty code is acceptable; minimal tests or human observation are the verdict authority. It spends no recovery attempt, because a POC failure is the experiment's observation. The implementer creates or modifies nothing under `openspec/`, writes no planning artifact, and runs no mutating git command. The profile is pinned: the POC is never routed through **Direct build** or **Plan**, emits nothing to `explore-slice@1`, and the route choice never offers it. Dispose of the implementer once its result is read, as `@sai/policies/subagent-coordinator.md` § Dispose says, or on any lane exit that ends the POC earlier, before the destroy question can remove its worktree.

**Destroy question (every lane exit).** A lane exit is `Continue with <Cn>`, a `none` verdict, an execution failure, a cancellation, or a discard of the idea inside the lane. At every exit, once the isolation exists, ask through the harness-native picker per the "Closed-choice prompts" rule in `sai/policies/remember.md` (`AskUserQuestion` on Claude Code, `question` on opencode), naming the recorded path and branch, with `Destroy the POC` and `Keep the POC` in that order. On `Continue with <Cn>` it is answered before `next-step` is emitted; a POC interrupted mid-turn asks it on the lane's next turn.

- `Destroy the POC`: run `node <tool-path> destroy <path> --branch <branch> --json` of `worktree.js` with the recorded values and report its result; on a partial cleanup, show what remains and its `command`, with no retry.
- `Keep the POC`: keep both and report the path and the branch.

**Verdict.** The verdict names the winning **agreed** candidate or names none — exactly `<Cn> wins` or `none`. It is never a judgment of the POC's code quality, and it never names a candidate outside the agreed list: a cause or strategy the POC reveals that was not on the list makes the verdict `none`, not a new winner.

**Stop 3 — verdict menu.** Report the verdict with the concrete observation that produced it, then take exactly one of two branches.

- **`<Cn> wins`.** Present the harness-native picker per the "Closed-choice prompts" rule in `sai/policies/remember.md` — `AskUserQuestion` on Claude Code, the `question` tool on opencode — with exactly two options in this order:
  - `Continue with <Cn>` — ask the destroy question and take its answer, then advance to `Review edge cases`. What enters stage 2 is the **proven change** when the winning candidate was a strategy (viability motive), or the **proposed fix** for the confirmed root cause when it was a theory (diagnosis motive). Emit `next-step` and follow the returned `next.follow`.
  - `Stay here` — do not advance; keep discussing the verdict in the lane.
- **`none` (E5).** Present no advancement option. Stop the lane, ask the destroy question, report what was learned — including any cause or strategy the POC revealed that was not among the agreed candidates — and wait for instructions.

**Return is not a material change.** Advancing out of the lane into `Review edge cases` carries the proven change or the proposed fix, not a new idea: it never triggers **Material change** (`common.md`). A material change the user authors still does, inside the lane or outside it.
