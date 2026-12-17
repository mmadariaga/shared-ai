# ADR 0327: The deep-review expert stage follows the checkpoint card

<!-- adr-index: refs 0292, 0293 -->

## Status

Accepted. Refines ADR 0292 and ADR 0293 for `/sai-deep-review`; both stay unedited.

## Context

The `/sai-deep-review` expert stage fetched `build/expert-checkpoint.md` but overrode its product, its attribution, its empty-product rule, its temporary commit, and its failed-pass restore with an own procedure: an own `product.txt`, a `scope` with no claim that sent every `unknown` path back to the expert, and no rule for an empty product.

## Decision

The deep-review expert stage follows the checkpoint card's § Diff and paths (without **Review base**), § Workers, § Expert stage, § Expert procedures, and § Closing report, as `/sai-build` does, with three differences: the review stage does not run; the stage's temporary commit is `chore(deep-review): temporary commit of expert stage`; and when the stage closes it emits `expert_checkpoint` `done`. Deep Review keeps its own `ask` reconciliation (keep or undo the expert's changes) in place of the checkpoint's § Decision.

## Alternatives Considered

- Keep the own product and attribution: an equivalent product set with a stricter, divergent attribution and no empty-product rule.

## Consequences

An expert's unclaimed change outside the product is named in the closing report and left uncommitted instead of being sent back; a new production file beside a product file may be admitted; an empty product skips the stage with `expert_checkpoint` `skipped`.

## Provenance

Change `deep-review-prompt-standard`, decision "DR.18 — The expert stage follows the checkpoint card; three real differences stay".
