## Purpose

Define the language-selection gate used when `sai-explore` crystallizes a handoff.

## Requirements

### Requirement: Localize selector question and descriptions while retaining English titles

The crystallization language gate SHALL render the native route-picker context, question, and option descriptions in the user's language. The fixed route labels MUST remain exactly `Direct build`, `Plan`, and `Parar`. The literals `review-loop` and `/sai-plan` SHALL remain verbatim English. The separate Direct Build continuation question remains a native picker with localized surrounding text and stable `yes` and `no` values. A typed route name outside the native picker SHALL not select a route.

#### Scenario: Localized selector presentation preserves stable literals

- **WHEN** the native route picker is rendered for a user-selected language
- **THEN** the context, question, and descriptions use that language while the fixed route labels, route identities, and command literals remain unchanged

#### Scenario: Preserved-English list carries exactly three literals

- **WHEN** the preserved-English literal list is read
- **THEN** it SHALL name `review-loop` and `/sai-plan` as the surviving command literals, and SHALL not name a localized route label

### Requirement: Scope limited to sai-explore crystallization

The crystallization language gate SHALL apply only within `sai-explore`. No other `sai-*` command's behavior SHALL change. The gate SHALL fire only on entry into the `Crystallize` stage, after the slicing assessment, and SHALL be evaluated before any `Ready to Propose` block is printed. A `crystallize` token or a natural-language crystallization request SHALL NOT be a defined trigger. Free-form exploration, idea debate, and readiness-signal turns that do not print a block SHALL NOT trigger the gate.

#### Scenario: explicit crystallize request evaluates the gate

- **WHEN** a `sai-explore` turn enters the `Crystallize` stage
- **THEN** the agent evaluates the crystallization language gate before printing any `Ready to Propose` block

#### Scenario: inline-proposal request also fires the gate

- **WHEN** the user asks to create a proposal or run `/sai-1-spec` inline during `sai-explore` outside the `Crystallize` stage
- **THEN** no inline proposal path exists, the request has no prescribed response, and the gate fires only when the progression enters `Crystallize`

#### Scenario: exploration does not trigger the gate

- **WHEN** a `sai-explore` turn explores or debates the idea without entering the `Crystallize` stage
- **THEN** the agent does not ask the language question and prints no `Ready to Propose` block

#### Scenario: other sai commands are unaffected

- **WHEN** any `sai-*` command other than `sai-explore` runs
- **THEN** its behavior is unchanged and no crystallization language gate question is asked

### Requirement: English input skips the gate

When the crystallize turn's dominant natural language is English and no explicit statement or `explore.readyToProposeLanguage` setting answered the gate, the agent SHALL NOT ask the language question and SHALL print the `Ready to Propose` block(s) directly in English.

#### Scenario: English user gets no question

- **WHEN** the progression enters the `Crystallize` stage while the user writes in English and no project setting answers the gate
- **THEN** the agent prints the block(s) in English without asking which language to use

### Requirement: Non-English input gates crystallization on a language choice

When the crystallize turn's dominant input language is not English, the agent SHALL ask a single question offering exactly two options — `English` and the user's current language — and SHALL NOT emit any `Ready to Propose` block until the user answers.

#### Scenario: non-English user is asked before any block

- **WHEN** the progression enters the `Crystallize` stage while the user writes in a language other than English
- **THEN** the agent asks one 2-option question and prints no `Ready to Propose` block in that turn until the user responds

#### Scenario: chosen language governs the block prose

- **WHEN** the user answers the gate question by selecting one of the two offered languages
- **THEN** the agent prints the block(s) with their free-text prose in the selected language

### Requirement: Input language determination

The agent SHALL treat the **dominant natural language** of the crystallize turn as the user's current language when deciding whether to fire the gate. Incidental code-switching, transliteration, or embedded technical terms SHALL NOT by themselves change the determined language. When the dominant language cannot be determined with reasonable confidence, the agent SHALL NOT ask the gate question and SHALL fall back to the `sai/policies/remember.md` policy.

#### Scenario: mixed-in technical terms do not flip the language

- **WHEN** the crystallize request is dominantly non-English but contains embedded English technical terms (e.g. "crystaliza el bloque, please")
- **THEN** the agent treats the turn as non-English and fires the gate

#### Scenario: unclear dominant language falls back to default policy

- **WHEN** the dominant natural language of the crystallize request cannot be determined with reasonable confidence
- **THEN** the agent does not ask the gate question and proceeds under the `remember.md` policy

### Requirement: Gate question presentation

The gate SHALL present exactly two options. The question prompt and the non-English option label SHALL be rendered in the user's current language. The option representing English SHALL be emitted **first**, SHALL keep the literal word `English` verbatim, and SHALL carry a `Recommended` marker appended alongside that literal word (e.g. `English (Recommended)`).

#### Scenario: English option is first, recommended, and verbatim

- **WHEN** the gate question is shown to a user writing in a non-English language
- **THEN** the question prompt and the current-language option are expressed in that language
- **AND** the English option appears first, labelled with the literal word `English` plus the `Recommended` marker

### Requirement: Translation scoping — prose translated, scaffolding English

When a non-English language is chosen, the chosen language SHALL govern the block's free-text prose, the native route-picker context, question, option descriptions, and post-Manual handoff prose. The bold field labels, kebab-case Change name value, command literals `/sai-1-spec` and `/sai-2-design`, standing-path literal `review-loop`, and fixed route names SHALL remain English scaffolding. The gate SHALL not alter any OpenSpec artifact file's format or content. Agreed E/I statements SHALL continue to render in the chosen language with identifiers and order preserved, while `- None` markers remain unchanged.

#### Scenario: mixed-language block on a non-English choice

- **WHEN** the user selects a non-English language at the gate and the crystallization flow emits its block and native route picker
- **THEN** the block free-text prose, picker context, option descriptions, and post-Manual handoff are rendered in that language while the English scaffolding and route names remain unchanged

#### Scenario: no artifact file is altered

- **WHEN** the gate resolves to any language
- **THEN** no OpenSpec artifact file's format or content is changed by the gate

#### Scenario: agreed E and I lists follow the chosen language

- **WHEN** a Ready to Propose block is emitted in the chosen language with agreed E/I statements
- **THEN** every E1-En and I1-In statement is rendered in that language with identifiers and order preserved while scaffolding and `- None` markers stay in English

### Requirement: Gate persistence tracks the crystallized idea

The gate SHALL fire once per crystallized idea (or slice set). The agent SHALL track the current crystallized idea/slice set in-conversation. WHEN a materially new idea is crystallized, the agent SHALL re-ask the gate before printing its block(s). WHEN the user re-crystallizes the same idea, the agent SHALL reuse the previously chosen language and SHALL NOT re-ask. Persistence is behavioral; the choice and the tracked target SHALL NOT be written to a file or config. The `explore.readyToProposeLanguage` setting in `.sai/settings.jsonc` SHALL be read-only input to the gate, and an answer to the normal question SHALL stay in the conversation.

#### Scenario: re-crystallizing the same idea reuses the language

- **WHEN** the user has chosen a crystallization language for an idea and later re-crystallizes the same idea
- **THEN** the agent reuses the previously chosen language and does not re-ask the gate question

#### Scenario: a materially new idea re-asks the gate

- **WHEN** the user crystallizes an idea materially different from the one most recently crystallized
- **THEN** the agent re-asks the gate question before printing the new block(s)

#### Scenario: the normal answer is not written to the settings

- **WHEN** the user answers the normal gate question
- **THEN** the answer stays in the conversation and `.sai/settings.jsonc` is not written

### Requirement: Decline or non-committal answer falls back to remember.md

If the user declines to answer or responds non-committally, the agent SHALL fall back to the existing `sai/policies/remember.md` language policy for the block's free-text prose.

#### Scenario: non-committal answer uses the default policy

- **WHEN** the user declines the gate question or answers non-committally
- **THEN** the agent proceeds under the `remember.md` policy for the block's prose

### Requirement: Sliced crystallization fires the gate once for the whole set

When crystallization is sliced into multiple `Ready to Propose` blocks, the gate SHALL fire once for the whole slice set, and the chosen language SHALL apply to the free-text prose of every emitted block. Per-slice scaffolding SHALL remain in English. The chosen language SHALL additionally apply to the E/I statements of every emitted block in the set.

#### Scenario: one gate governs every slice block

- **WHEN** the progression enters the `Crystallize` stage and resolves to a sliced set of `Ready to Propose` blocks in a non-English language
- **THEN** the agent asks the gate question once for the whole set
- **AND** applies the chosen language to the free-text prose of every emitted block while keeping each block's scaffolding in English

#### Scenario: every slice block carries translated E and I lists

- **WHEN** a sliced crystallization emits multiple Ready to Propose blocks in the chosen language
- **THEN** each block renders its E/I statements in that language with identifiers and order preserved while each block scaffolding stays English

### Requirement: Localize selector controls

The native route picker context, question, and option descriptions SHALL follow the crystallization language selection, while `review-loop` and `/sai-plan` MUST remain English. The fixed route labels SHALL remain English. The separate Direct Build continuation picker remains native and localized under its own question contract.

#### Scenario: non-English crystallization reaches selector presentation

- **WHEN** a non-English crystallization reaches native route-picker presentation
- **THEN** picker context and descriptions are localized and required command literals and fixed route labels remain unchanged

### Requirement: Request Additional Notes label stays English scaffolding

Under the crystallization language gate, the `**Request Additional Notes**` bold field label SHALL remain in English as scaffolding, like the other bold field labels, regardless of the chosen language.

#### Scenario: Label is not localized

- **WHEN** a non-English crystallization language is chosen and the emitted block carries Request Additional Notes content
- **THEN** the `**Request Additional Notes**` label is rendered in English

### Requirement: Out of scope Implementation Details label stays English scaffolding

Under the crystallization language gate, the `**Out of scope Implementation Details**` bold field label SHALL remain in English as scaffolding, like the other bold field labels, regardless of the chosen language. The agreed `I` statements listed under it SHALL follow the same translation rule as those under `**Implementation Details**`.

#### Scenario: Label is not localized

- **WHEN** a non-English crystallization language is chosen and a block is emitted
- **THEN** the `**Out of scope Implementation Details**` label is rendered in English while its `I` statements render in the chosen language with identifiers and order preserved

### Requirement: A block derived from an external source keeps the source's language

The first level of the crystallization language gate SHALL be the source language: a block derived from an external source, such as an issue seeded by the issue intake whose sections all stayed agreed with the source `issue`, SHALL keep the source's language, SHALL ask no language question, and SHALL translate nothing, so the issue's `E`/`I` statements and prose reach the block as written. `explore.readyToProposeLanguage` SHALL NOT apply to such a block: when it returns a `value`, the agent SHALL print exactly one line stating that the setting does not apply and the block keeps the issue's language, instead of the `Project setting` line. The project-setting and English levels and the gate's question SHALL NOT run for such a block.

#### Scenario: Shortcut block keeps the issue language

- **WHEN** an issue written in Spanish, with every section seeded agreed from the issue, reaches `Crystallize` in an English conversation
- **THEN** the block is emitted in Spanish with no language question and no translation

#### Scenario: Project setting does not apply on the shortcut

- **WHEN** `explore.readyToProposeLanguage` is set and the block derives from an issue whose sections all stayed agreed with the source `issue`
- **THEN** the agent prints one line stating that the setting does not apply and the block keeps the issue's language

### Requirement: Project setting answers the crystallization language gate before the English skip

At the project-setting level of the crystallization language gate, reached when neither the source language nor an explicit statement answers and always before the English skip, the agent SHALL run `node <tool-path> get explore.readyToProposeLanguage --json --cwd <project-root>`, resolving `project-settings.js` through the tool-resolution policy. The agent SHALL resolve the language in this order: the source language of a block derived from an external source when it applies, then the user's explicit statement of a language for this run, then the returned `value`, then the gate's normal question. No fast-track level SHALL exist. A returned `value` SHALL answer the gate in every conversation language, English included. When the setting answers, the agent SHALL print `Project setting explore.readyToProposeLanguage: <value>` once before the block and SHALL ask no question. A non-zero exit, unparseable output, or `value: null` SHALL count as an absent setting: the agent SHALL print the tool's warnings, or one line naming the failure, and SHALL continue at the next level. The gate SHALL only read the setting.

#### Scenario: Setting answers a non-English crystallization
- **WHEN** `explore.readyToProposeLanguage` is `Español` and the user crystallizes in another language without stating a language
- **THEN** the agent prints `Project setting explore.readyToProposeLanguage: Español` once and emits the block in Español without asking

#### Scenario: Setting applies in an English conversation
- **WHEN** `explore.readyToProposeLanguage` is `Español` and the user crystallizes in English
- **THEN** the agent emits the block in Español and asks no question

#### Scenario: Explicit statement wins over the setting
- **WHEN** the user states a language for this run and `explore.readyToProposeLanguage` names a different language
- **THEN** the agent uses the stated language and prints no setting notice

#### Scenario: Unavailable setting falls through
- **WHEN** the settings tool exits non-zero or returns `value: null`
- **THEN** the agent prints the warnings or one failure line and continues with the English skip or the normal question

### Requirement: Specs, Depends on, and Backlog origin scaffolding stays English
Under the crystallization language gate, the `**Depends on**`, `**Backlog origin**`, and `**Specs**` bold field labels SHALL remain English scaffolding regardless of the chosen language. The `**Depends on**` values (change names and `None`), the `**Backlog origin**` URL, and the literal `none` with its em dash in the `**Specs**` line SHALL also stay English and verbatim; only the reason of the `**Specs**` line is free-text prose and SHALL follow the chosen language.

#### Scenario: Fixed literals stay English in a non-English block
- **WHEN** a non-English crystallization language is chosen and the emitted block carries `**Depends on**`, `**Backlog origin**`, and `**Specs**: none — <reason>` lines
- **THEN** the labels, the `**Depends on**` values, the `**Backlog origin**` URL, and the literal `none` with its em dash are rendered in English and verbatim, and only the Specs reason is rendered in the chosen language

### Requirement: Explore origin scaffolding stays English

Under the crystallization language gate, the `**Explore origin**` bold field label and its value SHALL remain English scaffolding and verbatim, regardless of the chosen language.

#### Scenario: a translated block keeps the Explore origin line verbatim
- **WHEN** a non-English crystallization language is chosen and the emitted block carries `**Explore origin**: opencode ses_a`
- **THEN** that line is rendered in English and verbatim
