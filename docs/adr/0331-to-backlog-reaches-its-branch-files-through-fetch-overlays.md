# ADR 0331: `/to-backlog` reaches its branch files through `Fetch?` overlays

<!-- adr-index: refs 0223, 0227b -->

## Status

Accepted. Refs ADR 0223 and ADR 0227b.

## Context

The skill loaded its sibling files by prose ("read `create.md` beside this skill"), so the load tree and the flow-diagram writer measured `SKILL.md` alone. `SKILL.md` also carried the drafting rules, used only without a stored change document, and the caller contract, used only by `/sai-explore`; a separate `prepare-temp.md` restated what `temp-root.js` and the script enforce.

## Decision

`SKILL.md` reaches each branch file with a conditional fetch that names its condition: `create.md` (no origin), `update.md` (one origin), `slice-set.md` (an agreed crystallized slice set), `draft.md` (no stored change document; it fetches `issue-format.md`), `caller.md` (a workflow prepares a proposal or hands an answer; it holds *Prepare for a caller* and *Act on a supplied answer*), and `publication-recovery.md` (a failed or uncertain creation). Receipt preparation is three lines of § 4, and `prepare-temp.md` retires. `publication.autoApprove` has one statement, in § 3. Provider files stay tool-returned through the registry's `instructions`.

## Alternatives Considered

- Keep prose loads: the loads stay unmeasured and every branch keeps paying for the others.
- Let the tool create the receipt: an interrupted background `publish-set` needs the receipt path before the tool prints anything.

## Consequences

`SKILL.md` goes from 12.6k to 7.2k; caller mode and stored-document runs never load drafting, standalone runs never load the caller contract. Every confirmation and auto-approve rule keeps its behavior.

## Provenance

Change `to-backlog-prompt-standard`, decisions "TB.3 — reach the skill's sibling files through `Fetch?` pointers with conditions", "TB.9 — drafting moves behind a `Fetch?` overlay", "TB.12 — the caller contract moves to a `caller.md` overlay", and "TB.14 — receipt preparation folds into § 4; `prepare-temp.md` goes".
