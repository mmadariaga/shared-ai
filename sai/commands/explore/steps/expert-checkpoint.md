# Explore expert checkpoint (sai-explore only)

Hand the crystallized set to the expert agent once, before any route question, so the documents the user routes, publishes, or hands to `/sai-plan` are the corrected ones. The checkpoint is complete on an explicit `no`, or after a completed report, a resolved reconciliation when one is due, and the acceptance of every kept amendment. Done when it is recorded complete and § Output has printed.

Fetch `@sai/policies/expert.md` and follow its § Worker pass, § The worker, and § Closing report.
Fetch `@sai/policies/stage-machine-documents.md` for the block export and § Document amend procedure.

Keep the checkpoint's progress and completion in conversation state for the current document emit, apart from the invocation's resolved mode. Resume the pending step on a reply, or on re-entry after an active slice closes. A completed checkpoint is reused by later slices and by `Stay`, never rerun and never reprinted. A new crystallization resets progress and completion, even when the names are unchanged.

**Document print.** While the checkpoint is pending, no stored document prints: not after the emit, and not after an amendment applied during the checkpoint (`stage-machine-documents.md` § Document amend procedure step 3). An explicit user request for a document prints the version stored at that moment, in the form of § Output item 2; keep the `hash` the `block` verb returned with it, then resume the pending step.

1. **The answer.** Reuse a mode already resolved in this invocation (E1). Otherwise read `expert.explore` with `node <tool-path> get expert.explore --json --cwd <project-root>` (`project-settings.js`, resolved per `@sai/policies/tool-resolution.md`), print its `warnings` verbatim, and print one line naming the setting id and its value when it answers. `no` completes the checkpoint without a pass (§ Output); `auto` and `ask` go to step 3. An absent key, an invalid value, and a failed read go to step 2.
2. **The question.** Ask this as the first interaction after the document emit, through the harness-native picker (`AskUserQuestion` on Claude Code, `question` on opencode), in the conversation language: `Hand these change documents to the expert agent before continuing? A new worker reads them against the agreed Goal, Scope, Capabilities, and Edge cases, and proposes corrections.` Use the canonical Start set of `@sai/policies/expert.md` § The Start question, in its order and with its stable values. A cancelled, dismissed, missing, or unusable answer leaves the question unresolved: repeat it, because only an explicit `no` skips the review of documents a route will act on. `no` completes the checkpoint with no worker, no report directory, and no write (§ Output).
3. **The product.** Document mode over every document of `run.set` of `explore-slice@1`, in that order: export each with `node <sai-state-path> block --note "export the change document" <id> <change-name> --export --harness <claude|opencode>`, and send its `document_file` and `hash` as one `<path> <sha256>` line. The approved scope is each document's own agreed Goal, Scope, Capabilities, and Edge cases. There are no allowed write paths: a correction returns as a corrected copy in the report directory.
4. **The pass.** Run § Worker pass with that product. On a report that stays invalid after its single return, or a missing, cancelled, or failed report, state the cause and offer `Retry` or `Decline the review` through the harness-native picker (`AskUserQuestion` on Claude Code, `question` on opencode) (E5). `Retry` repeats the pass with the same export, or step 3 when the export itself failed. Only an explicit decline completes the checkpoint as `no`; an unresolved answer keeps this recovery question pending.
5. **The decision.** Decide each finding once (E3, E12). In `auto`, decide by yourself and ask nothing. In `ask`, ask the reconciliation question below once, before keeping any correction, and only when at least one correction exists. Findings whose corrections are in the same corrected document are kept or discarded together. A finding with no correction is reported and never decided (E6). A completed slice cannot be amended, so its correction is discarded. In `auto`, once every finding is decided and only when the pass returned findings, print one summary line with two counts per severity, **reported** (the findings of the pass) and **accepted** (those whose corrections you keep), for example `Expert agent: reported High=1 Medium=2 Low=0; accepted High=1 Medium=0 Low=0`. An interrupted reconciliation leaves the checkpoint incomplete: resume it, or offer retry or an explicit decline, before anything else (E6).
6. **The amendment.** For each document whose correction is kept, verify the corrected copy against the `sha256` of its `corrected_documents` entry, then run § Document amend procedure on it. A copy that does not match its hash, or that validation rejects (a complete-set rejection included), is discarded: its stored document stays, its finding counts as discarded, and the other kept corrections still apply (E7). A delivery or store failure is not a rejection: keep the amendment pending and resolve it under the store contract, because no route question opens while a kept amendment is unapplied.
7. **Close.** Record completion, then report per § Closing report: each kept and discarded correction with its reason, each finding without a correction, and the amended documents; a pass with no findings prints `Expert agent: no findings.` once.

## The findings

The worker forms each finding under `@sai/policies/artifact-review-contract.md`: severity `High`, `Medium`, or `Low`, its identifier scheme, the artifact location, the issue, and the recommended correction. An observation whose fix needs behavior the approved scope does not ask for is a scope observation and never a finding.

## The reconciliation question

Ask it through the harness-native picker (`AskUserQuestion` on Claude Code, `question` on opencode), in the conversation language, after the report is known. Before the picker, print:

- **The `Recommended:` line.** `Recommended: <ids>`, the identifiers of the corrections you recommend keeping, or `Recommended: none`.
- **The findings list.** Every finding, ordered `High` → `Medium` → `Low` and by ascending identifier, with the five fields of `@sai/policies/artifact-review-contract.md` § Finding shape in their order — `Identifier`, `Severity`, `Artifact location`, `Issue`, `Recommended correction` — in the conversation language, with identifiers, paths, and severities literal. A finding without a correction appears in the list and stays outside the decision.

Then state the product, the number of findings per severity, and your recommendation. The list lives only in the chat. Only the findings that carry a correction count toward the options, in this order:

- `Keep the recommended corrections` (`recommended`) — only when some but not every correction is recommended; it is then the recommendation.
- `Keep all corrections` (`keep-all`) — the recommendation when every correction is recommended.
- `Discard all corrections` (`discard-all`) — the recommendation when no correction is recommended.

A free-text answer names identifiers, and you keep exactly the corrections it names. A dismissed question keeps no correction and leaves the stored documents unchanged (E12). When every finding comes without a correction, ask nothing and report them (E13).

## Output

On every completion, including `no` from the setting, the answer `no`, and an explicit decline, print in this order:

1. The closing report lines above, when a pass ran.
2. Each stored document of `run.set` in order, read with the `block` verb and printed as the machine stores it, except one already shown on request whose `hash` has not changed since. A sliced set keeps the slice header and numbering it was composed with, which the stored documents do not carry. Each document is followed by its reference replacement lines kept by `crystallization-protocol.md` § Reference precheck; a replacement notice shows next to its document, never before it.

Then the next branch of `route-selector.md`.
