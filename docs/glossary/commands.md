# Commands

Next-step output that a SAI command prints for the user: the hint after a successful run and the hand-off that `/sai-explore` gives for a new chat.

## Language

**Next-command hint**: "The line or block that tells the user which command to run next."
*Avoid*: next step line, follow-up hint, suggestion, command suggestion

**Unattended variant**: "The inert `(--unattended)` marker that ends a **Next-command hint**. Removing both parentheses leaves `--unattended`, which makes the run unattended."
*Avoid*: unattended form, auto command, unattended alias, unattended block

**Hand-off**: "The block `/sai-explore` gives for a new chat, either with the issue URL or as a placeholder that the user replaces with the full change document."
*Avoid*: handover, hand-over block, launch block, next-chat block

## Relationships

- **Next-command hint** ends in one **Unattended variant** (zero or one per command shown)
- **Hand-off** is a kind of **Next-command hint** printed by `/sai-explore`
- **Hand-off** has one **Unattended variant** in both forms: it ends the command for an issue URL, and it sits on the first line of a placeholder

## Example dialogue

> **Dev:** After `/sai-plan` finishes, what does the user see?
> **Domain expert:** A **Next-command hint**, one command `/sai-build {name} (--unattended)`, with one sentence on what the unattended run publishes once both parentheses are removed.
> **Dev:** And a placeholder **Hand-off** from `/sai-explore`?
> **Domain expert:** One block with the command and the placeholder, the marker on the first line, and one sentence that removing both parentheses makes it unattended; the block is not repeated.

## Flagged ambiguities

- **Hand-off** (commands and workers) — candidates: the `/sai-explore` block for a new chat (this context), and the notes file that a rotated worker writes for its successor (`workers` context). **Resolution:** each context keeps its own definition; the `workers` term is unchanged, and this context uses the block sense only.
