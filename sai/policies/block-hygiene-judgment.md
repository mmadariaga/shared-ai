# Block Hygiene Judgment

Fetch? `@sai/policies/tool-results.md` and follow it before reading a tool result.

The bounded judgment of the dispatchable change document contract. The deterministic tool `sai/tools/change-document.js` (`check` and `check-set`) reports the lines a lexical pre-filter flagged over the whole document, as `{line, clause}`; it cannot tell requested work from subject matter, because a change about `/sai-commit` legitimately mentions git. This judgment decides, for each flagged line and nothing else, whether the line asks the implementer to do something forbidden or only describes the change's subject.

Fetch? `@sai/policies/stage-machine-documents.md` when the verdicts travel with a document emit.

## Clauses

The hygiene clauses are the four things a change document must not request as implementation work. The ids below are the tool's `HYGIENE_CLAUSES` ids and are the only ids a verdict may carry:

- `planning-artifact` — creating the planning artifacts `design.md`, `tasks.md`, or `implementation.md`.
- `mutating-git` — running a mutating git command (add, commit, push, branch, tag, stash, reset, rebase, merge, and the like).
- `subagent-dispatch` — dispatching subagents.
- `published-spec-edit` — editing published specs under `openspec/specs/**` directly as implementation work; a published spec changes only through the change's delta, backfill, and the archive sync.

Every other repository artifact, anywhere under `openspec/` included, is ordinary implementation scope.

## Judging a flagged line

For each flagged line, read that line in the context of its section and decide with one verdict:

- `context` — the line describes the change's subject, motivation, a constraint, an exclusion, or an existing behavior. A mention is not a request: a line that says the change documents commit messages, forbids a push, or cites a spec as evidence is `context`.
- `violation` — the line asks the implementer, as work of this change, to perform the action the clause names. When the line is ambiguous between the two readings, the verdict is `violation`.

Judge only the flagged lines; never re-judge, add, or skip a line, and never judge a line the tool did not flag. A verdict records its evidence: one short sentence quoting or naming what in the line decided it. Evidence is mandatory for both verdicts.

## Verdict shape

One JSON object per flagged `(line, clause)` pair, collected in one array in a verdicts file beside the document file; `change-document.js check --help` shows the shape. Each `line` is counted in the document file, because the hash covers the whole file and leaves no room for an appended marker. Pass the verdicts file to the check that flagged the lines, and to the document emit or amendment (`stage-machine-documents.md` § Verbs). The tool matches verdicts to flagged lines by `line` and `clause`; a missing verdict, a verdict for a line the tool did not flag, and a malformed verdict each leave the document undispatchable. Line numbers refer to the exact text sent: after any edit of the document, run the tool again and judge again.

## Violation handling

A `violation` verdict means the document cannot be dispatched. Show the clause, the line number, and the evidence. The author of the document corrects the line (or, in the spec segment of `/sai-plan`, the user re-copies a corrected document) and the set is validated again from the start.
