# crystallization-close Specification

## Purpose
TBD - created by archiving change fix-crystallization-close-selector. Update Purpose after archive.

## Requirements

### Requirement: Crystallization-close emission guarantee on every crystallization path

The crystallization-close SHALL invoke the shared close exactly once for the complete change document set of a single-change turn or a sliced-feature turn. The close SHALL handle the stage panel. It SHALL then write each composed change document, exactly as it will be displayed and in display order, to its own file in a private `subagent-reports.js open` directory, run `change-document.js check-set` once with every document file in display order, the verdicts file of each judged document, and `--cwd <project-root>`, as the single pre-emit check of the set (structure, set rules, hygiene judgment, and reference precheck), and only after it passes send the set through exactly one document emit (`sai-state emit <id> explore-slice@1 --document-file <path> [--verdicts-file <path>] [--document-file <path> ...]`), preparing the files with the harness-native file-write tool so that no document content passes through a shell command. The emit validates the set, extracts each document's `Change name:` line in dependency order, and records the ordered inventory before any document is displayed. The close SHALL complete when that emit succeeds in the `waiting` state, and after a valid emit it SHALL print no document: the expert checkpoint prints the stored documents when it completes. When no slice is active, the successful emit SHALL return the route-selector pointer, which SHALL run the expert checkpoint and present the route picker only after the checkpoint has printed the documents. The close SHALL not emit a route intent, create a route entry, or dispatch a worker until a valid picker answer arrives in a later turn. No inline-refusal path exists outside this close: every change document is registered through it.

#### Scenario: Single crystallization emits selector after recommendation

- **WHEN** a single-change crystallization turn composes its complete change document
- **THEN** it invokes one shared close, records the extracted name through the file-form document emit without printing the document, follows the returned pointer to the expert checkpoint, and presents no route work before a later valid picker answer

#### Scenario: Invalid dependencies reject the whole set

- **WHEN** a composed set repeats a `Change name:`, or a `Depends on:` line names a change outside the set or forms a cycle
- **THEN** the document emit rejects the whole set, nothing is stored, and no document is printed as recorded

#### Scenario: One check-set call per round precedes the emit

- **WHEN** a crystallization turn closes its composed set
- **THEN** it runs one `change-document.js check-set` call over every document with `--cwd`, acts on its judgment and `references`, runs `check-set` again after any correction, and only then sends the document emit and follows the returned pointer without printing the documents

### Requirement: Only native-picker selector counts with fixed English titles

After a successful close checkpoint, the route selector SHALL present one native picker with the fixed labels `Direct build`, `Plan`, and `Parar`, in that order, and their stable identities SHALL be `direct-build`, `plan`, and `stop`. A plain-text route guide, typed route name, cancelled picker, absent response, `Other` or free-text answer, or ambiguous response SHALL not select a route.

#### Scenario: Plain-text list does not satisfy selector

- **WHEN** the selector is reached after a successful checkpoint and the picker is presented without a returned answer
- **THEN** the route remains pending, the inventory is preserved, and no route intent or dispatch occurs

### Requirement: Language gate and fast-track never exempt selector

The crystallization language gate SHALL not exempt the route picker, fast-track SHALL not exempt or auto-select it, and neither path SHALL create a route before a later explicit picker reply.

#### Scenario: Fast-track still asks selector

- **WHEN** fast-track is active at a crystallization close and the native picker has been presented
- **THEN** the close retains route choice pending and no route is auto-selected

### Requirement: Missing-selector re-emission uses current chat set only

A selector presentation after a missing, cancelled, invalid, or deferred response SHALL use only the current crystallized set of `explore-slice@1`, SHALL not reuse an earlier route answer, SHALL carry no prior handoff, and SHALL not dispatch a stale change.

#### Scenario: Re-emission reuses current set without recommendation

- **WHEN** the selector is reached again after a route result or invalid picker response
- **THEN** it presents a fresh picker for the current first pending slice without reusing the prior answer or dispatching a stale change

### Requirement: Same-turn block guard blocks premature selector

The crystallization close SHALL invoke no route selector when no complete change document set was validated by a document emit in the same turn. When a valid document set exists, the close SHALL expose the selector only after the document emit records the inventory, and the selector SHALL present no backlog or route question before the expert checkpoint completes and prints the documents. Route interpretation and dispatch SHALL require a later valid picker answer.

#### Scenario: Close without same-turn block emits no selector

- **WHEN** a prior or current turn reaches the close without a same-turn document set validated by the document emit
- **THEN** no route selector, route intent, or dispatch is emitted

### Requirement: Language-gate continuation resumes at block emission

The crystallization close SHALL resume at Ready to Propose block emission after a language-gate answer and SHALL not jump directly to route interpretation. It SHALL auto-select no route. A `--fast-track` token passed to `/sai-explore` SHALL skip neither the language question nor any other step.

#### Scenario: Gate answer leads to block emission

- **WHEN** the user answers the crystallization language gate
- **THEN** the flow emits the Ready to Propose block next, records its inventory, and presents no route intent before a later picker answer

### Requirement: Premature selector discard with single-selector correction

The crystallization close SHALL discard a premature selector from a prior turn that carried no block and SHALL carry no selection from it. The correction turn SHALL emit the block plus the shared close plus a single native picker in block-then-picker order with no handoff and no recommendation before selection, and the user SHALL select again from the crystallized set of `explore-slice@1`.

#### Scenario: Correction after premature selector

- **WHEN** a prior turn emitted a selector without a block
- **THEN** the correction turn discards that selection and emits one block plus close plus one picker for re-selection in block-then-picker order

### Requirement: Crystallization close ends at block emission with cleared TODO

The shared close SHALL compose the blocks inside the block emit and SHALL NOT print them before it; a printed final `---` SHALL never complete the close by itself. It SHALL create and clear no panel entries. It SHALL record the inventory through exactly one block emit, never through a hand-composed `recordedList`. After a valid emit it SHALL print no block and SHALL follow the returned pointer, which is the selector pointer when no active slice remains. Presenting the picker SHALL not resolve route-choice; the route remains pending until a later valid picker answer.

#### Scenario: Single crystallization stops after block with empty panel

- **WHEN** a crystallization turn composes its block ending at `---`
- **THEN** the turn creates and clears no panel entries, records the inventory through the block emit, prints no block after it, follows the returned pointer, and starts no route before the later picker answer

### Requirement: Crystallization protocol carries zero selector references

The crystallization protocol SHALL own block emission, stage-panel handling, ordered inventory recording, and the close checkpoint. It SHALL not interpret a picker answer, emit a route intent, create a route entry, or dispatch a worker. After a successful inventory result it SHALL follow the returned `next.follow`; when that pointer names the route selector, the selector SHALL present the native picker and wait for the later answer. The route-selector step SHALL remain the owner of picker interpretation and route selection.

#### Scenario: Crystallization file holds no selector language

- **WHEN** the crystallization protocol file is inspected after the change
- **THEN** it contains the shared close and pointer-follow behavior while route interpretation and dispatch remain outside the protocol

### Requirement: Same-turn close preserves exclusion paths without fusion

The shared close SHALL preserve the uncertainty POC pause without fusing it with the native route picker. No inline-refusal path exists: no block is printed without the block emit. A declared panel-tool unavailability SHALL use the prescribed degradation and continue to the block emit. Any other panel error SHALL be reported in one line, and the close SHALL also continue to the block emit, because the panel is presentation only. After a successful block emit, the normal selector pointer may present the picker. Validation failures, delivery failures, store failures, and step-load failures SHALL keep the stop behavior: no picker and no route.

#### Scenario: Exclusion path keeps current behavior

- **WHEN** a crystallization turn follows the uncertainty POC pause, hits a panel error of any kind, or hits a validation, store, or step-load failure
- **THEN** the uncertainty pause keeps its existing path, a panel error continues to the block emit before normal picker presentation, and the other failures start no picker or route

### Requirement: Pre-selector checkpoint blocks selector until ordered close completes

The shared close SHALL not expose the route selector until two things hold, in order: the stage TODO has been handled; and the block emit has validated the complete set and succeeded without an `error` or `rejected` result, entering `waiting`. On an inactive slice, the successful result SHALL return the selector pointer for picker presentation. A later valid picker answer SHALL cause `route-choice` activation. A different successful pointer SHALL be followed according to its `next.follow`. An emit error, rejection, or follow-load failure SHALL stop the close and, except for a delivery failure, SHALL print the document set.

#### Scenario: Selector waits for ordered close state

- **WHEN** a crystallization turn reaches the shared close with its block set composed
- **THEN** the turn records the ordered inventory through the block emit, exposes the selector pointer, and keeps route activation pending until a later valid picker answer

#### Scenario: Machine enforces block-first order

- **WHEN** a Plan or Direct Build intent reaches `explore-slice@1` with no complete inventory or before picker answer activation
- **THEN** the machine rejects it with the applicable closed rejection and no route starts

#### Scenario: Inventory failure blocks route choice

- **WHEN** the block emit returns an error or rejection, or its returned step cannot be loaded
- **THEN** the close prints the document set (except on a delivery failure), waits for instructions, and presents no route selector or picker

### Requirement: Single shared checkpoint runs once after last separator

The checkpoint SHALL run once for the complete set, on the single and sliced paths alike, through one block emit that carries every block. It SHALL never run once per block. The set SHALL be validated as a whole: when any block fails, no name SHALL be recorded. The checkpoint SHALL record the complete ordered set and, after success, follow the actual pointer so the selector may run the expert checkpoint, which prints the blocks when it completes. It SHALL not select or dispatch a route in the block-emission turn.

#### Scenario: Sliced path uses one checkpoint after last block

- **WHEN** a sliced crystallization turn composes several blocks ending at separators
- **THEN** one block emit carries the whole set and records the inventory once in display order, the blocks print together and in order when the expert checkpoint completes, and no route work starts before a later picker answer

### Requirement: Checkpoint preserves exclusion and failure behavior

No inline-refusal path bypasses the checkpoint with an immediate handoff. When the stage panel tool is unavailable, it SHALL record exactly `> Panel rendering unavailable; continuing without task-panel updates.`, disable further panel calls for the chat, and continue to the block emit. Any other panel error SHALL be reported in one line, and the close SHALL continue. These SHALL stop the close before picker presentation: validation failures, delivery failures, state-store failures, other emit errors or rejections, and returned-step load failures. Fast-track SHALL neither skip the checkpoint nor auto-select the route.

#### Scenario: Failure and fast-track keep checkpoint guarantees

- **WHEN** the close hits a panel error, a validation, delivery, or store failure, or a step-load failure, or runs under fast-track
- **THEN** a panel error continues to the block emit, the other failures keep picker presentation or route selection from starting, and fast-track preserves the checkpoint without auto-selection

### Requirement: Shared close single-source lives in crystallization protocol

`sai/commands/explore/steps/crystallization-protocol.md` SHALL hold the sole full statement of the shared crystallization-turn close (the `check-set` check, the document emit, and the route follow of the returned pointer, in that order), including its failure handling and fast-track behavior. `sai/commands/explore/instructions.md`, `steps/common.md`, and `steps/route-selector.md` SHALL reference that sequence without contradicting its order. After a successful block emit, `route-selector.md` SHALL run the pending expert checkpoint, whose completion prints the blocks, before it presents a backlog or route question, and it SHALL not duplicate the close procedure. A later valid picker answer SHALL be required before any route intent or dispatch.

#### Scenario: Close sequence resolves from protocol

- **WHEN** the block set is composed
- **THEN** the protocol's single-source sequence governs the ordered close and exposes the selector picker only after the block emit succeeds and the expert checkpoint has printed the blocks, and the selector consumes the later picker answer without repeating the close

### Requirement: Block validation failures retry within a bounded limit and show only confirmed hygiene violations

When the pre-emit `change-document.js check-set` returns `ok` false, or a document that is not dispatchable for a structural or hygiene reason, the close SHALL not emit and the machine SHALL stay untouched. For a structural failure the close SHALL correct the cited documents, rewrite their files, and run `check-set` again without showing anything to the user, with at most two retries. For pending flagged lines (a document's `judgment.pending` in the `check-set` output) the close SHALL judge them per `sai/policies/block-hygiene-judgment.md`, write the verdicts file with each `line` counted in the document file, and pass it beside its document to `check-set` and then to the document emit. For a confirmed hygiene violation the close SHALL show each violation's clause, line number, and evidence, recompose the line, and check the set again within the same retry limit, asking the user only when the correction would change an agreed `E` or `I` item or the scope. When the retries are exhausted, the close SHALL show each violation with its document index, line, and problem, print no document, open no picker, and wait for instructions. A delivery failure (`reason: "DOCUMENT_READ_FAILED"`, `reason: "EVENT_UNPARSEABLE"`, or an emit usage error) SHALL use the stage-machine corrective retry, whose counter of two is separate from the validation counter, rewriting the files when needed, and SHALL stop the same way when it is exhausted. When the transfer directory cannot be opened or a file cannot be written, the close SHALL stop at once and show the error, with no stdin fallback. Any other emit error or rejection SHALL follow the stage-machine error or acknowledgement path: print the document set, stop the close, and open no picker.

#### Scenario: Invalid set is corrected silently

- **WHEN** the `check-set` validation rejects a document set and a corrected set within two retries validates
- **THEN** the user sees only the final printed documents and the picker, and the inventory records the names from the corrected set

#### Scenario: Exhausted validation retries stop without blocks

- **WHEN** the third validation of a set still reports it not dispatchable
- **THEN** the close shows the violations by document index, line, and problem, prints no document, and opens no picker

#### Scenario: Delivery failure keeps its own counter

- **WHEN** a document emit returns `reason: "DOCUMENT_READ_FAILED"` after a validation retry was already used
- **THEN** the corrective retry runs with its own counter of two, independent of the validation retries

#### Scenario: Confirmed hygiene violation is shown

- **WHEN** the judgment confirms that a flagged line requests a forbidden action
- **THEN** nothing is recorded, the clause, line number, and evidence are shown, and the close recomposes the line and checks the set again before the emit
