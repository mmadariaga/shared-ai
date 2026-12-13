# ADR 0282: One read-only parser for the arguments of `/sai-plan`, `/sai-build`, and `/sai-direct-build`

<!-- adr-index: refs 0269 -->

## Status

Accepted. Refs 0269, whose one-call issue import `/sai-plan` now shares.

## Context

`/sai-plan`, `/sai-build`, and `/sai-direct-build` each restated the grammar of `--publish` and `--expert` in prose, and `sai/policies/expert.md` restated it again. The prose disagreed with the plan and build specs on a bare `--publish` before an invalid value, and `/sai-plan` read `--expert` through a policy it loaded only after possible writes. `/sai-plan` also checked a referenced document's name with nothing stronger than `changeNameOf`, which returned the last of two `Change name:` lines and accepted `../demo` before a path was built from it. Its issue import took four agent calls and refusal messages copied from the tool.

## Decision

1. **`sai/tools/invocation.js`** (`plan`, `build`, `direct-build`) classifies the apparent external arguments that the caller passes after `--`, validates `--publish`, `--expert`, `--parent-branch`, and the document pair before any write, and prints one JSON result. A bare `--publish` is `yes` at the end, before another option, or before a still-missing input; a bare `--expert` is `auto` only at the end or before another option. Absent flags are `null`, never negative answers. Build keeps `draft`; plan maps it to `yes`.
2. **For `/sai-plan`** it returns one form, `url`, `pasted`, `reference`, or `name`, with dedicated fields. A reference is verified with `verifyDocumentFile` and its name validated with the `check` rules (`readChangeName`); the name a caller reads from a pasted document is validated the same way. The agent checks the result against the request and reruns after correcting a misread word; the pasted document and the feedback never reach a command line.
3. **`issue-import.js plan --reference <url> --harness <h> --cwd <root>`** imports in one call, opens and owns its transfer directory (removed on every outcome but `composed`), keeps the registry, `--input-file`, and `--dir` form for existing callers, and returns ordered `display_lines` for every outcome. Both tools share one invalid-input line.

## Alternatives Considered

- **Keep the grammar in each card.** Rejected: three copies already disagreed, and a model applies a token rule less reliably than a tool.
- **Pass the whole raw invocation to the parser.** Rejected: it would put the user's feedback and pasted Markdown on a shell command line.
- **Advance the full structural check of a referenced document into the parser.** Rejected: the spec segment still runs it; the parser needs only a safe name.

## Consequences

- Each command makes one more tool call at Start, and one more per corrected misread.
- `/sai-deep-review` keeps its own next-token rule for `--expert`.

## Provenance

Change `plan-invocation-input-pruning`, decisions 4.1, 4.2, 4.3, 5.1, 5.2, 5.4.1–5.4.3b, 5.6, 7.2, 8–13 of the `/sai-plan` pruning walk.
