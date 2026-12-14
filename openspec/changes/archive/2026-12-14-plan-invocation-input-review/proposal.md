> **⚠ POST-HOC RECORD** — This proposal was written after implementation, from the corrections approved in a second-pass review of section 1 (Invocation and input) of the `/sai-plan` diagram against `1dbc0756`. It describes decisions already made, not ones being proposed. Sections 2 and 3 were not walked.

## Why

The review found four defects in what `plan-invocation-input-pruning` left behind. Status and retrospective pointed to a `tool-resolution.md` section that does not exist. Start 1 of the plan card detected a retired `Ready to Propose` block in prose, carried over from the old spec card, while `/sai-direct-build` answered the same flags with a generic line. Start 3 and `issue-import.md` § Result stated the same import contract twice, and § Import restated what the tool does. The JSON help of eleven tools dropped their declared notes, so `issue-import.js plan --help` documented no result field. The section 1 diagram also drew none of the files loaded before Start 2.

## What Changes

**Prose pruning (no behavior change)**

- R1.1: the chat-language line of `/sai-status` and `/sai-retrospective` reads like the other ten callers; their tool-path lines point to `tool-resolution.md` without the missing section.
- R1.3: Start 3 keeps only the pointer to `issue-import.md`; its § Result stays the single statement of the returned fields, the URL origin, the feedback and flag answers kept apart, and the end on any other status.
- R1.4: `issue-import.md` § Import keeps the call and the guardrail that no model composes or copies the issue text.

**Retired block refusal becomes deterministic (R1.2b, ADR 0289)**

- `invocation.js plan` and `direct-build` refuse any `--block-file` or `--block-hash` token, bare or attached, before any other classification, with `Cannot start /sai-<command>: ` and `change-document.js`'s `RETIRED_FORMAT_DETAIL`, exit 1, writing nothing.
- The plan card's prose detection is removed; Start 1 passes every `--` flag the user wrote in option position to the parser.
- A pasted block is not a change document: it reaches the run as a change name with feedback, or ends on the invalid-input line, and is never converted.

**Tool fix (R1.5, ADR 0288)**

- The JSON help of `issue-import`, `backfill-no-specs`, `dispose-shells`, `from-backlog`, `new-change-branch`, `from-next-backlog-item`, `project-settings`, `transfer`, `plan-proof`, `merge`, and `retrospective` lists the declared notes of its level in `notes`. The last four were found by the new test, which checks every agent-facing tool.
- The `issue-import.js plan` note names the composed result fields.

**Diagram fidelity (R1.6)**

- Section 1 of the `/sai-plan` flow diagram draws the coordinator preamble and § Goal (`public-chat.md`, `tool-resolution.md`, `cache-warming.md`, `plan/cycle.md`, `chat-language.md`), so its Prompts line reports what loads before Start 2.

## User-visible differences

- `/sai-plan --block-file <path> --block-hash <sha>` and `/sai-direct-build` with either flag end with `Cannot start /sai-<command>: the "Ready to Propose" block is a retired format; …` instead of the generic input line.
- JSON tool help shows the declared notes.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `spec-block-intake-validation`: the pasted-block half of the retired-format rule for `/sai-plan`.
- `agent-tool-usage-help`: a JSON help carries the declared notes.
- `direct-build-command`: a retired block flag gets the retired-format line instead of the usage stop line.

## Impact

- Tools: `sai/tools/invocation.js`, `sai/tools/change-document.js` (exports `RETIRED_FORMAT_DETAIL`), and the help callback of the eleven tools above.
- Cards: `sai/commands/plan/{coordinator,issue-import}.md`, `sai/commands/{status,retrospective}/body.md`.
- ADR 0288 and ADR 0289 (amends 0282).
- Docs: `docs/commands/sai-{plan,direct-build}.md`, and the flow diagrams.
- Tests: `test/invocation.test.js`, `test/tool-usage.test.js`.
- No installed file is added or retired: `sai/install-manifest.json` is unchanged.

Out of scope: design.md, tasks.md, implementation.md — not generated for a post-hoc record.
