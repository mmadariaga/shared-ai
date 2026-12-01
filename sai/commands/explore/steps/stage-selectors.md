# Optional native stage selectors

Loaded with `Fetch?` at the maturity question of `common.md` (**Explore change stage**) and by `steps/implementation-details.md` for its later selector. `common.md` keeps the one-line rule that stage-navigation questions keep their plain text form; this file owns the optional capability, its response shapes, and what each selection does.

**Optional native stage selectors (additive, harness-neutral).** Native selectors supplement the existing text questions; they never replace, shorten, or convert those questions into agreement pickers. The active harness may expose this capability only when both `available: true` and `supportsFreeText: true`. A missing capability response, `available: false`, or `supportsFreeText: false` selects the unchanged text-only fallback and cannot advance the stage.

The shared capability and response shapes are conversation contracts, not harness-specific payloads:

`NativeStageSelectorCapability = { available: boolean, supportsFreeText: boolean, present(selector, orderedOptions) -> SelectorResponse }`

`SelectorResponse = { selector: maturity|later, kind: option|free-text, value: review-edge-cases|keep-iterating|next-step|discuss-ideas-feedback|null, text: string|null }`

For `kind: option`, `value` is the stable protocol value and `text` is `null`; for `kind: free-text`, `value` is `null` and `text` carries the user's response. A response is valid only for the selector that is currently pending. The optional capability is checked before presenting either selector, and the text-only path remains authoritative whenever the complete capability is unavailable.

After the unchanged existing maturity text question has been emitted, a supported capability may present one maturity selector in this order: a localized choice equivalent to review edge cases (`review-edge-cases`), a localized choice equivalent to keep iterating (`keep-iterating`), and the free-text path. Present it through the harness-native picker per the "Closed-choice prompts" rule in `sai/policies/remember.md` (`AskUserQuestion` on Claude Code, `question` on opencode). In a Spanish conversation the labels are `Revisar edge cases` and `Seguir iterando`; other labels and surrounding prose follow the conversation language while preserving the same meanings and order. The maturity selector remains conversation-only and never agrees an edge-case list. A turn recognized by **Staged progression advancement** in `common.md` — including an explicit request to review edge cases — is never answered with the maturity question or this selector: it is served by advancing, and a pending approach comparison neither blocks that recognition nor reopens the offer; a decline keeps the stage at `Explore change`.

Selecting `review-edge-cases` enters the existing edge-case writing prompt for the current idea, records `ask_mode: false` for that interaction, and waits there. It does not agree the proposed list, run implementation details, crystallize, or advance beyond that prompt. After the edge-case prompt is handled, the staged flow advances only on a later explicit `next-step` request or equivalent natural-language advancement. Selecting `keep-iterating` or submitting maturity-selector free text keeps `ask_mode: true`, preserves the current stage and agreed lists, and performs no automatic progression.
