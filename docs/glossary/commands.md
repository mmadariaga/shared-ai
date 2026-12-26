# Commands

Next-step output that a SAI command prints for the user: the hint after a successful run and the hand-off that `/sai-explore` gives for a new chat.

## Language

**Next-command hint**: "The line or block that tells the user which command to run next."
*Avoid*: next step line, follow-up hint, suggestion, command suggestion

**Unattended variant**: "The same command with `--unattended`."
*Avoid*: unattended form, auto command, unattended alias

**Hand-off**: "The block `/sai-explore` gives for a new chat, either with the issue URL or as a placeholder that the user replaces with the full change document."
*Avoid*: handover, hand-over block, launch block, next-chat block

## Relationships

- **Next-command hint** has many **Unattended variant** (zero or one per command shown)
- **Hand-off** is a kind of **Next-command hint** printed by `/sai-explore`
- **Hand-off** has one **Unattended variant** when its form is an issue URL, and none when its form is a placeholder

## Example dialogue

> **Dev:** After `/sai-plan` finishes, what does the user see?
> **Domain expert:** A **Next-command hint** with `/sai-build {name}` and, beside it, `/sai-build {name} --unattended` with one sentence on what the unattended variant publishes.
> **Dev:** And a placeholder **Hand-off** from `/sai-explore`?
> **Domain expert:** One block with the command and the placeholder, and one sentence that `--unattended` goes right after the command on the first line; the block is not repeated.

## Flagged ambiguities

- **Hand-off** (commands and workers) — candidates: the `/sai-explore` block for a new chat (this context), and the notes file that a rotated worker writes for its successor (`workers` context). **Resolution:** each context keeps its own definition; the `workers` term is unchanged, and this context uses the block sense only.
