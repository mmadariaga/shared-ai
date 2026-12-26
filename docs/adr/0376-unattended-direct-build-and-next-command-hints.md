# ADR 0376: Direct Build runs unattended, and the successful closes offer the unattended variant

<!-- adr-index: amends 0266; amends 0373 -->

## Status

Accepted. Amends ADR 0266, whose hand-off names one command, so that the `/sai-explore` hand-off and its publish-and-stop close name `/sai-plan` and `/sai-direct-build`, each with its unattended variant. Amends ADR 0373, whose publish-by-default rule covers `/sai-plan`, `/sai-build`, and `/sai-archive`, so that it also covers `/sai-direct-build`. ADR 0266 otherwise stands, including the rule that the hand-off prints a command for a new chat and starts no worker, and ADR 0373 otherwise stands, including the `to-pr.js` unattended guard and the rule that a force push is never confirmed.

## Context

`/sai-plan`, `/sai-build`, and `/sai-archive` finish without a question when they receive `--unattended`. `/sai-direct-build` did not accept the flag, so a user who works unattended had to answer its start-up round by hand. Each successful close and each hand-off named only the attended command, so the user had to know which commands accept the flag and add it by hand.

ADR 0266 limits the `/sai-explore` hand-off to one command, because the hand-off was the one place a user could publish or implement without a choice. ADR 0373 makes publication the unattended default for three commands. Direct Build builds and publishes too, so the same default has to hold for it, or the flag would mean something different in one command.

## Decision

1. `/sai-direct-build` accepts `--unattended` with the rules of `/sai-plan`: once, never with `--expert ask`, and it asks no question. Each answer comes from its flag, then its project setting, then its default, in the order of `sai/policies/unattended-run.md`. The defaults are a request ready for review for publication, `auto` for the expert agent, and no assignment of the issue. The branch rule of an issue URL keeps a change branch whose name has the form `<type>/<name>` or `<type>/<id>_<name>` and creates one otherwise unless HEAD is detached. A pasted or referenced document keeps the current branch; a change name alone is not an input. A problem that needs a user decision stops the run, keeps its work, and publishes nothing.
2. The publication default of `/sai-direct-build` is a request ready for review, like `/sai-build`, so that the flag means the same in every command that accepts it.
3. A successful close of `/sai-plan` shows `/sai-build {name}` with and without `--unattended`. A successful close of `/sai-build` shows `/sai-archive {name}` with and without `--unattended`, both with the same `--push` value as today. The `/sai-explore` hand-off and its publish-and-stop close show `/sai-plan` and `/sai-direct-build`, each with its unattended variant. The unattended variant is added beside the attended command and never replaces it, and each unattended example states its publication effect in one sentence.
4. `change-document.js plan-handoff` returns an `unattended_block` beside the attended `block` for an eligible issue URL. A placeholder hand-off has no unattended block: the instruction says once that `--unattended` goes right after the command, on the first line.

## Alternatives Considered

- **Replacing each hint with the unattended variant.** Rejected: a user who copies the hint would publish without being asked, and the library is used by other people.
- **A draft request as the Direct Build default.** Rejected: it would differ from `/sai-build`, and the flag would mean something else in the two commands.
- **No publication without `--publish yes`.** Rejected: it breaks the common meaning of `--unattended`, which answers the publication question with its default.

## Consequences

The hints are longer, because each shows two commands and a sentence. An unattended `/sai-direct-build` can send code to review without a design or review stage. Its expert checkpoint runs by default and can be skipped with `--expert no` or `expert.build: no`. The hand-off runs `plan-handoff` once per target, so one hand-off prints up to four copyable blocks.

## Provenance

Change `unattended-next-command-hints`, decision "The unattended variant is added beside the current command". Change `unattended-next-command-hints`, decision "`/sai-direct-build --unattended` publishes a pull request ready for review by default".
