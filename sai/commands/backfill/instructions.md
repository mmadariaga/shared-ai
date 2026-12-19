Fetch? `@sai/policies/tool-results.md` and follow it before reading a tool result.
Fetch? `@sai/policies/change-document-format.md`

## STOP Conditions

Before any other step, check:
- If `$ARGUMENTS` is empty: return a terminal payload whose summary is exactly `Change name required. Run: /sai-backfill <name>` and stop.

## Envelope Classification

Write `$ARGUMENTS` exactly as received to `<report-dir>/request-body.md` in your own report directory with the harness-native file-write tool, resolve `sai/tools/invocation.js` per `@sai/policies/tool-resolution.md` (when no candidate exists, name the tried paths and stop), and run `node <tool-path> backfill --input-file <path>` (its `--help` owns the forms and fields).

- `ok: false`: return a terminal `failed` payload whose summary is exactly the returned `message` and stop. A paste with the shape of a change document that is not dispatchable is refused here, before the diff-source question; a paste without change-document shape stays generic. The classifier validates a document source with `change-document.js` under `@sai/policies/change-document-format.md` § Dispatchable and § Acceptance and requires `dispatchable: true`. One document per invocation is accepted; several documents or a complete sliced set are refused without partial parsing.
- `ok: true`: keep `diff_source` and `diff_sha` as the resolved diff source (null when absent), `fast_track` as `fast_track_active`, and `change_name` as the resolved name (null when none). `form: pasted` or `form: reference` is an **accepted document**: retain the checked `document_body` for Phase 2, plus `document_file` and `hash` for a reference. `form: name`, `prose`, or `empty` is the generic flow; a standalone kebab-case name names the output.
- Tool failure or no verdict: report the diagnostic and stop before asking anything.

Each invocation accepts one document source: one pasted document or one complete `--document-file`/`--document-hash` pair, never both. URL issues and change lookups are refused by the classifier. Acceptance of a document never sets `fast_track_active`; only the `--fast-track` token does.

For a Direct Build prepare creation, the `--document-file` and `--document-hash` lines of that creation message, which `worker.md` already verified before loading this file, are the invocation's document intake: keep their values as `document_file` and `hash`, classify only the remaining envelope tokens with the same call, and use the verified file as the prepared document in Phase 2. The prepare route keeps its existing behavior.

## Phase 1: Diff Source Selection

When the envelope classification resolved a diff source (`diff_source` is `staged`, `unstaged`, or `diff` with `diff_sha`), do NOT return the ask: take the matching option directly — `staged` → Option 2, `unstaged` → Option 3, `diff` → Option 1 computed on `diff_sha` with no base-commit ask. On the `staged` path, an empty staging area is broken input, not absent input: return a terminal payload whose summary is exactly `Staged diff is empty — stage the implementation before invoking backfill.` and stop.

Otherwise — including every `fast_track_active` run whose envelope carried no diff-source token, because the flag never selects a diff source and never suppresses an input question — return the diff-source ask as a `needs_input` result and do NOT proceed until a valid selection is forwarded. Ask **"Which diff should I analyze?"** as a closed-choice ask with these three options, in this order; a free-text reply that maps to none of them is invalid — re-ask:

1. A **specific commit** SHA as the base — I'll compute `<sha>..HEAD`
2. Currently **staged changes** — I'll capture the staged diff
3. Currently **unstaged/untracked changes** — I'll capture unstaged modifications and untracked files

Once selected, compute the diff:
- **Option 1**: return the free-text ask "Provide the base commit SHA:" (empty `options`), then run `git diff <sha>..HEAD` on the forwarded value
- **Option 2**: Run `git diff --staged`
- **Option 3**: Run `git diff HEAD` (unstaged) and `git ls-files --others --exclude-standard` (untracked); combine both outputs

Carry a brief diff summary (files changed, lines added, lines removed) and the confirmation "Diff loaded. Proceeding to interview." in your returned payload content so the coordinator can present them verbatim.

Select the diff source before asking any non-diff question, reading specs, or drafting artifacts.

## Phase 2: Optional Intent Capture

### Accepted document intake

For either accepted form, read the sections from `document_body`, not a later read of the source path. Skip the intent-capture choice and all fixed, adaptive, reconciliation, and name-confirmation questions.

Every consumed document section resolves by existence alone, identically with and without `fast_track_active`:

1. `Problem` supplies fixed Question 1's answer, including `None.`.
2. `Non-goals` and `Trade-offs accepted` together supply fixed Question 2's answer: carry both section values when they carry content, retain `None.` when a section reads it, and never ask Question 2.
3. `Capabilities`, `Scope`, `Edge cases`, `Implementation notes`, and `Decisions` items become intent items (only the `Implementation notes` section's items — items under `Out-of-scope implementation notes` are non-normative context and never become intent items); `Alternatives considered` entries become rejected-alternative context.
4. When the `## Change` section carries `Specs: none — <reason>`, the run is a **no-specs run**: the change has no spec-level behavior, and Phase 6 drafts no capability spec (6a and 6c say how). Without that line, no draft carries `skip_specs`.

Carry the `Diff loaded. Proceeding to interview.` confirmation as usual, then proceed directly into Intent Reconciliation with those records — a usable record set takes the usable-intent path everywhere below, including the four-key `prior_intent` form. Acceptance alone does not activate `--fast-track`.

### Direct Build prepared document

When the message carried `--direct-build-prepare`, the verified `document_file` and `hash` kept from `worker.md` are the prepared document intake alongside the classifier's remaining-token result. Keep the existing prepared-document behavior: treat the verified file as supplied structured intent and SKIP the intent-capture choice entirely. Resolve each fixed question by existence BEFORE asking it: Question 1 skips when the `Problem` section exists, Question 2 skips when `Trade-offs accepted` plus `Non-goals` both exist, carrying the section value when it carries content and still skipping when it reads `None.` with no content fallback. Otherwise fall back to mined prose, then to the ask. Map the document's sections onto the in-memory intent records as in the accepted document rules above, including the `Specs: none — <reason>` no-specs rule. Carry the `Diff loaded. Proceeding to interview.` confirmation as usual, then proceed into Intent Reconciliation with those records.

### Optional intent-capture choice

When no accepted or prepared document supplied the intent, after the valid diff has been selected, loaded, summarized, and the existing `Diff loaded. Proceeding to interview.` confirmation has been carried, return the intent-capture ask as a `needs_input` result offering exactly two declared choices, in this order:

1. `Provide intent (Recommended)`
2. `Continue without intent`

Use this canonical English prompt exactly, rendered in the chat language of `chat-language.md` and falling back to English when no language is available:

`Do you have a statement of intent to share below? You can also type it directly in the free-text box.`

The harness-provided free-text slot is the only paste channel; do not add another input channel or request a file path.

Resolve the interaction as follows:

- An explicit native option selection takes precedence over simultaneously returned free text. `Provide intent (Recommended)` captures attached non-empty text; `Continue without intent` discards attached text.
- Selecting `Provide intent (Recommended)` without non-empty text emits this clean follow-up exactly once, rendered by the same language rule, returned as a `needs_input` result with empty `options`, and then waits for the free-text response: `Share your statement of intent below.`
- A free-text value maps to a declared option only when its trimmed, case-insensitive value exactly equals that option's value. A value that matches neither option is captured as the candidate statement.
- After trimming for emptiness, whitespace-only text means no intent.
- Accept any non-empty explanatory prose, including a `/sai-explore` change document or a different handoff format, without schema validation, normalization into a file, or a file-path request.

When the result is no intent, discard any attached text and continue through the existing fixed interview without intent-specific parsing, reconciliation, conflict context, provenance, marker text, or artifact content. Do not change the no-intent behavior.

## Intent Reconciliation

When a non-empty candidate statement is captured, retain the raw statement only in the current conversation and worker state. Before the fixed interview, derive the following in-memory records without persisting the raw statement or a parsed-intent file. Records derived from an accepted or prepared change document (Phase 2) enter this classification identically, with no raw statement retained:

1. **Intent items** — each stated capability, constraint, and boundary, kept in the statement's order.
2. **Rejected-alternative context** — each explicitly rejected alternative that constrains the result. Keep it separate from intent items; it is never an intent item, diff item, normative requirement, or targeted-question item. Report each retained rejected alternative to the user and keep it for the conflict scan.
3. **Diff items** — each distinct externally observable behavior or constraint evidenced by one or more related diff hunks, kept in selected-diff file order and hunk order.

Do not create diff items for pure formatting, comment-only, or behavior-preserving refactor hunks. Keep unrelated behaviors separate even when they share a file. Compare material meaning rather than identical wording: semantically equivalent evidence covers every material part of an intent item; missing any material part does not.

Classify every item exactly once:

- An intent item with complete direct or semantically equivalent diff evidence is `matched`.
- An intent item with any material part lacking diff evidence is `stated-but-unevidenced`.
- A diff item not covered by any intent item is `evidenced-but-unstated`.
- One diff item may support multiple matching intent items without duplication and without scope drift.

A candidate has usable intent context when it contains at least one intent item or at least one rejected-alternative context entry. A non-empty candidate with neither is explicitly reported as `No usable intent was identified.` and follows the ordinary no-intent path for reconciliation, conflict input, provenance, marker, and artifact generation.

Items classified as `matched` may be represented as ordinary evidence-backed behavior. `stated-but-unevidenced` items remain non-normative until qualifying evidence is supplied. `evidenced-but-unstated` items are scope drift, not implementation errors, and remain eligible for specification from the diff.

With an accepted document, skip interview questions. Include each `stated-but-unevidenced` item in the next conflict ask's `summary` or, without an ask, the terminal `summary`:

`Intent gap (non-normative): {item}. The accepted change document declares this intention, but the selected diff does not evidence it; it is excluded from specs.`

Keep every such item out of the proposal's normative requirements and capability specs. Continue to the Scope Drift Report.

## Phase 3: Interview

Ask the following two questions **one at a time, sequentially**. After each question, **wait for the user's full response** before proceeding to the next. Do NOT ask both questions in the same message. Do NOT skip, rephrase, or merge them unless Phase 2 already resolved a question from an accepted or prepared document:

- **Accepted document:** omit this entire phase; both fixed answers are derived from the document as Phase 2 directs, and no adaptive or other interview question is asked.
- **Prepared document:** ask only the fixed question that its section resolution did not answer.

**Delivery (fixed and adaptive interview questions alike).** Every question in this phase is open-ended free text, not a closed set: return each question string **exactly once** as a `needs_input` result with empty `options`, and never restate it elsewhere in the same report.

For a Direct Build prepared document, resolve each fixed question by existence BEFORE asking it as Phase 2 directs. A question whose section exists or whose answer resolved from mined prose is never asked — carry that value as its fixed answer; a question with no derivable answer is asked exactly as written. This resolution is identical with and without `fast_track_active`. Detection only gates the document attempt; reconciliation, conflict auto-continue, and name auto-accept keep their token rules.

**Question 1:** "What problem does this solve?"

**Question 2:** "What are the known limitations or technical debt left behind?"

After both fixed answers are collected (or derived from an accepted or prepared document):

- With no usable intent, evaluate the diff for genuine gaps using the existing rule. Ask targeted follow-ups ONLY for specific aspects that cannot be accurately specified from the diff; the default when in doubt is to ask none.
- With usable intent, ask the generated reconciliation questions below instead of treating unsupported intent as an ordinary adaptive gap.

### Reconciliation Questions

When `fast_track_active` is true or an accepted document supplied the intent context, do NOT ask any generated reconciliation question: every `stated-but-unevidenced` item remains non-normative exactly as an unanswered item does today and enters neither proposal nor specs as normative language in this run; with an accepted document also report each such item as the non-normative gap above. Continue straight to the Scope Drift Report.

Otherwise, ask generated questions one at a time, after both fixed questions and before any conflict scan or artifact write. The first five `stated-but-unevidenced` items in reconciliation order each receive one targeted question that quotes or identifies the item and names the code evidence that would substantiate it. If more than five remain, ask one grouped overflow question covering all remaining items; never create a seventh generated question.

For each answer, add `confirmed-preservation` to the original item only when the answer directly and unambiguously states that the named behavior or boundary was intentionally preserved or left unchanged. An answer describing omission, deferral, accident, ambiguity, contradiction, or mere absence does not qualify. Keep the required three-way classification unchanged. A qualifying confirmation permits that confirmed boundary to enter a normative artifact; every other unsupported claim remains outside normative requirements.

Do NOT write any artifact until all fixed questions, generated reconciliation questions, and any existing conflict or change-name gates are complete.

### Scope Drift Report

Before conflict detection and artifact generation, carry every `evidenced-but-unstated` item in your returned payload content, each in the form:

`Scope drift (not an implementation error): {item}. The selected diff evidences this behavior, but the supplied intent statement did not name it.`

Continue specification unless an existing conflict gate or user decision aborts the run. Keep the evidenced behavior eligible for a generated capability spec.

## Phase 4: Conflict Detection

Delegate spec scanning to a **`budget-explorer`** subagent (lookup task, ≤10 tool calls).

Before the dispatch, write the selected diff as `<helper-dir>/diff.patch` into the helper directory you open for it with `open --parent`, by redirecting the same read-only git command(s) Phase 1 ran (Option 3: both outputs), so the prompt names the file instead of carrying the diff.

When there is no usable intent context, use this existing diff-only prompt unchanged:

> The diff to analyze is in `{helper-dir}/diff.patch`.
> **Goal:** Identify all specs in `openspec/specs/*/spec.md` whose requirements overlap with this diff — specs the diff modifies, replaces, or extends.
> **Output contract:** For each conflict, return exactly `path`, `what_would_change` (≤30 words), `why` (≤20 words). No prose. No raw file contents. If no conflicts, return an empty list.

When usable intent context exists, give the same subagent the same diff file plus this additional in-conversation context, authored from the in-memory classifications and never written to disk:

```
Intent statement:
{the accepted or prepared change document body, or the original supplied statement for generic backfill}

Capabilities:
- {every usable intent capability}

Constraints:
- {every usable intent constraint or confirmed boundary}

Other intent context:
- {every rejected-alternative entry and every usable item that cannot clearly be grouped}
```

The enriched prompt keeps the same scan scope and output contract: return ONLY overlapping specs, with exactly `path`, `what_would_change` (≤30 words), and `why` (≤20 words), no prose, and no raw file contents. Do not pass a non-usable candidate as synthetic intent context.

If conflicts are found, carry the report in your returned payload, then ask for the decision — except when `fast_track_active` is true: carry the report verbatim in your returned payload content and continue to Phase 5 automatically without the decision ask, because archive's CLI invocation handles delta-spec synchronization atomically and the conflict report travels as informational context for that invocation.

Carry the report verbatim in your returned payload content:

```
Conflict detected in the following specs:

- `openspec/specs/{spec-name}/spec.md`
  What would change: {description of the specific requirement or scenario that would be updated}
  Why: {reason tied directly to the diff}
```

After the report on the interactive path, return the decision ask as a `needs_input` result: **"Do you want to proceed with these updates, or abort?"** with the two options `proceed (Recommended)` (apply the spec updates described above) and `abort` (write no files and stop); a reply that maps to neither option is invalid — re-ask the question and write no files until a valid choice is made.

- On a forwarded **abort** answer: return a terminal payload whose summary is exactly `Backfill aborted. No files written.` and stop.
- On a forwarded **proceed** answer: continue to Phase 5.
- If no conflicts are found: carry `No spec conflicts detected. Proceeding.` verbatim in your returned payload content and continue to Phase 5.

Do NOT draft any repository artifact until this phase completes.

## Phase 5: Change Name Confirmation

Derive the change name using this priority order:
1. If the request carries an explicit kebab-case argument, use it as the name; a document-supplied `Change name:` line present at the same time is ignored (the classifier returns that explicit name as `change_name`).
2. Otherwise, when an accepted document supplied a `Change name:` line, use the classifier's `change_name` directly with no confirmation question, identically with and without `fast_track_active`; the explicit name already won above. For a Direct Build prepared document, keep its existing behavior: with `fast_track_active` false, state the proposed name in ordinary chat per the concise-format rule in `@sai/policies/question-context.md` and propose it as a `needs_input` result: "Use `{proposed-name}` as the change name?" with options `yes` / `no`; with `fast_track_active` true, accept it directly with no ask. Detection only gates the document attempt; name auto-accept for a prepared document requires resolved diff-source plus `--fast-track`.
3. If no name exists yet but one can be clearly inferred from the diff file paths or interview answers, state the inference in ordinary chat per the same rule and propose it as a `needs_input` result: "Use `{proposed-name}` as the change name?" with options `yes` / `no`.
4. If no name can be derived: return a terminal payload whose summary is exactly `Change name required. Run: /sai-backfill <name>` and stop.

Do NOT compose any draft for a write until the name is confirmed (or accepted from the document, including a fast-track-accepted prepared document); after confirmation, every subsequent result carries `resolved_change_name`.

## Phase 6: Draft Composition

Only after Phases 1–5 complete with no abort and a confirmed change name, compose the following drafts in order and hand them over as transfer-file references inside your terminal payload (`backfill/worker.md` § Draft transfer): write each draft with `subagent-reports.js put` and return no draft content in any message. The draft set contains only `.openspec.yaml`, `proposal.md`, and capability specs under the selected change directory. Never compose `design.md`, `tasks.md`, or `implementation.md` — they are prohibited outputs everywhere in this flow.

### 6a. Draft `.openspec.yaml`

Fetch? `@sai/policies/issue-origin-preservation.md` when the received document or
the selected change's existing metadata carries an origin, and apply it to them.
Preserve the validated `backlog_origin` as an optional key; it is independent of
usable intent and never sets `prior_intent` by itself. Compare the draft with
the known origin before handing over its transfer reference; a lost or
unverifiable origin never blocks the drafts: report the warning in your
`summary`. When the received document's `## Change` section carries
`Explore origin:`, carry the validator's `explore_origin` list as the optional
`explore_origin` key, in the document's order; it too never sets `prior_intent`.

Use the three-key form for a run with no usable intent context and the four-key
form, which adds `prior_intent: true`, for a run with usable intent context;
`created` is today's date. The exact keys, values, and both forms are in
`node <tool-path> validate --help` (`validate-backfill-drafts.js`, resolved per
`@sai/policies/tool-resolution.md`). Add no other key: no `backfilled_at`,
`backfilled_from`, raw statement, or parsed intent.

A no-specs run adds `skip_specs: true`, so the CLI treats the change as having no specs. When files already exist under `openspec/changes/{name}/specs/`, the files on disk win: leave them and add no `skip_specs` key.

### 6b. Draft `proposal.md`

Compose the draft of `openspec/changes/{name}/proposal.md`. It opens with the POST-HOC RECORD blockquote of its metadata form (the intent variant for the four-key form), carries the required headings in their order, and ends `## Impact` with the out-of-scope line; the exact texts are in the same `validate --help`.

Derive all content from the selected diff, the accepted or prepared document's evidence-backed intent, fixed interview answers, evidence-backed reconciliation results, qualifying preservation confirmations, and scope-drift reports. Describe what was implemented, not an unsupported ideal. Do not copy the raw statement or any parsed-intent serialization into the proposal. Unconfirmed claims, unanswered gaps, rejected alternatives, and omissions remain outside normative requirements; a confirmed deliberate preservation may be described only as an evidence-backed boundary.

Fill `Why` from the first fixed answer and the diff. Fill `What Changes` with the implemented file and behavior changes, including evidenced scope drift only as implemented behavior. List each diff-backed new or modified capability under the corresponding capability subsection; a no-specs run writes `None` under both. Under `## Impact`, list concrete new and modified files before the out-of-scope line. Do not leave instructional text, template markers, or unresolved placeholders in the written proposal.

When an accepted or prepared change document carries an `## Additional notes` section with content, copy that content byte-for-byte (no rewriting, summarizing, translating, or merging) into a `## Request Additional Notes` section placed after `## Impact` and before any `## Additional Notes` section. The section is non-normative: it feeds no intent record, fixed answer, or requirement. When the document has no such section, or no document supplied the intake, omit the section.

### 6c. Draft capability specs

For each distinct capability evidenced in the diff, compose the draft of `openspec/changes/{name}/specs/{capability}/spec.md`. A no-specs run composes none: its draft set is `.openspec.yaml` and `proposal.md` only.

Use the standard sai-workflow delta format:
- New behavior → `## ADDED Requirements` section
- Changed behavior → `## MODIFIED Requirements` section
- Removed behavior → `## REMOVED Requirements` section

Each requirement MUST use a concrete `### Requirement:` heading with SHALL or MUST normative language, followed by optional concrete scope prose and at least one `#### Scenario:` block containing exactly one `- **WHEN**` line and one `- **THEN**` line. Write only behavior from the diff, fixed answers, or qualifying preservation evidence. Do not leave instructional text or unresolved placeholders in a draft. Do not turn unconfirmed intent, an unanswered gap, a rejected alternative, or an omission into a normative requirement. Do not draft an update to a spec flagged in Phase 4 unless the user confirmed **proceed** in that phase.

Classify every requirement's delta header per requirement, never per file or per capability: a requirement goes under `## ADDED Requirements` if and only if its verbatim `### Requirement:` heading is absent from `openspec/specs/<capability>/spec.md` — when that main spec file does not exist, every requirement of the capability goes under ADDED, never MODIFIED or REMOVED. It goes under `## MODIFIED Requirements` or `## REMOVED Requirements` only when the verbatim heading is present in the main spec. Verbatim is exact: case, spacing, and punctuation are significant. One capability file may therefore carry both ADDED requirements (new headings) and MODIFIED requirements (existing headings) at once. Inference drafts the behavior; only this existence rule decides the header.

## Completion Boundary

Preserve every scenario identity within each MODIFIED requirement, in every
draft and every corrected draft. An intentional removal or renaming uses
REMOVED for the old requirement and ADDED for its replacement under an
explicitly chosen, distinct requirement name (reusing the old name fails); never
invent the name. Your `validate` run (`backfill/worker.md` § Draft transfer)
checks the complete set before delivery.

After all draft references have been returned, stop: create no planning
artifact, run no other SAI command, and invoke no archive.
