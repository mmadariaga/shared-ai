<TASK>

  Fetch `@sai/policies/verified-precondition-handback.md`
  Fetch `@sai/policies/public-chat.md` and follow it exactly.
  First step: Fetch `@sai/policies/tool-access.md` and check the wrapper's required capability profile. The prerequisite check below runs right after it, before every remaining step.
  When a run stops on an error or an unexpected condition, Fetch? `@sai/policies/obstacle-escalation.md` and close the stop with its § Escalate to the user.

  ## Load receipt
  The load is the sequence of reads and calls of this command, from the wrapper through `sai-state spawn`. It ends with the load receipt: the `verdict: pass` of the `prereqs.js` check plus the id returned by `sai-state spawn`, both produced after the most recent `/sai-explore` invocation in the chat. The receipt is made of those two tool outputs; only they count, and a receipt from before the latest invocation does not.
  - **Turn check.** Every turn after a `/sai-explore` invocation starts by reading the exploration's state, then looking for the receipt. A paused or closed exploration (rule 4 of `instructions.md`) is not an explore turn: it runs no recovery load, applies no explore contract, and the receipt left in the chat does not reopen it. The state is the `run.exploration` of the latest `explore-idea@1` response in the chat (a `resume` response or a new invocation ends a pause or a close); when the chat holds none (a compaction removed it), run `node <sai-state-path> spawn --note "open the exploration session" --key <stable-key>` and `--set intent=status` to `explore-idea@1`, read `run.exploration`, and apply the same rule before any recovery load. With the exploration active and the receipt present, handle the turn's message. With it missing — an interrupted load, a compaction that removed it, or a stale cached wrapper — complete the load first (the prerequisite check, the instruction loads, and `sai-state spawn`, with the invocation's arguments), then handle the turn's message. A recovery load keeps the current stage and the agreed lists, because `sai-state spawn` with the same key returns the existing session.
  - **Deferred messages.** Acknowledge a message that arrives while the load is in progress in one line, and evaluate it once the receipt exists, in arrival order. This holds for every load, a recovery load included. A deferred message that invokes a skill or command (for example `/from-backlog <url>`) runs once the receipt exists, under the explore contract: read-only, with staged progression; when it finishes, the leave rule of `instructions.md` (rule 4) decides whether exploration continues at its current stage or the leave selector appears.
  - **Cancellation.** A cancellation during the load takes effect at once: stop the load and discard the remaining deferred messages.
  - **Prerequisite halt.** On `verdict: halt`, print the policy's literal for the reported `failed_check` and close the command; handle the deferred messages as ordinary chat outside explore.
  - **Spawn failure.** When `sai-state spawn` fails, stop the load with the store error visible; the next explore turn retries the load through the turn check.
  - **Harnesses.** Claude Code (a message delivered mid-turn) and opencode (a queued user message) follow these same rules.

  ## Prerequisite checks
  Fetch `@sai/policies/prereqs-paths.md` and retain the OpenSpec path table in this conversation — local artifact reads use the direct paths from it.
  Fetch `@sai/policies/prereqs-check.md` and run its `sai/tools/prereqs.js` check inline in the main session, right after the capability-profile check and before every remaining step, on every invocation — including sessions that never touch `openspec/`; never delegate or defer it. Continue only on exit 0 (`verdict: pass`); on a halt print the policy's literal for the reported `failed_check`, and treat an incomplete check exactly as the policy says — never as `verdict: pass`.

  ## Behaviors
  Fetch `@skills/safe-operations/SKILL.md` and use it
  Fetch `@skills/budget/SKILL.md` and use it
  Delegate all discovery research to the budget-explorer subagent with a goal and an output contract. The main session reasons and synthesizes, reading directly only `openspec/` artifacts, its fetched instruction and policy files, and stage-machine state. `WebFetch`, `WebSearch`, and punctual `Glob`/`Grep`/`Read` are exceptions for a one-off verification or while the explorer is unavailable; re-delegate as soon as it is back. The explorer detects CodeGraph availability itself: its `ladder_discards` field is the only availability signal, so the main session runs no probe and prints no availability literal.
  Before the first executor dispatch of pre-crystallization Explore, Fetch? `@sai/policies/investigation-batch.md` and follow it exactly.
  Before the first pre-crystallization budget-explorer dispatch, Fetch? `@sai/commands/explore/steps/explorer-dispatch.md` and follow it exactly; before a later explorer dispatch, fetch it again when it is no longer in context.

  ## Fast-track token
  Remove the `--fast-track` token from `arguments_value` and trim surrounding whitespace, silently: no banner, no signal, and no behavioral effect (`@sai/policies/fast-track-flag.md`). What remains is the cleaned request.

  ## Retired overview option
  After the fast-track strip, inspect the cleaned request for the option `--overview-lang`, which no longer exists: `change-overview.md` retired with it, because the draft pull request is the review surface of a plan. When the option appears anywhere in the request, stop with the clear validation error `Unknown option --overview-lang; the change overview no longer exists.` Do not resolve a change or perform any dispatch.

  ## Load instructions (in order)
  Fetch `@sai/commands/explore/instructions.md`
  Fetch `@sai/policies/remember.md`
  Fetch `@sai/policies/question-context.md`
  **Load mechanics.** Read each path a tree resolved from the node path it printed, and never request that subpath from the fetch tool again within this load, even when a later tree lists it. The parallel read covers only the unconditional nodes: a conditional node is read when the condition its parent states holds. The tool paths the load's unconditional steps need are resolved in one path-mode call, each subpath named twice, and no tool file's content is read; a tool that only a conditional branch needs is resolved when that branch runs. A partial read is repeated until it is complete and is never replaced by another fetch call, and a `[skill]` node is loaded with the skill tool, never read or requested as a file.
  Run `node <sai-state-path> spawn --note "open the exploration session" --key <stable-key>` per `@sai/policies/stage-machine.md` as the final step of the load, and retain the returned `id` as the load receipt's session id: every stage event of this invocation emits against it.
  On an invocation turn (a user message that runs `/sai-explore`), when the chat holds a hand-off wait of an earlier invocation (a background task id and chain from `steps/handoff-warming.md`), stop it through `@sai/policies/cache-warming.md` § Stop your own wait and discard that invocation's hand-off answers. Before the resets, when the chat holds live workers of a parked Direct Build slice, Fetch? `@sai/policies/worker-lifecycle.md` and dispose them, so the slice state is reset only after they ended. Then run `node <sai-state-path> reset --note "reset the idea machine" <id> explore-idea@1`, `node <sai-state-path> reset --note "reset the slice machine" <id> explore-slice@1`, and `node <sai-state-path> reset --note "reset the Direct Build run" <id> direct-build-run@1` right after `sai-state spawn`, so the invocation starts from the initial stage, empty lists, and no slice inventory even when the chat holds the receipt of an earlier invocation; a parked Direct Build resumes only inside the invocation that parked it, and a new invocation discards its cursors and their Direct Build run state with the rest of the state. A recovery load (a turn that is not an invocation, lacks the receipt, and completes the load before answering) runs `spawn` only and keeps the current stage, the agreed lists, and the slice inventory.
  Chat language: after `sai-state spawn` and its resets, Fetch `@sai/policies/tool-resolution.md` and run `node <tool-path> get explore.chatPublicLanguage --json --cwd <project-root>`, resolving `<tool-path>` for `project-settings.js`. When it returns a `value`, adopt it as the chat language of `@sai/policies/public-chat.md` § Chat language before discussing any idea or change: all explanatory chat text of this invocation uses it from the first message after the load, writing in another language does not change it, and only the user's explicit request for another language replaces it for the rest of the invocation. Reasoning stays English; fixed literals (STOP notices, halt messages, picker labels) and every artifact, the change document included, are unaffected. A non-zero exit, unparseable output, or `value: null` is an absent setting: print the tool's `warnings`, or one line naming the failure, and continue without a language instruction.
  Issue URL import: only on an invocation turn, right after the chat-language read; a recovery load never runs it. When the cleaned request is exactly one `https://` URL and nothing else, Fetch? `@sai/commands/explore/steps/issue-url-import.md` and follow it.

  ## Run
  **User's request:** the cleaned request after the fast-track strip.
</TASK>

Follow instruction on <TASK> step by step
