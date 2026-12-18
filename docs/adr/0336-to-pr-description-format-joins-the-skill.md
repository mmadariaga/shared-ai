# ADR 0336: The `/to-pr` description format joins the skill; the ratings overflow is a conditional file

<!-- adr-index: refs 0331 -->

## Status

Accepted. Refs ADR 0331.

## Context

`SKILL.md` § 2 told the agent to read `description-format.md` "beside this skill" by prose, so no load tree measured it. Every drafting branch needed its title, language, attribution, heading, and ratings-position rules, but only an oversized description needed its overflow paragraph (about 1.9k), which moves the ratings block to a managed comment.

## Decision

The parts every drafting branch needs (title rules, language resolution, the attribution rule with `allow_attribution`, headings, the ratings-block position, the empty-section and closing-block rules) are inline in `SKILL.md` § 2, with the default `risk_placement: "description"` allocation. The overflow option moves to `skills/to-pr/risk-overflow.md`, reached by a conditional fetch when the final description exceeds the provider's limit. The inherent-risk policy is reached the same way when the stored ratings are stale or absent. `description-format.md` retires, with a `managedHashes` retirement for both harnesses. This applies the overlay pattern of ADR 0331 to `/to-pr`.

## Alternatives Considered

- Fetch the whole format file unconditionally: every run keeps loading the overflow paragraph, though the file becomes measured.

## Consequences

`SKILL.md` goes from 21.1k plus an unmeasured 5.3k to 17.0k; the overflow paragraph and the risk policy load only on their branches.

## Provenance

Change `to-pr-prompt-standard`, decisions "TP.10 — the description format joins § 2; the overflow option becomes a `Fetch?` file" and "TP.7 — the inherent-risk policy is a `Fetch?` at its branch".
