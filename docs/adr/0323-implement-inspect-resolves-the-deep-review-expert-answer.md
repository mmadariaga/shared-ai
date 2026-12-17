# ADR 0323: `implement-inspect` resolves the deep-review expert answer

<!-- adr-index: refs 0253 -->

## Status

Accepted. Refines ADR 0253 on where the resolution runs, not on what it resolves; ADR 0253 stays unedited.

## Context

`sai-state implement-inspect` resolved the answers of `/sai-build` (flag, recorded answer on a retry, project setting) and refused answer flags for `/sai-deep-review` ("Deep Review resolves its own answers"). The deep-review card resolved its expert answer in prose from the same three sources, reading `expert.deepReview` with a separate settings call.

## Decision

`implement-inspect --caller deep-review` accepts `--expert <no|auto|ask>` and resolves the answer as it does for Build: the flag, else the recorded `expert_answer` on a retry, else the `expert.deepReview` setting. It returns `answers.expert` with its source (and setting key), the settings warnings and notices, the flag replacement, and `expert` in `questions` when no source answered. `--publication` stays refused for Deep Review. The card prints the warnings and notices once, names the source, and asks the expert question only when the verdict lists it; `--unattended` keeps its own default (`auto`, and an `ask` applied as `auto`). Build's resolution and outputs are unchanged.

## Alternatives Considered

- Keep the prose resolution in the card: the same three-source walk Build already delegates, with a fourth tool call at Start.

## Consequences

Start runs `invocation.js deep-review`, one `implement-inspect`, and the question round: the separate settings call goes. The answer is still resolved once, after ownership clears and before the first write.

## Provenance

Change `deep-review-prompt-standard`, decision "DR.3 — `implement-inspect` resolves the deep-review expert answer".
