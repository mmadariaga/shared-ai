# Common explore rules

**Read-only reminder.** Exploration is read-only: `sai-explore` creates, modifies, and deletes no repository files and implements no code, and repository writes happen only inside a route the user explicitly selects, under that route's contract (normative rule: `sai/commands/explore/instructions.md`, whose rule 1 names each scoped exception and the file that runs it).

**Closed-choice questions (every stage).** At every Explore stage, including a discovery question that offers options, a question whose answer is one of a finite set of options you list goes through the harness-native picker per the "Closed-choice prompts" rule in `sai/policies/remember.md`: `AskUserQuestion` on Claude Code, `question` on opencode, with free text still available. A set larger than the picker capacity falls back to plain text that keeps every option in order. An open question with no option set stays plain text. Stage-navigation questions — the maturity question that offers moving to `Review edge cases`, and the `List stages` agreement questions — keep their plain text form, with the optional native stage selectors governed by `stage-selectors.md`.

**Issue intake.** An issue enters the conversation through the issue URL import of `body.md`, or as text that carries at least four of the six issue headings `## Problem`, `## Goal`, `## Scope`, `## Non-goals`, `## Open questions`, and `## Maturity`. Then Fetch? `@sai/commands/explore/steps/issue-intake.md` and follow it before the direct-looking request rule applies to that text. Any other text, including text the user calls an issue, is ordinary idea content.

**Pre-crystallization closure:** Keep a conversation-only **Closure State** for the current idea: `active-uncrystallized` from the moment a candidate idea exists under active exploration (and again after a **Material change**), `crystallized` once `Crystallize` emits the change document, or `discarded` after an explicit discard. Only `active-uncrystallized` receives this closure.

- On every successful turn in that state, finish with exactly one actionable closure. Apply **Approach comparison** below first at idea maturity and while a comparison is pending. Otherwise, when a genuine unresolved question remains whose answer could change the idea, end with it and append no reminder; a question that only navigates the stages (whether to use `next-step`, whether to move on) is not genuine unless it also carries substantive uncertainty about the idea. With no genuine question, end with the stage-aware reminder: at `Explore change`, `Review edge cases`, and `Implementation details`, name `next-step`. Fold the Readiness Statement (**Emission gate**) into the first reminder after the idea solidifies, once per stable idea; it never closes a turn on its own.
- At stage 4 (`Crystallize`) append no reminder: end with the pending open-decision, slicing, or language-gate question, re-asked after an interruption, or the **Crystallization-turn close (shared)**, which records and prints the completed change document(s) and starts the optional pre-route actions in `route-selector.md`.
- Prerequisite halts, failures, cancellations, and completed post-crystallization review-loop closes keep their own endings.

**Emission gate (on-demand crystallization)**

Before printing any change document, judge whether the idea is solid. The Readiness Statement is the one-line maturity judgment that the idea is solid enough to enter `Crystallize`; it is never emitted as a separate closing line and never advances a stage. If the idea crystallizes before such a reminder fires, omit the statement because entering `Crystallize` already conveys the action. This behavior applies to both the single-change and sliced protocols.

The full change document(s) are printed only inside the `Crystallize` stage, which `next-step` reaches after the agreed edge-case and implementation-details lists. On entry into `Crystallize`, follow the order `crystallization-protocol.md` sets: open decisions when any exist, then the slicing assessment (size and friction); then evaluate the crystallization language gate and only then print the document(s); the applicable stage-aware reminder remains actionable before stage 4.

**Explore tokens.** `next-step`, `resume-explore`, `poc-lane`, and `review-loop` are literal English tokens, never localized. One fires only when the turn is the bare token (optionally with trivial punctuation or a greeting) or when its action is the turn's dominant intent; containment, negation, deferral, quotation, or discussion of it never fires it.

**Staged progression advancement (`next-step`).** The progression advances only on the user's explicit request: the `next-step` token (**Explore tokens**), confirmation of the displayed list at a list stage (**List stages**), or `No, continue without a POC` at the POC go/no-go (`poc-entry.md`). Never advance on your own judgment that the idea is ready.

**Resume (`resume-explore` recognition).** A paused exploration (`instructions.md` rule 3) resumes only on the `resume-explore` token or a clear request to go back to the exploration (**Explore tokens**); the other explore tokens are ordinary text while it is paused. When a resume request arrives, Fetch? `@sai/commands/explore/steps/resume.md` and follow it.

**Material change.** Material-change detection runs before selector-response classification. When a response materially changes the explored idea, reset wins: clear the pending maturity or later selector response; emit one `sections` event that marks every later `agreed` section `open`, then `goto explore-change` (reason `correction`) unless the stage is already there; and emit no edge-case prompt, later selector, crystallization, or advancement automatically. The new idea waits for explicit intent under **Staged progression advancement**. An unchanged idea never starts a second review. The return out of the POC lane carries its own exception, in `poc-lane.md`.

**Sections and `goto`.** A stage's data is its **section**: `What`/`Why` (`explore-change`), the `E` list (`review-edge-cases`), and the `I` list (`implementation-details`). `node <sai-state-path> --help explore-idea@1` gives the `goto` form, its preconditions, and its rejections.

- **Agreed source.** A section is `agreed` only when its source holds it explicitly: the work issue, or a list the user wrote or confirmed during the current invocation (the confirmation of **List stages**). A list you proposed and the user never confirmed stays `open`, whatever its content. A section is skipped only because its data already exists in an agreed source; the data itself is never omitted.
- **Reason.** `user-request` when the user asked for the move; `correction` when you found the progression must go back, such as a wrong earlier agreement.
- **Rejected forward move.** `goto` to the returned `resume_at` and present that stage there; never stop with no way forward.
- **Deviation in an agreed section.** Mark only that section `open` (`{"sections": {"<stage>": {"state": "open"}}}`), show it with its evidence, and discuss only the new or conflicting items.
- **Closing report.** List the accepted moves (`run.moves` of both machines) in the closing report.
- A correction, rewind, or re-presented question runs in this conversation; no outcome asks the user to start a new invocation or to reset the store.

**Explore change stage (stage 1 — discovery ownership).** While the stage is `Explore change`, explore owns open discovery: ask the open questions that shape the idea. Once the idea is solid, apply **Approach comparison** before asking directly whether to move to `Review edge cases`. Before presenting the optional native selector of the maturity question, Fetch? `@sai/commands/explore/steps/stage-selectors.md` and follow it; the text question comes first and stays authoritative.

**Approach comparison.** Before the maturity question, weigh the viable approaches against the goal and constraints: several defensible ones with meaningful trade-offs are compared, a single one skips comparison, none means keep investigating. Ask first about an unstated priority that could change the recommendation.

- Present the recommendation and its grounded rationale first, then two or three alternatives with their trade-offs; never invent options or leave out a clearly superior one.
- While it is pending, offer no advancement and end with the pending question; a `next-step` meanwhile never accepts the recommendation. It closes when the user chooses an approach and no question about that choice remains; then ask the maturity question.
- A closed comparison, or an approach the user fixed, stays closed unless new information affects viability; for a refinement, explain only what changes.
- At crystallization, the chosen approach and its rationale go to `Decisions`, rejected alternatives to `Alternatives considered`, accepted trade-offs to `Trade-offs accepted`.

**POC trigger (close of stage 1).** Judge once whether the idea warrants a disposable POC: an experiment that **discriminates between competing candidates**, never a proof that one approach works. It fires only when candidates compete: an integration with a third party, service, or API the project has not used before (no existing wrapper or proven usage) whose documentation leaves the needed pattern undemonstrated (competing **strategies**), or a bug whose cause is unestablished (competing **root-cause theories**). It never fires for product or UX uncertainty, nor when no discriminating observable can be formulated. Name the specific gap or observed behavior; a hunch is not a trigger. When it fires, or the user asks for `poc-lane` at stages 2–4 (**Explore tokens**), Fetch? `@sai/commands/explore/steps/poc-entry.md` and follow it.

**List stages (`Review edge cases` and `Implementation details`).** Present each list under **Display and question** in `sai/commands/explore/list-writing.md` and evaluate the answer by its dominant intent:

- Clear agreement, in any language, or a bare `next-step` confirms the latest complete displayed list: once **Presentation currency** passes, emit `next-step`.
- A revision, even paired with `next-step`, updates and renumbers the list, keeps the stage open, and re-asks.
- An ambiguous answer stays discussion: clarify and re-ask.
- An empty `E` list is displayed as `- None` and closes with `next-step`, asking nothing. An empty `I` list is proposed as `- None` and waits for confirmation like any list, because an unreviewed close skips implementation thinking; a confirmed `- None` is a valid `**Implementation Details**` value.

**Presentation currency.** Before a confirmation or `next-step` agrees a list, check in the conversation that the latest complete displayed list, with its current identifiers, incorporates every semantic change agreed since it was shown (a change to an item's behavior or boundary, not its style) and carried the complete notice of **Display and question**. Otherwise, show the complete revised list through the same review, display, and question sequence and wait for another confirmation: the earlier answer neither confirms nor advances. An explanation that changes no item's meaning leaves the presentation current. An empty `E` list is exempt.

**Rationale ownership (crystallization fields).** Explore owns trade-offs and WHY. Record the agreed trade-offs in the document's `Decisions` and `Trade-offs accepted` sections, and the agreed WHY in the document's `Problem` and `Scope` sections.

**Step fetches.** A step file already loaded in this chat is followed from context, not fetched again; the stage machine's `next.hint` text never decides a fetch.
