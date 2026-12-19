# `/sai-status`

Before you send the user to another command because a precondition looks unmet, Fetch? `@sai/policies/verified-precondition-handback.md` and follow it.
Fetch `@sai/policies/public-chat.md` and follow it exactly.

**Chat language.** Before the first explanatory message, Fetch `@sai/policies/chat-language.md` and apply it.

When a run stops on an error or an unexpected condition, Fetch? `@sai/policies/obstacle-escalation.md` and close the stop with its § Escalate to the user.

Fetch `@sai/policies/tool-resolution.md`
Fetch `@sai/policies/remember.md`

## Goal

Show the progress of one OpenSpec change, or a table of every active change, exactly as `status.js` renders it. The run is done when the panel or the table is printed, or when a stop below has printed its text.

**Read-only.** Create, change, and delete nothing: files, branches, and workflow state stay as they are. Your shell commands are `change-picker.js`, `status.js`, the fetch tool, and the chat-language read.

## Step 1 — Resolve the change

The change name comes only from the wrapper's `arguments_value`. Run `sai/tools/change-picker.js` (its `resolve --help` gives the result fields), passing `arguments_value` as the one positional argument and leaving it out when it is empty:

`node <tool-path> resolve "<arguments_value>" --bulk-option --json --cwd <project-root>`

Ask only with the options the tool reports, in its order and with its labels.

- **`outcome: supplied`**: `resolved_name` is the change name. Go to Step 2.
- **Exit 1, `reason: no-active-changes`**: print exactly "No active changes found. Run `/sai-explore` to create one." and stop.
- **`outcome: confirm`**: ask "Use change '{name}'?" with `yes` / `no`, where `{name}` is the `candidate` (plain-text fallback: "Use change '{name}'? (yes/no)"). `yes`, clicked or typed in any case, makes the candidate the change name. Any other reply stops the run with no name and no retry.
- **`outcome: select`**: ask `See all, or which change?` (plain-text fallback: the reported options numbered from 1, then "See all, or which change? Enter a number (1-{N+1})." where `{N+1}` is `option_count`). The option whose `value` is `see-all` prints the line `> BULK-MODE ACTIVE` in chat and goes to Step 2 in bulk mode. A change option makes that change the change name. Any other reply is rejected and the same options are asked again, with no retry limit.
- **Exit 2**: report the tool's stderr as it is, print none of the texts above, and stop.

Present both questions per `remember.md` § Closed-choice prompts. Per `@sai/policies/question-context.md` § Concise format, state the decision context in chat right before the picker and keep the picker to the short question above.

## Step 2 — Print the status

Run `sai/tools/status.js` and print the payload text as it is:

- **Panel mode**, with a change name: `node <tool-path> panel "<change-name>" --json --cwd <project-root>`, then print `panel`.
- **Bulk mode**, after `See all`: `node <tool-path> bulk --json --cwd <project-root>`, then print `table`.

Exit 2 (a change that is neither active nor archived, a usage error, or a CLI failure): report the tool's stderr and stop.
