# List writing

**Load.** Before drafting the stage's `E` or `I` list, load the `writing-for-agents` skill through the harness-native skill mechanism: the `Skill` tool on Claude Code, the `skill` tool on opencode. When that skill is already loaded in this chat, reuse the loaded copy and do not load it again.

**Sequence.** Draft the list with the skill, finish the stage's own pre-display work, run the review pass, then display. The stage owns its pre-display work: on edge-case lists, the lightweight probes and their private corrections finish first, so the review pass covers exactly the displayed version. The path check of § Path check is part of that pre-display work and runs before the review pass.

**Path check.** Run it on every non-empty list, before the review pass and again after every user adjustment. It checks the `path` and `path-line` references only; symbols wait for crystallization.

1. Write the list to a file in a private directory from `subagent-reports.js open`, with the harness-native file-write tool. The list sits under a `##` heading, and each path or `path:line` reference sits in backticks, because the check reads only backticked references inside a section. This write is the scoped exception of rule 1 in `instructions.md`.
2. Run `node <tool-path> check --input-file <that file> --cwd <project-root>` for `sai/tools/issue-precheck.js`, resolved per `@sai/policies/tool-resolution.md`. If the check fails, say so in one line and continue to review and display without path changes. Otherwise report any positive `unchecked` count in one line as references not checked; leave those references unchanged.
3. Act only on `missing` entries of kind `path` or `path-line` whose path contains a slash and stays inside the project. Leave paths the change declares as new anywhere in the agreed text or draft untouched, without asking. For each remaining reference:
   - `resolved` (one match): replace the reference with that value, keeping the item's wording, and announce the change in one line with the original and the full path.
   - `candidates` (several matches): choose the candidate the conversation context supports, and announce it in the same way. When the context does not settle it, ask the user one question with the candidates as the options, before display.
   - no match: correct the path from the conversation context, and announce it in the same way. When the context cannot settle it, ask the user, before display.
4. Apply the answers before display. Check each chosen `path:line` against the selected file; if invalid, resolve the citation from context or ask for a correction. A path answer settles only the reference, not list agreement.

The notices of step 3 go right before the displayed list. The path check corrects paths only, so the item set, each item's meaning, and the `E`/`I` numbering stay as drafted.

**Review pass.** The review pass is a second pass of the skill over the complete list. It runs inline in this Explore session with the skill already loaded, applies the skill's criteria to every item, and corrects the wording of any item that falls short. It is silent: the user sees only the reviewed list, as clean final text, with no change marks and no review notes.

**Revised lists.** After every user adjustment, run the review pass again over the complete updated list before it is displayed, reusing the loaded skill.

**Empty list.** An empty list is displayed directly as `- None` and skips the review pass.

**Display and question.** Display the complete current list with its current `E`/`I` identifiers, then ask one plain conversational question under `@sai/policies/question-context.md`, in the ambient conversation language and never as a native picker of any kind, whatever its options. Name the list and current change, ask whether it captures the relevant edge cases or technical decisions, and explain that agreement preserves the intended scope boundaries in the handoff. Offer confirmation as written or additions, removals, or changes. State explicitly that a bare `next-step` confirms this displayed list as written and advances to the next stage in the same turn; no fixed agreement phrase is required. An empty `E` list asks nothing (**List stages**); an `I` list of `- None` gets the full question. A list is displayed when the full text of every item, or `- None` for an empty list, stands in a chat message to the user. The path check file, tool inputs and results, a summary, an identifier range, and items condensed into the question leave it undisplayed.

**Display language.** Display every item of the list in the conversation language: the chat language of `chat-language.md`, which is the `explore.chatPublicLanguage` setting when it holds a value and otherwise the language the user writes in. An item whose starting text is in another language (an issue, pasted text, or a file) is translated for the display, including every revision, which is displayed again in full. An item already in the conversation language is displayed as written, with no translation or rewording. Identifiers, item order, paths, code, and technical literals stay verbatim and untranslated, except that a path the § Path check corrects shows its full form. A domain term with no faithful translation keeps its original form and is explained once, briefly, in the conversation language at its first appearance. Confirming the displayed list agrees the displayed version; the block's language stays with the crystallization language gate.

**Warn and continue.** When the skill is absent, cannot be loaded, or its load is denied, print this line once per `/sai-explore` invocation, skip the review pass, and display the list under the stage's existing rules. A later list stage or revision in the same invocation prints nothing more.

```
Warning: the writing-for-agents skill is unavailable, so the list is shown without its review.
```

**Wording only.** The skill shapes how each item reads, because the list is agent input for `/sai-plan` and later commands. The draft and the review pass change phrasing alone: the item set, each item's meaning, and the `E`/`I` numbering stay as drafted, and neither pass adds a technical decision or behavior. The path check of § Path check is the one exception to phrasing alone: it replaces a path with its full form and changes no other word. The list carries only the items the change earns; the skill adds none.
