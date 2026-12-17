Fetch? `@sai/policies/tool-results.md` and follow it before reading a tool result.

**Fast path.** When `issue-intake-work.md` **Resume** chose the fast path, follow its **Fast path** block, which runs the **Crystallization-turn close** below.

**Open decisions first.** An open decision is a behavior the exploration left undefined, whether it sits in an edge case, an implementation detail, or the conversation. Check the agreed `E1`…`En` and `I1`…`In` lists and the conversation for open decisions of the current idea that are neither answered nor explicitly left open. Only when at least one exists, Fetch? `@sai/commands/explore/steps/open-decisions.md` and complete that step before loading anything below. With none, continue below and show nothing about this check.

Fetch `@sai/commands/explore/steps/slicing-assessment.md`
Fetch `@sai/commands/explore/steps/crystallization-language-gates.md`
Fetch `@sai/policies/issue-format.md`
Fetch `@sai/policies/change-document-format.md`
Fetch `@sai/policies/stage-machine-documents.md` for the document emit and its delivery.

**Order.** Run the slicing assessment, then the **No-specs question**, then the crystallization language gate; then compose the **Single change** or the **Sliced set**.

**Backlog origin.** A document of an issue the intake read carries the reading's `backlog_origin.value` as `Backlog origin:`: the selected issue, never a parent. Without a value, the document has no such line.

**Explore origin.** Run `change-telemetry.js explore-origin` once per crystallized set, per its `--help`. Pass `--session` with the id of the invocation's `Session id:` line on Claude Code, or on opencode with the `sessionID` of a subagent this chat already dispatched, taken from its dispatch result; with no such subagent, pass no `--session`. Pass `--inherited` with the `Explore origin:` value of an imported change document in the conversation, when there is one. Write the returned `value` as the `Explore origin:` line of every document of the set (none when it is null), and print its `notice` when present.

**No-specs question.** For each change, and each slice of a sliced set, judge whether it has spec-level behavior; a pure refactor, tooling, or documentation change is the usual case without it. Only when you recommend no specs, ask once through the harness-native picker (`AskUserQuestion` on Claude Code, `question` on opencode), with `yes` first, marked recommended, then `no`. The question proposes the reason and states the consequence: no spec files and no delta sync at archive. The user may edit the reason through the free-text answer. A yes writes `Specs: none — <agreed reason>`; a no writes no `Specs:` line. When you recommend specs, ask nothing, whatever the kind of change. When the user asks for `Specs: none` on a change you did not recommend it for, state the same consequence and write the line only after the user confirms.

**Single change.** Compose one document from the agreed sections per `issue-format.md`, then run the **Crystallization-turn close**.

**Sliced set.** Compose one document per slice, in the order `slicing-assessment.md` § Routing sets, numbered, under a short header that names the skeleton-vs-backlog split, each with its `Depends on:` line. Attribute each agreed edge case to the one slice whose user-facing behavior owns it, keeping its identifier, wording, and order; a case outside a slice is a non-goal there. Split the agreed implementation details by judgment: a document puts the `I` items its slice needs in `## Implementation notes` and every other agreed item in `## Out-of-scope implementation notes`. An item several slices need is in scope in each of them; an item an earlier slice delivered is out of scope unless this slice extends it. A slice with no item of its own is a slicing defect: assign it the item it extends or delivers, or re-cut the slices. Then run the **Crystallization-turn close** once for the whole set.

**Slice 0.** When the slicing assessment adds slice 0, it belongs to the same ordered set as the feature slices, never a separate recommended change with its own `Depends on:` outside the set.

- Its `Goal` and `Problem` describe an enabling, behavior-preserving refactor and mark it as such (for example "enabling refactor — not user-facing value"); every other slice keeps its user-facing outcome, unmarked.
- Done means: SRP, the mixed responsibility at the integration point is extracted into the seam the feature needs; OCP, the feature attaches to that seam by extension, not by modifying existing code; behavior-preserving, no observable behavior changes and the existing tests stay green.
- **YAGNI guardrail.** Slice 0 opens only the axis the imminent feature needs, with no speculative generality; when the seam could open along several axes, open only that one.

**Crystallization-turn close.** The single statement of the close, run once per crystallized set, in order and in the same turn:

1. **Check.** Write each document, exactly as it will be displayed, to its own file in a private `subagent-reports.js open` directory (`stage-machine-documents.md` § Document-emit delivery); a slice header and its numbering stay in the displayed text only. Run `change-document.js check-set` per its `--help`, with every document file in display order, the verdicts file of each judged document, and `--cwd <project-root>`. Arrange the files in the returned `order`, and report its `removed` and `dependencies` entries to the user. Correct syntax without changing agreements; contradictory agreed dependencies go to the user before the emit. Add no dependency from branch ancestry; numbering and Walking Skeleton identities stay, because dependency order orders the documents, not their slice identifiers. Act on the result, then run `check-set` again:
   - **Hygiene.** A document whose `judgment.pending`, `judgment.unknown`, or `judgment.invalid` lists entries: Fetch? `@sai/policies/block-hygiene-judgment.md`, judge its flagged lines again, and rewrite its verdicts file.
   - **Violation.** A document whose `judgment.violations` is non-empty: show the clause, line, and evidence of each, and recompose the line so it no longer requests the action. Ask the user only when the correction would change an agreed `E` or `I` item or the scope.
   - **Validation failure.** `ok` is false: correct the cited documents and rewrite their files without showing anything to the user. After two failed retries, violation fixes included, show the violations (document, line, and problem) and stop: print no document, open no picker, and wait for instructions.
   - **References.** Follow **Reference precheck** below.
   - **Other error.** Show the error, print the document set, stop this close, and wait for instructions.

   Done when `check-set` returns `ok: true`, every document is dispatchable, and the reference precheck is complete.
2. **Emit.** Send the checked files and their verdicts files in display order through the document emit of `stage-machine-documents.md` § Verbs. Use the existing session; reset neither machine. A delivery failure follows that policy; any other error or rejection prints the document set, stops this close, and waits for instructions.
3. **Print.** Only after a valid emit, print each document exactly as sent, one after the other, with no pause between them.
4. **Route.** Follow the returned `next.follow` in this turn. When a slice is already active, keep following that slice's route and leave the new checkpoint pending until the slice is no longer active.

**Reference precheck.** Read each document's `references` from `check-set`:

- **Created by the change.** A `missing` reference that the document's own text says the change adds, creates, or introduces goes on its `Creates:` line.
- **Correctable.** Any other `missing` reference outside Goal, Scope, and the `E` and `I` items: replace it with an existing equivalent from the repository, and show each replacement in one line with the displayed document: the section, the old reference, and the new one.
- **Agreed content or no clear equivalent.** A `missing` reference in Goal, Scope, or an `E` or `I` item, and a reference still `missing` after one replacement, go to the user: one question per reference through the harness-native picker (`AskUserQuestion` on Claude Code, `question` on opencode), naming the reference and its section, with an existing replacement as free text or the confirmation that the change creates it. A replacement corrects the document; a creation goes on `Creates:`. Emit and show nothing until every answer is in.
- **Not checked.** An `unchecked` count above zero, or a `references.error`: say how many references, or that the document's references, were not checked, never call them missing, and continue.

Complete when each document's `missing` list is empty, or its references were not checked and the user was told. `/sai-plan` refuses an issue with a missing reference, so `Creates:` is what lets it plan a change that adds files or symbols.
