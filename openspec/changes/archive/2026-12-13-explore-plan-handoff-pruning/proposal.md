> **⚠ POST-HOC RECORD** — This proposal was written after implementation, from the pruning decisions taken while walking the `/sai-explore` Plan hand-off diagram (section 6). It describes decisions already made, not ones being proposed.

## Why

`steps/route-selector.md` § Plan hand-off (1.1k) still carried text that no longer changed the model's behavior after section 5 moved the hand-off decision into `change-document.js plan-handoff`, and the tool's `usable: true | false` field made the prompt map an opaque boolean to two block shapes. The walk logged:

- **Stale.** "or intake correspondence": no tool of `/sai-explore` produces such a file (`issue-import.js explore` returns no correspondence), and the `plan-handoff` spec names only the publication correspondence.
- **Narrowed.** "If the export fails, report it and stop with no fabricated example": the export is a `sai-state` verb whose failure `stage-machine.md` already handles, and `stage-machine-documents.md` takes document text only from the `block` verb. The `plan-handoff` call is not covered by those policies, so the section now says only what to do when it exits non-zero: show its error and print no example.
- **Duplicated.** "with the hand-off as the terminal output" restated § Output; "never arm a wait" is enforced by `wait.js`: once § Terminal close retires the chain, `arm` returns `launch: false` (`cache-warming.md` § Retire at terminal output).

## What Changes

- **`change-document.js plan-handoff`** returns `form: "url" | "placeholder"` instead of `usable: true | false`; `--help` and the tests follow.
- **`steps/route-selector.md` § Plan hand-off** keys its sentences on `form`, drops the intake correspondence, replaces the export-failure sentence with a `plan-handoff` failure clause, drops the terminal-output restatement, and the wait guard. It keeps the several-slices sentence and "Never ask the user to return to this chat", which no other source states.
- **Flow diagram** section 6 labels the two branches `form: url` and `form: placeholder`.

## User-visible differences

None. The printed block and the sentences say the same as before.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None: the `plan-handoff` spec states the behavior, not the field name, and stays true.

## Impact

- `sai/tools/change-document.js`, `test/change-document-compare.test.js`.
- `sai/commands/explore/steps/route-selector.md`.
- `docs/internal/flow-diagrams/commands/sai-explore.md` (section 6 and regenerated sizes).

Out of scope: design.md, tasks.md, implementation.md — not generated for a post-hoc record.
