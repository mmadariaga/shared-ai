# explore-chat-language Specification

## Purpose
TBD - created by archiving change project-behavior-settings. Update Purpose after archive.

## Requirements

### Requirement: Explore adopts the chat language setting

The `/sai-explore` load in `sai/commands/explore/body.md` SHALL, after `sai-state spawn` (which carries its resets), fetch `sai/policies/chat-language.md`, read `explore.chatPublicLanguage` with the project settings `get` CLI, and apply that policy's chat language rule. When the CLI returns a `value`, the command SHALL adopt it as if the user had written "let's talk in <value>" before any idea or change is discussed: all explanatory chat text of that invocation SHALL use that language from the first message after the load, writing in another language SHALL NOT change it, and only an explicit user request for another language SHALL replace it for the rest of the invocation. Reasoning SHALL stay English, and fixed literals (STOP notices, halt messages, picker labels), the `Ready to Propose` block, and every artifact SHALL be unaffected. A non-zero exit, unparseable output, or `value: null` SHALL count as an absent setting: the command SHALL print the tool's warnings, or one line naming the failure, and continue without a language instruction. The explore command card SHALL keep its read and its point after `sai-state spawn`; the rule itself SHALL live in `sai/policies/chat-language.md`, `sai/policies/public-chat.md` § Chat language SHALL keep only a one-paragraph pointer to it with no fetch, and the `token-efficient-languages` contract SHALL keep its text.

#### Scenario: Setting fixes the chat language
- **WHEN** `explore.chatPublicLanguage` is `Español` and the user writes in English after the load
- **THEN** the explanatory chat text of the invocation stays in Spanish

#### Scenario: Explicit request replaces the setting
- **WHEN** the setting is `Español` and the user explicitly asks to talk in English
- **THEN** the chat uses English for the rest of the invocation

#### Scenario: Absent setting keeps today's behavior
- **WHEN** the `get` CLI returns `value: null` or fails
- **THEN** the command prints the warnings or one failure line and follows the language the user writes in

#### Scenario: Literals and artifacts are unaffected
- **WHEN** the setting has a value
- **THEN** STOP notices, halt messages, picker labels, the `Ready to Propose` block, and artifacts keep their own languages and text

### Requirement: Unnumbered commands adopt the chat language setting

Each of the thirteen unnumbered `sai-*` commands (`sai-explore`, `sai-plan`, `sai-build`, `sai-deep-review`, `sai-direct-build`, `sai-merge`, `sai-commit`, `sai-archive`, `sai-backfill`, `sai-status`, `sai-retrospective`, `sai-retire-docs`, and `sai-worktree`) SHALL load `sai/policies/chat-language.md` and read `explore.chatPublicLanguage` once per invocation, before its first explanatory message, and SHALL write its explanatory chat text in the resolved chat language. When the setting is absent, `null`, or unreadable, the command SHALL use the language the user writes in. Only an explicit user request for another language SHALL replace the setting, for the rest of that invocation; the next invocation SHALL read the setting again. The numbered segments and routes that an outer command follows in the same session SHALL inherit the resolved chat language, a requested language included, and SHALL NOT read the setting again; a routed worker SHALL NOT load `sai/policies/chat-language.md` and SHALL take the language from the `Chat language:` line of its task message. Fixed literals, protocol-pinned picker labels and values, identifiers, paths, code, tool output printed verbatim, and persistent artifacts SHALL be unaffected.

#### Scenario: Unnumbered command reads the setting once
- **WHEN** an unnumbered command starts an invocation with `explore.chatPublicLanguage` set to a value
- **THEN** the command reads the setting once before its first explanatory message and writes its explanatory chat text in that value

#### Scenario: Numbered command ignores the setting
- **WHEN** a numbered command such as `/sai-1-spec` is invoked directly with the setting set
- **THEN** the command reads no setting and writes in the user's language

#### Scenario: Segment inherits the chat language
- **WHEN** an unnumbered command runs a numbered segment in the same session
- **THEN** the segment uses the outer command's chat language for its questions and for any report the outer command prints

#### Scenario: Requested language carries into later segments
- **WHEN** the setting is `Español` and the user explicitly asks for English during `/sai-build` before segment 2 starts
- **THEN** segment 2 uses English without reading the setting, and the next invocation reads the setting again

#### Scenario: Worker receives the chat language line
- **WHEN** a coordinator holds a resolved chat language and dispatches a worker
- **THEN** the task message carries the line `Chat language: <value>` followed by the instruction line, and the worker writes its user-facing `question`, `message`, and `summary` fields in that language
