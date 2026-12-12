# Native stage selectors

Each selector follows its text question, which stays and stays authoritative; it never replaces it or turns it into an agreement picker. Present it through the harness-native picker per the "Closed-choice prompts" rule in `sai/policies/remember.md` (`AskUserQuestion` on Claude Code, `question` on opencode); labels follow the conversation language with the same meaning and order.

**Maturity selector** (after the maturity question): `review-edge-cases` (Spanish `Revisar edge cases`), `keep-iterating` (`Seguir iterando`), free text. `review-edge-cases` advances as `next-step` into the edge-case stage, which waits for its own agreement; `keep-iterating` or free text stays in discussion. A turn already recognized as advancement is served by advancing, never answered with the maturity question or this selector.

**Later selector** (after the implementation-details question): `next-step` (`Ir al siguiente step`), `discuss-ideas-feedback` (`Discutir ideas / dar feedback`), free text. `next-step` is exactly the `next-step` token; discussion or free text stays in discussion and never agrees a list or advances.
