> **⚠ POST-HOC RECORD** — This proposal was backfilled after implementation against a user-supplied statement of intent. It describes a decision already made, not one being proposed.

## Why

Contributors and agents editing shared-ai's instruction files have no single page that states how a prompt is written. The rules are scattered across policies, step files, and `AGENTS.md`, and the generic `writing-for-agents` skill does not cover this repository's machinery: `sai-state` step machines, subagent receipts, tool-owned formats, and diagram choice. The result is drift: uppercase emphasis in prompts, ASCII arrows where Mermaid belongs, copied tool examples, and instructions that repeat the model's default behavior.

## What Changes

- Add one repo-internal instruction page that states the prompt-writing standard for shared-ai, cite it from `AGENTS.md`, and bind every new prompt to it. Existing prompts migrate to the standard in later changes.
- I1: The file uses `name: writing-prompts` and a one-sentence `description`; it carries no `allowed-tools` or other fields.
- I2: The page keeps the agreed order: opening with `writing-for-agents`, objective and completion criterion, closed formats, minimal instructions, inline, deferred, or subagent, diagram or prose, and vocabulary.
- I3: Translate the prose into English; preserve paths, tool names, commands, and literal outputs. Use plain indentation for trees and Mermaid for the graphs specified in Scope. Use typography rather than all caps for emphasis.
- I4: Use a checkable criterion: “Done when `node sai/tools/validate-backfill-drafts.js validate --input-file <draft-set.json>` exits successfully and its JSON contains `"ok": true`.” The input file is the draft-set input described by that tool's help.
- I5: For a subagent handoff, the prompt names the applicable validator and the existing report field that takes its command and result. If no domain validator applies, the coordinator checks the receipt only. If a validator applies but the report schema has no field that permits its evidence, flag the gap instead of adding a field or changing the final message.
- I6: The `AGENTS.md` bullet reads:
  ```markdown
  - **Card, policy, or step:** edit the canonical file under `sai/`.
  - **Prompt writing:** before drafting or migrating a wrapper, card, step, policy, agent file, or skill, read `skills/internal/writing-prompts/SKILL.md` and follow its prerequisite and writing rules.
    For other edits to an existing prompt, load `writing-for-agents` before changing it.
  ```
- I7: When `writing-for-agents` is unavailable, the page points to the install command documented in `docs/skills.md`; when installation is not possible, it allows continuing with the page alone after one notice.
- I8: `npm test` passes in full; no new test and no `docs/internal/flow-diagrams/` regeneration.

## Capabilities

### New Capabilities
- None

### Modified Capabilities
- None

## Impact

Edge cases agreed for this change:
- E1: The page lives at `skills/internal/writing-prompts/SKILL.md`, with skill frontmatter (`name`, `description`) and no entry in `sai/install-manifest.json`.
- E2: `AGENTS.md` § How to change this repo names that path; the obligation reaches the session that reads `AGENTS.md` and the person writing the prompt, not a worker handed a card.
- E3: The page binds wrappers, cards, steps, policies, agent files, and skills. `AGENTS.md`, `docs/`, OpenSpec specs, and ADR/DDR records stay outside it.
- E4: Every new prompt complies from this change. Existing prompts migrate in later changes; a migration change that proves a rule unworkable corrects the page in the same change.
- E5: The page is the English translation of the agreed body with two adjustments: the subagent receipt carries applicable validator evidence inside the report without changing the existing final-message protocol; and the completion-criterion example uses a real tool verdict.
- E6: The page loads `writing-for-agents` first. When that skill is unavailable, the page names the fixed install command and allows continuing with the page alone.
- E7: No entry in `docs/skills.md`, no page under `docs/internal/flow-diagrams/skills/`, and no new installer rule; discovery is the `AGENTS.md` line.
- E8: `npm test` stays green, and `test/prompt-references.test.js` checks the paths the page cites. The `AGENTS.md` pointer gets no new test.

Scope of this change:
- `skills/internal/writing-prompts/SKILL.md` exists with `name: writing-prompts` and a one-sentence `description`.
- The page is not named in `sai/install-manifest.json`, and no harness or project install copies it.
- The page covers wrappers, cards, steps, policies, agent files, and skills, and excludes `AGENTS.md`, `docs/`, OpenSpec specs, and ADR/DDR records.
- The page states the standard: an objective and a checkable completion criterion at the top, the output contract at the end, and each statement written once.
- The page directs writers who introduce or change a tool-owned format to update the example in the tool's `--help` and test that example with the validator. Prompts point to the tool instead of copying its example.
- The page keeps guardrails and instructions that change the model's default behavior, with a reason and an applicability condition for each rule.
- The page places what every branch needs inline and what only some branches need behind `Fetch?` pointers that name the target and the conditions for loading it; a stateful sequence runs as a `sai-state` machine; a subagent returns a report reference.
- A subagent runs the applicable artifact validator before delivery and records the command and result in an existing report field that permits that evidence. The final message preserves the transport contract: `{path, sha256}` and a `warming:` line only when that contract calls for it. The coordinator checks the receipt with `accept` or `receive` and re-runs the named domain validator without rereading the work.
- The page chooses ASCII indentation for trees, Mermaid for graphs with a decision or several actors, and prose for rules, and it adds a why-bullet for each non-obvious diagram decision.
- The page uses the terms of `GLOSSARY.md`, one term per concept.
- The page opens by loading `writing-for-agents`; when that skill is unavailable, it points to the install command in `docs/skills.md` and allows continuing with this page alone after one notice.
- The `AGENTS.md` bullet under How to change this repo names `skills/internal/writing-prompts/SKILL.md`.
- Existing prompts are not rewritten by this change.

Non-goals of this change:
- Installing the page in any harness or project.
- Rewriting existing prompts in this change.
- Adding a `docs/` page or a `docs/internal/flow-diagrams/` page.
- Changing the installer, `doctor`, or `uninstall`.
- Changing OpenSpec specs or the worker report transport schema.

Out of scope: design.md, tasks.md, implementation.md — not generated by /sai-backfill

## Proposal Research Documentation

**Local files**:
- None

**External URLs**:
- None

## Additional Notes

Decisions agreed for this change:
- The page lives under `skills/internal/` because it governs maintenance of this repository and must not ship to consumer projects; the installer and manifest stay unchanged.
- The standard is forward-looking: new prompts comply now, existing prompts migrate later, and a migration change may correct a rule that proves unworkable.
- The receipt rule preserves the transport protocol: the validator evidence lives in the report body, and the final message keeps its exact form.
- No new test covers the `AGENTS.md` pointer; the page's own references stay under `test/prompt-references.test.js`.
