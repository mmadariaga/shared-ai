# Blocked by

Single source for the start gate of the `Depends on:` and `Blocked by:` lines (`sai/policies/change-document-format.md` § Change). A start that holds a change document reads the state of each value of both lines before it creates a branch, writes a repository file, or dispatches an agent. A prerequisite that is not delivered needs an answer: the user decides on an attended start, and an unattended start stops.

Callers load this policy: `/sai-plan` (Start 6) and `/sai-direct-build` (Start 5). `/sai-build`, `/sai-backfill`, and a `/sai-plan` resumed by change name read no blocker.

## When it runs

After the document is accepted as dispatchable (Direct Build Start 4, Plan's spec-segment document check), and before the start round of `start-round.md`. A run that fails validation asks nothing. A run with no value on either line behaves as before and reads nothing. A value listed on both lines is read and reported once.

## Read the blockers

Resolve `sai/tools/change-document.js` per `tool-resolution.md` and run `node <document-path> blockers --document-file <document_file> --cwd <project-root>`. It prints `{ok, blockers}`, one entry per distinct prerequisite of both lines (a change name and the URL of its issue are one): `reference` (the name or URL as written), `state`, and `reason`. A change name is delivered when `openspec/changes/archive/` holds its folder as `<date>-<name>`; otherwise its issue is read through the document's Backlog origin. The states mean:

- `closed`: delivered. It raises no question, whether or not its code is in the current branch.
- `closed-undelivered`: closed without delivery (for example as not planned or as a duplicate). Not delivered.
- `open`: not delivered.
- `unknown`: no issue corresponds to the change name, or the issue could not be read. Not delivered; its `reason` says why.

A call that exits non-zero or prints `ok: false` stops the start: report its message and create nothing.

## Question

If all blockers are delivered, return to the caller. Otherwise, on `--unattended` go to § Unattended. On an attended start, ask one question before the start round in the chat language. Fetch `@sai/policies/question-rounds.md` and use Claude Code `AskUserQuestion` or opencode `question`. Name the change and list each undelivered blocker with its reason:

- an open issue: `{reference}: open`;
- a closed-undelivered issue: `{reference}: closed without delivery ({reason})`;
- an unknown prerequisite: `{reference}: unreadable ({reason})`.

Text: `{change} waits for {n} prerequisite(s) outside this change that are not delivered. Continue starting it anyway?` Options: `Continue` (`yes`) and `Stop` (`no`).

- `yes` continues the start. The answer is not stored: the next start from the same document asks again.
- `no`, a dismissed question, or a question that cannot be presented stops the start before anything is created.

## Unattended

With `--unattended`, ask nothing: stop the start as `no` does, and report the undelivered prerequisites with their states in the final message.

## Stop

A stop creates no branch, repository file, or agent, and publishes nothing. Release owned temporary directories per the caller's Close. End with the caller's stopped report naming the change, each undelivered prerequisite with its state, and that nothing was created in the repository.
