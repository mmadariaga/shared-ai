# explore-stage-choice-selectors Specification

## Purpose

Define native selectors that supplement `sai-explore`'s existing maturity, edge-case, and implementation-detail questions without weakening explicit progression, agreement, reset, localization, or overview-language rules.

## Requirements

### Requirement: Native selectors supplement the existing text questions

After the existing maturity question, `sai-explore` SHALL present a maturity selector, through the harness-native picker per the "Closed-choice prompts" rule in `sai/policies/remember.md` (`AskUserQuestion` on Claude Code, `question` on opencode). The selector SHALL be defined in `sai/commands/explore/steps/stage-selectors.md`, with no capability or response contract of its own. The existing maturity, edge-case, and implementation-detail questions SHALL remain text questions, SHALL be emitted with their existing context and wording rules, and SHALL remain authoritative; a selector SHALL NOT replace, shorten, or convert any of those questions into a native agreement picker. The edge-case and implementation-detail questions SHALL NOT be followed by any native selector.

#### Scenario: maturity selector follows the existing question

- **WHEN** the existing maturity question has been presented for an active idea
- **THEN** the maturity selector is presented after that text question
- **AND** the existing maturity question remains present and unchanged

#### Scenario: later selector follows both existing list questions

- **WHEN** the existing edge-case and implementation-detail questions have been processed in order
- **THEN** no native selector is presented after those text questions
- **AND** both text questions remain the only prompts that advance their list stages

### Requirement: The maturity selector offers localized review or iteration choices

The maturity selector SHALL offer, in this order, a choice equivalent to `Revisar edge cases`, a choice equivalent to `Seguir iterando`, and a free-text path. In a Spanish conversation, the labels SHALL be `Revisar edge cases` and `Seguir iterando`; in every other conversation, the labels and selector prose SHALL be translated to the conversation language while retaining the same meanings and order. The selector SHALL be conversation-only and SHALL not itself agree to any edge-case list. A turn recognized by **Staged progression advancement**, including an explicit request to review edge cases, SHALL never be answered with the maturity question or this selector: the turn SHALL be served by advancing, and a pending approach comparison SHALL neither block that recognition nor reopen the offer; a decline SHALL keep the stage at `Explore change`.

#### Scenario: Spanish maturity selector has the required options

- **WHEN** the conversation language is Spanish and the maturity selector is shown
- **THEN** it offers `Revisar edge cases`, `Seguir iterando`, and free text in that order

#### Scenario: selector language follows the conversation

- **WHEN** the conversation language is not Spanish
- **THEN** the maturity selector's question, labels, and surrounding prose follow that conversation language
- **AND** the option meanings and order remain equivalent to review-edge-cases, keep-iterating, and free text

#### Scenario: staged progression turn never receives the maturity offer

- **WHEN** a turn is recognized by staged progression advancement, including an explicit request to review edge cases
- **THEN** the turn is served by advancing and neither the maturity question nor the maturity selector is presented
- **AND** a pending approach comparison neither blocks that recognition nor reopens the offer

#### Scenario: a decline keeps the stage at Explore change

- **WHEN** the user declines the maturity offer on a turn that is not served by advancement
- **THEN** the stage stays at `Explore change`

### Requirement: Reviewing edge cases exits ask mode and waits for explicit advancement

Selecting the maturity choice equivalent to `Revisar edge cases` SHALL exit ask mode and enter the existing edge-case prompt for the current idea. It SHALL not auto-agree to the proposed list, auto-run implementation details, crystallize, or advance beyond the existing edge-case question. After the edge-case prompt has been handled, ask mode SHALL resume only at the next explicit `next-step` request or semantic list confirmation; the selector response and the edge-case discussion alone SHALL NOT resume it or advance the progression. Selecting the maturity choice equivalent to `Seguir iterando`, or submitting free text through the maturity selector, SHALL remain in ask mode and SHALL not advance the progression automatically.

#### Scenario: review choice enters edge-case prompting

- **WHEN** the user selects `Revisar edge cases` from the maturity selector
- **THEN** ask mode ends for that interaction and the existing edge-case prompt is presented
- **AND** the edge-case list remains subject to the existing semantic agreement gate
- **AND** no implementation-detail or crystallization work starts automatically

#### Scenario: edge-case discussion waits for the next explicit advancement

- **WHEN** the edge-case prompt has been handled after the user selected the review choice
- **THEN** the staged flow does not advance or resume ask mode automatically
- **AND** only the next explicit `next-step` or semantic list confirmation resumes the staged ask-mode flow

#### Scenario: maturity iteration and free text do not advance

- **WHEN** the user selects the iteration choice or submits free text through the maturity selector
- **THEN** `sai-explore` remains in ask mode
- **AND** the current stage, edge-case agreement, and implementation-detail agreement remain unchanged

### Requirement: Material idea changes reset selector progression and agreed lists

When the explored idea materially changes into a new stable idea, `sai-explore` SHALL reset the selector and staged-progression state to `Explore change`, mark the previously agreed edge-case and implementation-detail sections `open`, clear any pending selector response, and begin a new active-uncrystallized lifecycle. The reset SHALL record it in `explore-idea@1` as one `sections` event that marks every later `agreed` section `open`, followed by a `goto` to `explore-change` with reason `correction` unless the stage is already there, and SHALL render no panel entry, and SHALL not start an edge-case review or advance the new idea without explicit user intent.

#### Scenario: material change clears prior selector state

- **WHEN** the current idea materially changes into a new stable idea after a selector was shown or a list was agreed
- **THEN** progression resets to `Explore change`
- **AND** prior selector state is cleared and both list sections are `open`
- **AND** the stage state in `explore-idea@1` holds only the new idea's progression

#### Scenario: reset does not auto-run review

- **WHEN** a material idea change resets progression
- **THEN** no edge-case question is shown solely because of the reset
- **AND** the new idea waits for an explicit `next-step`

### Requirement: Selector localization follows the conversation language

The selector question, option labels, and selector-adjacent prose SHALL follow the conversation language. The literal `next-step` token SHALL remain unchanged wherever the existing contract names that token. Selector interaction SHALL select or infer no language or generation decision beyond its own stage choice.

#### Scenario: selector prose is localized without translating the token

- **WHEN** a selector is presented in a non-English conversation
- **THEN** its question, labels, and surrounding prose use the conversation language
- **AND** any explicit reference to the advancement token remains the literal `next-step`

#### Scenario: selector flow carries no language decision

- **WHEN** the selector flow eventually emits a `Ready to Propose` block
- **THEN** the block carries no language decision taken from the maturity selector
- **AND** no generation authorization is inferred from the maturity selector
