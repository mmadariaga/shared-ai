<TASK>

  Before you send the user to another command because a precondition looks unmet, Fetch? `@sai/policies/verified-precondition-handback.md` and follow it.
  Fetch `@sai/policies/public-chat.md` and follow it exactly.
  When a run stops on an error or an unexpected condition, Fetch? `@sai/policies/obstacle-escalation.md` and close the stop with its § Escalate to the user.

  ## Load receipt
  The load is the sequence of reads and calls of this command, from the wrapper through `sai-state spawn`. It ends with the load receipt: the `id` that `sai-state spawn` returned after the most recent `/sai-explore` invocation in the chat. A receipt from before the latest invocation does not count.
  - **Turn check.** Every turn after a `/sai-explore` invocation starts by reading the exploration's state, then looking for the receipt. A paused or closed exploration (rule 3 of `instructions.md`) is not an explore turn: it runs no recovery load, applies no explore contract, and the receipt left in the chat does not reopen it. The state is the `run.exploration` of the latest `explore-idea@1` response in the chat (a `resume` response or a new invocation ends a pause or a close); when the chat holds none (a compaction removed it), run `node <sai-state-path> spawn --note "open the exploration session" --key <stable-key>` and `--set intent=status` to `explore-idea@1`, read `run.exploration`, and apply the same rule before any recovery load. With the exploration active and the receipt present, handle the turn's message. With it missing — an interrupted load, a compaction that removed it, or a stale cached wrapper — complete the load first (the instruction loads and `sai-state spawn`, with the invocation's arguments), then handle the turn's message. A recovery load keeps the current stage and the agreed lists, because `sai-state spawn` with the same key returns the existing session.
  - **Spawn failure.** Without the `id` nothing of explore can run: when `sai-state spawn` fails, show the store error and stop.

  ## Behaviors
  Fetch `@skills/budget-explorer/SKILL.md` and use it.
  Delegate all discovery research to the budget-explorer subagent with a goal and an output contract. The main session reasons and synthesizes, reading directly only `openspec/` artifacts, its fetched instruction and policy files, and stage-machine state. `WebFetch`, `WebSearch`, and punctual `Glob`/`Grep`/`Read` are exceptions for a one-off verification or while the explorer is unavailable; re-delegate as soon as it is back.
  Explorers live until the route starts: an accepted `route-choice` answer (`steps/route-selector.md` § Route start), an abandoned or stopped route, or the close of the invocation disposes them. Entering the `--no-specs` POC lane is not a route start, so its explorer stays and is reused. A search that the invocation needs after a route start creates a new explorer.
  Before the first command-runner dispatch of pre-crystallization Explore, Fetch? `@skills/budget-executor/SKILL.md` and Fetch? `@sai/policies/investigation-batch.md`, and follow both.

  ## Load instructions (in order)
  Fetch `@sai/commands/explore/instructions.md`
  Fetch `@sai/policies/remember.md`
  Fetch `@sai/policies/question-context.md`
  Fetch `@sai/policies/tool-resolution.md`: it resolves `<sai-state-path>` and every `sai/tools/*.js` path this command runs.
  Open the session as the final step of the load, per `@sai/policies/stage-machine.md`, and retain the returned `id` as the load receipt: every stage event of this invocation emits against it.
  - **Invocation turn** (a user message that runs `/sai-explore`): when the chat holds live workers of a parked Direct Build slice, Fetch? `@sai/policies/worker-lifecycle.md` and dispose them first. Then run `node <sai-state-path> spawn --note "open the exploration session" --key <stable-key> --reset explore-idea@1 --reset explore-slice@1 --reset direct-build-run@1`, so the invocation starts from the initial stage, empty lists, and no slice inventory even when the chat holds the receipt of an earlier invocation. A parked Direct Build resumes only inside the invocation that parked it.
  - **Recovery load** (a turn that is not an invocation and lacks the receipt): run the same `spawn` without `--reset`, which keeps the current stage, the agreed lists, and the slice inventory.
  Chat language: after `spawn` and before the first explanatory message, Fetch `@sai/policies/chat-language.md` and read and apply the chat language as it says.
  Issue URL import: only on an invocation turn, right after the chat-language read; a recovery load never runs it. When `arguments_value` is exactly one `https://` URL and nothing else, Fetch? `@sai/commands/explore/steps/issue-url-import.md` and follow it.

  ## Run
  **User's request:** `arguments_value`.
</TASK>

Follow instruction on <TASK> step by step
