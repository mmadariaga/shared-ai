# explore-route-close Specification

## Purpose
TBD - created by archiving change group-post-crystallization-question-rounds. Update Purpose after archive.

## Requirements

### Requirement: Round answers authorize only their own actions

A round SHALL collect every answer before it executes any action. Each answer SHALL authorize only its own action, and only an explicit answer SHALL authorize; a missing, cancelled, or ambiguous answer SHALL leave its action pending. A no-op answer recorded from the surrounding context SHALL resolve its question for the completion gate and SHALL authorize only its no-op; it SHALL NOT be an explicit answer and SHALL grant no other action. Cancelling the whole round SHALL leave all its actions pending. An edit or state change SHALL invalidate exactly the answers whose context changed, and completed actions SHALL keep their results and SHALL NOT be repeated during recovery. A backlog publish answer (`publish-continue` or `publish-stop`), a prior general grant, unattended mode, or `--fast-track` SHALL NOT count as publication approval. The one exception SHALL be a prepared `to-backlog` proposal that reports `auto_approve: true`, which the `publication.autoApprove` project setting grants and which needs no publication answer.

#### Scenario: Publication is cancelled but the branch is created

- **WHEN** round 2 returns cancel for the publication and the route round returns a valid route answer
- **THEN** Explore skips only the publication and prints the hand-off for that route, and names no branch

#### Scenario: The whole round is cancelled

- **WHEN** the user cancels the route round as a whole
- **THEN** every action of that round stays pending, no hand-off prints, and earlier backlog publication remains intact

#### Scenario: A recorded no-op answer resolves only its question

- **WHEN** the context recorded `skip-continue` for the backlog question
- **THEN** that answer resolves its question for the completion gate and authorizes only its no-op, and no publication or other action starts from it

### Requirement: Round 2 prepares through the skills and executes in dependency order

Round 2 SHALL run only when the backlog answer is `publish-continue` or `publish-stop` and the prepared `to-backlog` proposal does not report `auto_approve: true`; otherwise it SHALL NOT be presented. It SHALL ask only the publication approval. Before round 2, Explore SHALL prepare without publishing or creating anything by invoking the installed `to-backlog` skill to prepare the full publication proposal without publishing. Explore SHALL show the complete proposal and its confirmation question before the picker, except that a `to-backlog` proposal reporting `auto_approve: true` SHALL be shown without its confirmation question and no round 2 SHALL be presented. Explore SHALL NOT read `publication.autoApprove` itself. After round 2, whether or not it was presented, Explore SHALL execute the publication through a supplied answer bound to the prepared proposal, or, for a proposal reporting `auto_approve: true`, through `to-backlog` publishing it with its unchanged token unless the user asked in the conversation to review before publishing. Under `publish-stop`, the outcome of the publication step SHALL close the invocation. Explore SHALL assign nothing and SHALL name no branch in this sequence. An `edit` publication answer SHALL return to preparation and ask a full confirmation of the edited proposal in an extra interaction.

#### Scenario: Created issue names the branch

- **WHEN** round 2 confirms creating an issue for `publish-continue`
- **THEN** Explore publishes and transports the origin before asking the route question, naming no branch

#### Scenario: Publication edit keeps the base answer

- **WHEN** the publication answer is `edit`
- **THEN** Explore returns to preparation and asks a full confirmation of the edited proposal in an extra interaction, and no branch base is asked

#### Scenario: Branch base page stays within the picker cap

- **WHEN** the route picker is presented after round 2
- **THEN** it shows exactly the three route options and no branch base page

#### Scenario: Auto-approved proposal drops the publication question

- **WHEN** the prepared `to-backlog` proposal reports `auto_approve: true`
- **THEN** round 2 is not presented and the publication runs with the unchanged token

#### Scenario: Publish and stop asks no branch base

- **WHEN** the backlog answer is `publish-stop`
- **THEN** round 2 asks only the publication approval and no branch base question is asked

### Requirement: Round state is conversation-scoped

Round answers, authorizations, and completed action results SHALL live only in conversation state, scoped to the current crystallized set, and SHALL reset when a new crystallization replaces the set. A picker retry, Manual re-presentation, or later slice SHALL NOT repeat completed actions or re-ask answered rounds.

#### Scenario: Picker retry after completed rounds

- **WHEN** the route picker is presented again for the same crystallized set after rounds 1 and 2 completed
- **THEN** Explore asks only the route round and repeats no completed action

### Requirement: Shared round presentation policy

`sai/policies/question-rounds.md` SHALL be the single source for presenting several independent closed questions as one round, and `sai/commands/explore/steps/route-selector.md` SHALL reference it without restating it. On Claude Code a round SHALL be one `AskUserQuestion` call carrying every question, and a round with more than four questions SHALL take consecutive `AskUserQuestion` calls in the round's question order, which count as one round, with the round's answers collected only after the last call. On opencode it SHALL be one `question` call when the picker accepts several questions, and otherwise one call per question, consecutively and in the same order, which together form one round. No question's presentation SHALL wait on another answer in the same round. A conditional question SHALL be included when its condition can still hold before the round, its answer SHALL take effect only when the condition holds, and otherwise the answer SHALL be recorded as not applicable and authorize nothing.

#### Scenario: opencode picker takes one question per call
- **WHEN** a round is presented on opencode whose `question` picker accepts only one question per call
- **THEN** the round's questions are asked one call each, consecutively and in the same order, and count as one round

#### Scenario: Claude Code round with more than four questions
- **WHEN** a round with more than four questions is presented on Claude Code
- **THEN** it takes consecutive `AskUserQuestion` calls in the round's question order, which count as one round

### Requirement: Publish and stop close ends the invocation after the publication

When the backlog answer is `publish-stop`, `sai-explore` SHALL close the invocation after `to-backlog` finishes, whichever way it ends: published; the publication approval cancelled; ended without complete success after the unchanged `to-backlog` publication recovery; or skipped through the `skip` answer of the retry-or-skip question that missing or denied skill access raises. The `publish-stop` answer SHALL live in conversation state only, scoped to the current crystallized set, and SHALL NOT be stored in `explore-slice@1`. An `edit` answer to the publication approval SHALL keep the `publish-stop` decision: the edited proposal SHALL get its full confirmation, and the close SHALL apply once it is published. At the close Explore SHALL dispose its live explorers as `sai/policies/subagent-coordinator.md` § Dispose says, SHALL retire its main-session cache-warming chain as `sai/policies/cache-warming.md` § Retire at terminal output says, and SHALL then print, in the user's language, a terminal output that states the actual outcome.

After a complete publication with the target URL returned by `to-backlog`, the output SHALL print the issue link (the created or updated issue for a single change, or the parent and every child for a sliced set) and, for a new chat, `/sai-plan <url> (--unattended)` and `/sai-direct-build <url> (--unattended)`, each printed once and ending in the inert marker, with no recommendation mark. A pending origin write-back SHALL be reported without changing command eligibility. For a sliced set, both commands SHALL use the URL of the first pending child in inventory order and the close SHALL tell the user to repeat the chosen command in a new chat with each next child's own URL after finishing the previous slice.

Without a returned target URL, the output SHALL show any available links and cite no command, even if the idea came from an existing issue. After a cancelled approval or a skip after missing or denied skill access, the output SHALL state that no backlog item was published and cite no command. After a recovery that ended without complete success, or a sliced set that is only partly published, the output SHALL state the result `to-backlog` reported, including any published links, and SHALL cite no command.

The close SHALL emit no `explore-slice@1` intent, SHALL run no `sai-state close`, SHALL NOT present round 3, and SHALL emit no route intent. A later message in the same chat SHALL NOT present the route picker, and the close SHALL NOT ask for a new `/sai-explore` invocation. Claude Code and opencode SHALL follow the same close.

#### Scenario: Single change is published and the invocation stops

- **WHEN** the backlog answer is `publish-stop` and `to-backlog` publishes the issue of a single change and returns its URL
- **THEN** Explore prints the created or updated issue link, then `/sai-plan <url> (--unattended)` and `/sai-direct-build <url> (--unattended)` once each for a new chat, as the terminal output, presents no round 3 question, and emits no route intent

#### Scenario: Sliced set is published and the invocation stops

- **WHEN** the backlog answer is `publish-stop` and `to-backlog` fully publishes a sliced set and returns the first pending child's URL
- **THEN** the terminal output lists the parent issue link and the link of every child issue, and each of the two commands, printed once and ending in the marker, uses the URL of the first pending child with the instruction to repeat the chosen command per subsequent child in a new chat

#### Scenario: Publication returns no target URL

- **WHEN** the backlog answer is `publish-stop` and `to-backlog` publishes without returning the single issue's URL or, for a sliced set, the first pending child's URL
- **THEN** Explore reports the outcome and any available links and cites no command

#### Scenario: Approval is cancelled under publish and stop

- **WHEN** the backlog answer is `publish-stop` and the user cancels the publication approval
- **THEN** nothing is published and the terminal output states that no backlog item was published and cites no command

#### Scenario: Publication recovery ends without complete success

- **WHEN** the backlog answer is `publish-stop` and the `to-backlog` publication recovery ends with only part of a sliced set published
- **THEN** the terminal output lists the published part with its links, cites no command, and does not state that nothing was published

#### Scenario: Skill access is skipped under publish and stop

- **WHEN** the backlog answer is `publish-stop`, `to-backlog` skill access is missing or denied, and the user answers `skip` to the retry-or-skip question
- **THEN** the terminal output states that no backlog item was published and cites no command

#### Scenario: Edited proposal keeps the stop decision

- **WHEN** the backlog answer is `publish-stop` and the user answers `edit` to the publication approval
- **THEN** Explore asks a full confirmation of the edited proposal and closes the invocation once that proposal is published

#### Scenario: Later message presents no route picker

- **WHEN** the user sends another message in the same chat after the `publish-stop` close
- **THEN** Explore presents no route picker and emits no `explore-slice@1` intent

#### Scenario: Stop answer is not machine state

- **WHEN** the backlog answer is `publish-stop`
- **THEN** no `explore-slice@1` record holds the `publish-stop` answer and no `sai-state close` runs at the close

### Requirement: Post-crystallization close asks three conditional question rounds

After document display and the expert checkpoint, Explore SHALL resolve the backlog disposition first. `publish-stop` SHALL close without showing a route question. `publish-continue` SHALL complete publication and origin transport before the route picker, unless publication is skipped or cancelled. A failure SHALL block the picker until retried or explicitly stopped. Explore SHALL ask the route question separately and SHALL ask no Direct Build batch. The leave selector and the route-only retry after `Stay` SHALL remain separate interactions. `--fast-track` SHALL bypass no question on either harness.

`Sai-explore` SHALL keep the published state in conversation after a completed set publication and its origin transport, for the current invocation: the ordered change names of the set, the publication correspondence, and per document the `document_file` and `hash` actually published before origin transport. The published state SHALL outlive the crystallized set it describes: a new crystallization SHALL NOT reset it, only the next completed set publication SHALL replace it, and a compaction that loses it SHALL make the backlog question ask again rather than assume the comparison. Before the route question, when the context settled the backlog decision, Explore SHALL print one line in the user's language naming the settled decision and stating its recorded no-op answer; an explicit request to publish, made before the route answer, SHALL discard that recorded answer and present its question.

#### Scenario: Single change with backlog and branch accepted

- **WHEN** a single crystallized change is displayed and the user answers `publish-continue` to the backlog question and selects `Direct build`
- **THEN** the backlog publication approval runs as its own interaction, origin transport runs, and Explore prints the `/sai-direct-build` hand-off without presenting any further configuration batch

#### Scenario: No optional action accepted

- **WHEN** the user answers `skip-continue` to the backlog question and selects `Direct build`
- **THEN** Explore leaves out the publication approval, prints the `/sai-direct-build` hand-off, and presents no further configuration batch

#### Scenario: Round 3 carries only the route and its conditional questions

- **WHEN** the backlog answer permits continuation and publication is settled
- **THEN** the route question appears alone, without assignment, branch, base, publication, or continuation questions

#### Scenario: Round 3 carries the publication question in the first round of the set

- **WHEN** the user answers `publish-continue` and the prepared backlog proposal does not report `auto_approve: true`
- **THEN** the publication approval is asked separately after the proposal is shown and before route selection

#### Scenario: Publish and stop skips round 3

- **WHEN** the user answers `publish-stop` to the backlog question
- **THEN** Explore publishes and closes, and no route question, Direct Build batch, or route work follows

#### Scenario: Settled decisions notice names the recorded no-op answers

- **WHEN** the context settled the backlog decision as skip before the route question
- **THEN** Explore prints one line in the user's language naming the settled decision and its recorded no-op answer

#### Scenario: Published state outlives its crystallization until the next publication

- **WHEN** a set publication and its origin transport complete
- **THEN** Explore keeps the set's ordered change names, the publication correspondence, and each document's published `document_file` and `hash`, a later crystallization in the same invocation compares its backlog question against that state, only the next completed set publication replaces it, and a compaction that loses it asks the backlog question again
