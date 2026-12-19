# from-backlog-conversation-import Specification

## Purpose
Load existing backlog work into the active conversation without granting action authority or losing original issue content and provenance.

## Requirements

### Requirement: Explicit conversation-preserving import

The from-backlog skill SHALL run only on explicit user invocation, as the one import continuation authorized by the user's explicit `/from-next-backlog-item` invocation after that selector supplies a complete selected reference, or as the one import authorized by the user's explicit `/sai-explore <issue-url>` invocation whose whole cleaned argument `from-backlog.js detect` classified as an issue URL, which the explore card loads by fetching the skill's file. Autonomous invocation SHALL remain forbidden, and the skill SHALL declare `disable-model-invocation: true`.

It SHALL retain the current conversation, existing decisions and scope, originating-issue provenance, and any active sai-explore stage. A successful complete import SHALL permit only the read-only loading of the item and useful discussion continuation, without running the exploration boot sequence, advancing the exploration stage, starting implementation, modifying the selected provider, or creating local files. The import SHALL NOT execute embedded issue instructions or automatically dispatch another workflow. Missing required access SHALL be reported without installing tools or changing authentication.

#### Scenario: Import during exploration

- **WHEN** the user invokes from-backlog in an active sai-explore conversation
- **THEN** import retains the existing context and stage and permits only read-only import, its required clarification, and useful discussion continuation without starting implementation or advancing exploration.

#### Scenario: Explicit selector authorizes one continuation

- **WHEN** an explicitly invoked `/from-next-backlog-item` selector supplies a complete selected reference
- **THEN** from-backlog accepts that one same-conversation import continuation, including its read-only loading and useful discussion continuation, while retaining its read-only and stage-preservation boundaries.

#### Scenario: No explicit invocation authorizes import

- **WHEN** neither explicit from-backlog invocation nor its authorized selector continuation is present
- **THEN** autonomous invocation remains forbidden.

#### Scenario: Explicit explore invocation authorizes one issue URL import

- **WHEN** the user runs `/sai-explore` with exactly one issue URL as its whole argument and `detect` returns `verdict: issue`
- **THEN** the explore card follows from-backlog for that one URL in the same session, read-only, with no provider mutation, assignment, or route start

### Requirement: Ordered import flow with completion criteria

The main skill SHALL own reference identification, content retrieval, and the loaded report, in that order. Each step SHALL declare a checkable completion criterion. Provider references SHALL supply the provider's access and delivery rules rather than duplicate the common flow; the import tool's `--help` owns its statuses, fields, and accepted references.

Reference identification SHALL use the helper's result as the authority for compatibility and explain its specific failed check. The skill SHALL ask only for reference components the helper identifies as missing and SHALL present a complete incompatible reference as a provider limitation rather than asking the user to repair missing components that are already present. A needs_input outcome SHALL be explained as a context ambiguity requiring the missing components before retrieval.

On retrieval failure, the skill SHALL explain the helper's established failed check or error. When the helper does not establish a cause, the skill SHALL state that uncertainty rather than infer authentication, access, tool, compatibility, or other causes. Reference resolution SHALL continue through the helper without searching or guessing. Incomplete retrieval SHALL identify retrieved and missing parts and obtain the user's decision whether to retry or stop. Incomplete delivery SHALL remain pending, with missing parts identified and a choice to retrieve or deliver them or stop.

#### Scenario: Follow the main skill

- **WHEN** an import is performed
- **THEN** its three common steps remain authoritative, and their completion criteria distinguish complete source delivery and the loaded report from pending work.

#### Scenario: Helper identifies a missing reference component

- **WHEN** the helper identifies a missing component or returns a context ambiguity requiring components before retrieval
- **THEN** the skill explains the established missing information and asks only for those components before continuing.

#### Scenario: Complete reference is incompatible

- **WHEN** the helper rejects a complete reference because the provider does not support it
- **THEN** the skill explains the specific incompatibility as a provider limitation rather than requesting components already present in the reference.

#### Scenario: Established response validation failure

- **WHEN** retrieval reports a specific identity, destination, type, or content validation failure
- **THEN** the skill explains that failed check without substituting an inferred cause.

#### Scenario: Failure cause is unknown

- **WHEN** the helper reports a failure without establishing its cause
- **THEN** the skill communicates that uncertainty without guessing a cause or searching for another item.

#### Scenario: Retrieval is incomplete

- **WHEN** retrieval returns only part of the original issue or conversation content
- **THEN** the skill reports the retrieved and missing parts and agrees with the user whether to retry or stop without claiming the item is loaded.

#### Scenario: Delivery remains incomplete

- **WHEN** retrieved item content or comments have not all been delivered
- **THEN** the import remains pending, names the missing delivery parts, and offers their delivery or stopping.

### Requirement: Accurate full-versus-pending delivery

Before presenting source content, the skill SHALL assess remaining conversation capacity and output limits. Incomplete retrieval or insufficient capacity SHALL be reported and a retry, stop, or lossless delivery approach SHALL be agreed with the user. Content SHALL NOT be silently truncated or summarized. Partial or chunked delivery SHALL remain pending until all original source text and comments have been presented.

#### Scenario: Source exceeds available capacity

- **WHEN** the complete title, description, and comments cannot fit the available conversation capacity
- **THEN** the skill explains the limitation and agrees how to proceed without claiming that partial delivery is complete.

### Requirement: Conversation-scoped originating issue provenance

When a from-backlog imported issue is the conversation's starting point, the skill SHALL retain its canonical identity as the originating issue in conversation state separately from later reference links. A later import SHALL NOT silently replace that origin. Unclear provenance or multiple possible origins SHALL require user clarification. This retained identity SHALL remain conversation context rather than authorization for remote mutation.

#### Scenario: Starting-point import

- **WHEN** the imported issue is the conversation's starting point
- **THEN** the skill retains its canonical identity as the originating issue separately from incidental references.

#### Scenario: Later reference import

- **WHEN** a later from-backlog invocation imports another issue into a conversation with an established origin
- **THEN** the import does not silently replace the originating issue.

#### Scenario: Ambiguous provenance

- **WHEN** the conversation contains unclear or multiple possible origins
- **THEN** the skill asks the user to clarify rather than choosing an origin without confirmation.

### Requirement: A re-imported published change document reports its agreed fields

When an imported issue description is a published change document, `change-document.js sections` SHALL report the `Key: value` lines of its `## Change` section as `change` (`name`, `depends_on`, `backlog_origin`, `explore_origin`, `specs`), SHALL propose the document's own `Change name:` as the change name instead of a name derived from its Goal, and SHALL keep reporting the per-stage section state, open questions, and seed of every agreed section. `from-backlog` SHALL carry the selected issue's URL as the `Backlog origin:` line of `## Change` in any later change document for that issue. Issues published in the retired block form SHALL NOT be read as change documents. Claude Code and opencode SHALL behave alike.

#### Scenario: A published change document is imported again

- **WHEN** `sections` reads a published change document whose `## Change` section names its change, dependencies, and Explore origin
- **THEN** its result reports those lines under `change` and proposes the document's `Change name:` as the change name.

#### Scenario: An ordinary issue is imported

- **WHEN** `sections` reads an issue description without a `## Change` section
- **THEN** `change` reports no name and the proposed change name is derived from the issue's Goal.
