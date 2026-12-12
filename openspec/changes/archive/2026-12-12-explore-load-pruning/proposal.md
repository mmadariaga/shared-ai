> **⚠ POST-HOC RECORD** — This proposal was written after implementation, from the pruning decisions taken while walking the `/sai-explore` load diagram. It describes decisions already made, not ones being proposed.

## Why

The `/sai-explore` load carried checks, compatibility rules, and copies of other files that changed no decision: a capability-profile check the model cannot verify, an OpenSpec preflight that install, setup, and doctor already own, a path table that repeats `remember.md`, a silent `--fast-track` strip, a ready handshake that the harnesses no longer need, a copy of the fetch skill's batching rules, and four calls where one does. Most of these also lived in other commands. Pruning them first keeps the coming prompt rewrite small. The questions, pickers, and routes stay as they were; the user-visible differences are listed below.

## What Changes

- **Run-time preflights retired at every level.** `tool-access.md`, `tool-access.js`, `prereqs.js`, `prereqs-check.md`, and `prereqs-paths.md` are deleted and retired from installs; no wrapper or agent file names its capability profile; explore, implement, and review run no OpenSpec preflight (implement and review Start steps renumbered). Explorer results carry no missing-tool notice classification.
- **Retired flags.** Eleven cards no longer accept and ignore `--fast-track` or `--supervised`; the flag exists only in `/sai-archive` and `/sai-backfill`.
- **On-demand policies.** `verified-precondition-handback.md` loads only before an improvised hand-back, in all twelve cards that used it. `public-chat.md` § Chat language moves to `chat-language.md`, loaded by the outer commands only.
- **Explore load.** Only the `budget-explorer` binding is always loaded (the executor binding loads at the first command batch, safe-operations stays with Direct Build); explorers start without a ready handshake and `steps/explorer-dispatch.md` is deleted; Load mechanics, Deferred messages, Cancellation, and Harnesses are removed; the load receipt is the `sai-state spawn` id; an invocation opens the session and resets its three machines in one `spawn --reset` call; the chat-language paragraph points to the policy.
- **Tools.** `sai-state spawn` takes repeatable `--reset <machineId>`. `issue-import.js explore --reference <url> --harness <h>` opens its own transfer directory, defaults its registry, folds tool failures into `detect-failed`, and reports closed and missing-description notices; the URL import step shrinks to Import and Outcome.
- **Prompt standard.** `skills/internal/writing-prompts/SKILL.md` loads the `budget` skill as a prerequisite.

## User-visible differences

- No command halts at load with the OpenSpec prerequisite literals: a project without OpenSpec fails at the first step that needs it, escalated with options.
- Explore and Design no longer print the `> Research tool unavailable: …` notice; the installer and `doctor` report a missing CodeGraph.
- `/sai-explore` no longer acknowledges, in one line, a message that arrives while its load runs.
- A stray `--fast-track` or `--supervised` is no longer ignored outside `/sai-archive` and `/sai-backfill`: it is an unknown option, a change name that does not resolve, or, in `/sai-explore`, part of the request text (so `/sai-explore --fast-track <url>` imports nothing).
- The closed-issue line of the URL import reads `Issue <url> is closed.`

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `explore-load-receipt`, `explore-chat-language`, `issue-url-entry`, `backlog-issue-import`, `stage-machine-cli-interface`, `sai-fast-track-flag`, `verified-precondition-handback`, `ladder-discard-logging`, and the other specs listed in the commit that described the removed preflights, flags, and handshake.

## Impact

- `sai/commands/explore/body.md`, `steps/issue-url-import.md`, `steps/issue-intake.md`; the coordinators of plan, spec, design, build, implement, review, deep-review, audit, merge, direct-build, status, archive, backfill, commit, retire-docs, retrospective, and worktree; `sai/policies/{public-chat,chat-language,explore-agent,worker-report-budget,stage-machine,fast-track-flag,tool-results,tool-resolution,tool-execution-permissions,implementation-closing-report}.md`.
- `commands/{claude,opencode}/sai-*.md` and `agents/{claude,opencode}/*.md`: the capability-profile and tool-access lines are gone.
- `bin/sai-state.js`, `sai/tools/issue-import.js`, `sai/install-manifest.json` (retirements).
- ADRs 0267–0270; `docs/tool-capabilities.md`, `docs/commands/sai-merge.md`; regenerated flow diagrams; tests.

Out of scope: design.md, tasks.md, implementation.md — not generated for a post-hoc record.
