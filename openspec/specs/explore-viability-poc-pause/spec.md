# explore-viability-poc-pause Specification

## Purpose
TBD

## Requirements

### Requirement: The viability POC lane is an independently loadable step

The POC lane SHALL be stated in exactly one step file, `sai/commands/explore/steps/poc-lane.md`, which owns the lane from candidate agreement onward: the `C1..Cn` agreement stop, the pinned Direct Build `--no-specs` execution, the reversible isolation, the verdict, and the verdict menu. The trigger — the two motives, the no-fire test, and the go/no-go ask — SHALL be stated once in `sai/commands/explore/steps/common.md` and SHALL NOT be restated or re-litigated in the lane file, which SHALL NOT restate the late-entry gate either. `sai/commands/explore/steps/crystallization-protocol.md` SHALL own no part of the lane: it SHALL NOT trigger it, SHALL NOT resume a suspended one, and SHALL ask nothing about it; its single exception SHALL be user-authored, an explicit POC request during the `Crystallize` stage that leaves crystallization for the lane under the `common.md` late-entry gate. The lane file SHALL be follow-loaded through `next.follow` and SHALL NOT be reached by a nested `Fetch @` directive. The lane SHALL NOT be a slice of the crystallized set, SHALL NOT appear as a route step, and SHALL NOT renumber friction or skeleton slices. While the lane is the current stage, the pre-crystallization closure SHALL be satisfied by the lane's own pending stop and no stage-aware reminder SHALL be appended. The lane SHALL behave identically whichever entry intent brought it there: the same candidate agreement, the same pinned profile, the same verdict vocabulary, the same verdict menu, and the same return into `Review edge cases`.

#### Scenario: the pause is entered through the lane step

- **WHEN** the user accepts the go/no-go at the close of the `Explore change` stage
- **THEN** the `poc-lane` intent is emitted and the lane is entered through the returned `next.follow` at `poc-lane.md`, with no pause at crystallization and no feature block withheld

#### Scenario: the lane file is the single source of the lane text

- **WHEN** the crystallization protocol is read
- **THEN** it contains no go/no-go option label, no verdict menu entry, no `poc-lane` or `poc-lane-late` intent emit, and no `Fetch` directive naming `poc-lane.md`, while `poc-lane.md` contains the candidate agreement stop, the execution, the verdict, and the verdict menu

#### Scenario: crystallization points at the shared gate instead of restating it

- **WHEN** the crystallization protocol describes what happens if the user asks for a POC during the `Crystallize` stage
- **THEN** it names the `common.md` late-entry gate as the owner and restates neither the intent emit nor the recognition rules

### Requirement: The POC trigger is evaluated at the close of stage 1

`sai-explore` SHALL judge exactly once, before the progression leaves the `Explore change` stage, whether the idea warrants a disposable POC, and that trigger SHALL be stated in exactly one place, `sai/commands/explore/steps/common.md`. A POC is an experiment that discriminates between competing candidates, so the trigger SHALL fire only when competing candidates exist, on either of two motives: **technical viability**, when the technical or integration approach is unproven because the idea depends on a third party, service, or API the project has not integrated and the available documentation, examples, or prior art do not demonstrate the required integration pattern, in which case the candidates are the competing strategies; or **bug diagnosis**, when the idea fixes a bug whose cause is not established and several root-cause theories compete to explain the observed behavior, in which case the candidates are those theories. The trigger SHALL NOT fire for product or UX uncertainty, and SHALL NOT fire when mutually exclusive candidates with a discriminating observable cannot be formulated. When it fires, `sai-explore` SHALL present a go/no-go through the harness-native picker with exactly two options in this order: `Yes, run a POC before continuing`, which emits the `poc-lane` intent to `explore-idea@1` and follows the returned `next.follow`; and `No, continue without a POC`, which emits `next-step` to `explore-idea@1` and continues the progression to `Review edge cases` with the technical risk accepted. Declining SHALL close the automatic prompt for that idea and SHALL NOT close the lane itself: the axis SHALL NOT be re-evaluated and SHALL NOT be raised again for that idea on `sai-explore`'s own initiative, while the user's explicit late entry from stages 2 through 4 SHALL remain available.

#### Scenario: an unproven integration fires the viability motive

- **WHEN** the idea depends on a third party the project has not integrated and the available documentation does not demonstrate the required integration pattern
- **THEN** the go/no-go is presented at the close of `Explore change` with `Yes, run a POC before continuing` and `No, continue without a POC` in that order

#### Scenario: competing root-cause theories fire the diagnosis motive

- **WHEN** the idea fixes a bug whose cause is not established and several root-cause theories compete to explain the observed behavior
- **THEN** the same go/no-go is presented at the close of `Explore change` with the theories as the candidates

#### Scenario: product uncertainty never fires the trigger

- **WHEN** the uncertainty concerns product demand, UX preference, or whether users want the proposed behavior
- **THEN** the trigger does not fire and the progression continues to `Review edge cases` without a POC

#### Scenario: no discriminating observable means no POC

- **WHEN** mutually exclusive candidates with a discriminating observable cannot be formulated for the idea
- **THEN** the axis does not fire, no POC runs, and the progression continues to `Review edge cases`

#### Scenario: declining the go/no-go is final for that idea

- **WHEN** the user selects `No, continue without a POC`
- **THEN** `next-step` is emitted, the progression continues to `Review edge cases` with the technical risk accepted, and the automatic prompt is closed for that idea: the axis is never re-evaluated and the question is never raised again at any later stage transition, leaving only the user's own explicit late request as a way into the lane

### Requirement: The candidate list is agreed before the POC runs

Before running the POC, `sai-explore` SHALL propose the competing candidates as a numbered list `C1` through `Cn`, each one plain sentence naming what would be observed if that candidate were the right one, and SHALL ask one plain conversational question in the ambient conversation language asking whether the list captures the competing candidates or needs adjustment. A candidate SHALL be a strategy to prove under the viability motive or a root-cause theory to rule out under the diagnosis motive, and a single lane run MAY mix both kinds when both motives fired on the same idea, always as one POC and never one POC per motive. The answer SHALL be evaluated by dominant semantic intent with the same mechanics as the `E1..En` gate: clear confirmation or a bare `next-step` turn with a non-empty list records the ordered list as agreed and runs the POC in the same turn; a disagreement, removal, addition, or material revision — including a same-turn revision paired with `next-step` — updates and renumbers the list, keeps the stop open, and re-asks without running the POC; an ambiguous answer stays discussion. The agreed list SHALL stay in the conversation: no event records it in `explore-idea@1`, and the agreement SHALL NOT advance the stage. The stop SHALL NOT use a native yes/no picker and SHALL NOT require a fixed agreement phrase.

#### Scenario: confirmation runs the POC in the same turn

- **WHEN** the user confirms the proposed `C1..Cn` list or sends a bare `next-step` against a non-empty list
- **THEN** the ordered list is agreed in the conversation, with no event recording it and no stage advance, and the POC runs in that same turn

#### Scenario: a revision keeps the stop open

- **WHEN** the user adds, removes, or materially changes a candidate, including in the same turn as `next-step`
- **THEN** the list is updated and renumbered, the question is re-asked, and no POC runs

#### Scenario: both motives share one candidate list

- **WHEN** both the viability and the diagnosis motive fired on the same idea
- **THEN** one candidate list mixing strategies and theories is agreed and one POC runs for it

### Requirement: The POC verdict names the winning agreed candidate or none

The POC verdict SHALL be exactly `<Cn> wins` or `none`, where `<Cn>` is one of the agreed candidates. It SHALL NOT be a judgment of the POC's code quality and SHALL NOT name a candidate outside the agreed list: a cause or strategy the POC reveals that was not on the list SHALL make the verdict `none`. `sai-explore` SHALL report the verdict with the concrete observation that produced it and then take exactly one of two branches. On `<Cn> wins` it SHALL present a harness-native picker with exactly two options in order — `Continue with <Cn>`, which emits `next-step` to `explore-idea@1` and advances to `Review edge cases` carrying the proven change when the winner was a strategy or the proposed fix for the confirmed root cause when the winner was a theory; and `Stay here`, which does not advance, does not discard the idea, and runs no crystallization. On `none` it SHALL present no advancement option, SHALL stop the lane, SHALL report what was learned including any cause or strategy outside the agreed candidates, and SHALL wait for instructions with no auto-advance, no progression reset, and no crystallization.

#### Scenario: a winning candidate carries the concrete change into stage 2

- **WHEN** the POC confirms an agreed candidate and the user selects `Continue with <Cn>`
- **THEN** the progression advances to `Review edge cases` with the proven change or the proposed fix on the table

#### Scenario: an unlisted cause makes the verdict none

- **WHEN** the POC reveals a cause or strategy that was not among the agreed candidates
- **THEN** the verdict is `none` rather than a new winner

#### Scenario: a none verdict waits for instructions

- **WHEN** the verdict is `none`
- **THEN** the lane stops, reports what was learned, and presents no advancement option, with no auto-advance, no reset, and no crystallization

### Requirement: The POC runs in reversible isolation and is discarded when the lane closes

Before the POC runs, `sai-explore` SHALL create the POC isolation as the coordinator: a dedicated sibling worktree on an exclusive branch, created through `worktree.js create <repo>.poc-<idea-slug>`, which yields the worktree `<repo>.poc-<idea-slug>` on the branch `poc-<idea-slug>`. `sai-explore` SHALL record the `path` and `branch` that the tool's JSON output returns, SHALL keep those recorded values in the conversation only and never in the `sai-state` store or a repository file, and SHALL treat them as the only targets of a later destruction. The worktree SHALL start from the user's current committed `HEAD`, and `sai-explore` SHALL tell the user before the POC runs that uncommitted changes in the user's checkout are not carried into the POC. The POC SHALL run only under the recorded path, which the Direct Build `--no-specs` envelope carries as the implementer's work root. A `create` refusal (`directory-exists`, `branch-exists`, `invalid-branch`, `git-refused`) SHALL stop the lane before the POC runs, SHALL be reported with the tool's reason, and SHALL ask no destroy question; an existing branch SHALL NEVER be reused as the POC branch.

At every lane exit — `Continue with <Cn>`, a `none` verdict, an execution failure, a cancellation, or a discard of the idea from inside the lane — once the POC isolation exists, `sai-explore` SHALL ask whether to destroy the POC through the harness-native picker with exactly two options in this order: `Destroy the POC` and `Keep the POC`, naming the recorded path and branch in the question context. `Stay here` SHALL keep the lane open and SHALL ask nothing. On `Continue with <Cn>` the question SHALL be answered before the progression advances to `Review edge cases`. When a POC run is interrupted mid-turn, the question SHALL be asked on the next turn of the lane; no automatic or deferred cleanup of a POC left on disk SHALL exist. The verdict and the lessons learned SHALL stay in the conversation whatever the answer is.

On `Destroy the POC`, `sai-explore` SHALL run one `worktree.js destroy <path> --branch <branch> --json` call with the recorded path and branch and report its result. The tool SHALL confirm through its inventory that a registered worktree has exactly that path and branch, removing nothing and reporting the mismatch otherwise; it SHALL then remove the worktree and delete the branch with `--force`, in that order, forcing past the uncommitted-changes and unmerged-branch safeguards on the recorded targets alone, and SHALL stop at the first failure. A partial cleanup SHALL report what was removed, what remains, and the exact command that finishes it by hand, with no automatic retry. On `Keep the POC`, `sai-explore` SHALL keep the worktree and the branch and SHALL report their exact path and branch name.

Only the verdict SHALL survive the lane. The POC code SHALL be discarded only by a confirmed destruction of the POC isolation and SHALL NOT be discarded by deletion of the user's working tree, by `git reset --hard` on the user's branch, or by removing files the user owns. Because the lane never modifies the user's checkout, its branch, or its uncommitted changes, the size and integration-point friction judgments at the `Crystallize` stage SHALL evaluate the original repository and never one carrying throwaway POC code. The `--no-specs` profile's prohibition on mutating git commands SHALL bind the dispatched implementer only and SHALL NOT bind the lane's own isolation, which `sai-explore` creates and, on the user's confirmation, destroys as the coordinator under the POC isolation exception of the Explore read-only rule.

#### Scenario: the isolation is abandoned, not deleted

- **WHEN** the POC lane closes after an execution
- **THEN** the user's checkout, its branch, and its uncommitted changes are unchanged, no deletion of the user's working tree occurs, and the POC code is removed only if the user confirms `Destroy the POC`

#### Scenario: stage 4 judges the original repository

- **WHEN** the slicing assessment runs after a POC has been taken for the idea
- **THEN** the size and friction judgments evaluate the repository as it was before the POC

#### Scenario: the no-mutating-git prohibition binds the implementer, not the isolation

- **WHEN** the POC lane creates or destroys its worktree and branch while the `--no-specs` profile forbids the dispatched implementer from running mutating git commands
- **THEN** the isolation is still created and, on the user's confirmation, destroyed by `sai-explore` as coordinator, because the prohibition binds the implementer only

#### Scenario: the isolation is a sibling worktree on an exclusive branch

- **WHEN** the POC is about to run
- **THEN** `sai-explore` creates the sibling worktree `<repo>.poc-<idea-slug>` on the branch `poc-<idea-slug>` from committed `HEAD`, records the returned path and branch, tells the user that uncommitted changes are not carried over, and runs the POC only under that path

#### Scenario: a create refusal stops the lane without a destroy question

- **WHEN** `worktree.js create` refuses, for example because the branch already exists
- **THEN** the POC does not run, the lane reports the tool's reason, no destroy question is asked, and the existing branch is not reused

#### Scenario: every lane exit asks the destroy question

- **WHEN** the lane ends by `Continue with <Cn>`, a `none` verdict, an execution failure, a cancellation, or a discard of the idea after the POC isolation was created
- **THEN** the picker offers `Destroy the POC` and `Keep the POC` in that order, naming the recorded path and branch, and on `Continue with <Cn>` it is answered before the progression advances to `Review edge cases`

#### Scenario: staying in the lane asks nothing

- **WHEN** the user selects `Stay here` after a winning verdict
- **THEN** the lane stays open and no destroy question is asked

#### Scenario: a confirmed destruction removes the worktree and the branch

- **WHEN** the user selects `Destroy the POC` and the inventory shows a registered worktree with the recorded path and branch
- **THEN** `sai-explore` runs `worktree.js destroy <path> --branch <branch> --json`, which removes the worktree and then deletes the branch

#### Scenario: a target mismatch removes nothing

- **WHEN** the user selects `Destroy the POC` and no registered worktree matches the recorded path and branch
- **THEN** nothing is removed and the mismatch is reported

#### Scenario: a declined destruction keeps and reports the POC

- **WHEN** the user selects `Keep the POC`
- **THEN** the worktree and the branch remain and their exact path and branch name are reported

#### Scenario: a partial cleanup is reported without retry

- **WHEN** the worktree removal succeeds but the branch deletion fails, or the worktree removal fails
- **THEN** `sai-explore` reports what was removed, what remains, and the exact command that finishes the cleanup by hand, skips the branch deletion after a failed worktree removal, and retries nothing automatically

#### Scenario: an interrupted run asks on the next lane turn

- **WHEN** a POC run is interrupted mid-turn after the isolation was created
- **THEN** the destroy question is asked on the next turn of the lane, and no automatic cleanup runs if the chat never resumes

### Requirement: The POC lane can be entered explicitly from stages 2 through 4

`sai-explore` SHALL accept an explicit user request for a POC at the `Review edge cases`, `Implementation details`, and `Crystallize` stages and SHALL enter the lane from wherever the progression currently sits. The gate SHALL be stated in exactly one place, `sai/commands/explore/steps/common.md`, and SHALL be recognized by the same bare-token or dominant-intent machinery that recognizes `next-step`: the literal token `poc-lane`, or a turn whose dominant intent is asking to run a POC before continuing. Mere containment of the string, and a turn that negates, defers, quotes, or discusses it, SHALL NOT enter the lane. When the gate fires, `sai-explore` SHALL emit `{"intent":"poc-lane-late"}` to `explore-idea@1` and SHALL follow the returned `next.follow` at `poc-lane.md`, which owns the candidate agreement, the execution, the verdict, and the verdict menu exactly as it does for a stage-1 entry. A late entry SHALL carry no trigger re-evaluation and no go/no-go, SHALL be available whether or not the stage-1 trigger fired and whether or not its go/no-go was declined, and SHALL close into `Review edge cases` whichever stage it was entered from. Nothing SHALL enter the lane automatically after stage 1, and `sai-explore` SHALL NEVER request the lane on the user's behalf.

The late entry SHALL be a detour, not a reset: it SHALL NOT skip, weaken, or re-open an already agreed `E1..En` or `I1..In` list. When the progression re-enters a stage whose list is already agreed, the agreement SHALL stand — the stage SHALL emit no new list, SHALL run no second review or confirmation question, and SHALL be left by ordinary `next-step` advancement. Only a genuine material change authored by the user SHALL reset the progression and its agreed lists.

#### Scenario: a late request enters the lane from a later stage

- **WHEN** the user explicitly asks for a POC at `Review edge cases`, `Implementation details`, or `Crystallize`
- **THEN** the `poc-lane-late` intent is emitted, the lane is entered through the returned `next.follow` at `poc-lane.md`, and the candidate agreement runs with no go/no-go and no trigger re-evaluation

#### Scenario: a declined go/no-go does not close the door

- **WHEN** the user declined the stage-1 go/no-go and later explicitly asks for a POC at stage 2, 3, or 4
- **THEN** the lane is entered on that explicit request, with the uncertainty axis never re-evaluated and the question never re-asked on `sai-explore`'s own initiative

#### Scenario: an agreed list survives the detour

- **WHEN** the lane is entered late from `Implementation details` and later closes into `Review edge cases` whose `E1..En` list is already agreed
- **THEN** the agreed list stands unchanged, the stage emits no new list and no second confirmation question, and the progression is left by ordinary `next-step` advancement

#### Scenario: a request at Crystallize emits no block

- **WHEN** the user explicitly asks for a POC while the `Crystallize` stage is running
- **THEN** the crystallization sequence is left with no `Ready to Propose` block emitted, the progression returns to `Review edge cases` when the lane closes, and crystallization is re-entered later only through ordinary advancement

#### Scenario: containment and non-advancing uses do not enter the lane

- **WHEN** a turn at stage 2, 3, or 4 merely contains the token, or negates, defers, quotes, or discusses a POC
- **THEN** the lane is not entered and the progression stays at its current stage
