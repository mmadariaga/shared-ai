# Decision records

The ADR and DDR decision families and the domain invariants that route a decision between them.

## Language

**ADR**: "Architecture Decision Record — a decision record that documents a qualifying design decision about how the pipeline is built (layout, mechanism, tooling, ordering, policy) that does not encode a **Domain Invariant**; lives in `docs/adr/` and carries `# ADR NNNN:` H1s."
*Avoid*: architecture note, design note, "ADR/DDR" as an undecided family

**DDR**: "Domain Decision Record — a decision record that documents a qualifying design decision encoding a **Domain Invariant**; lives in `docs/ddr/` and carries `# DDR NNNN:` H1s."
*Avoid*: domain ADR, domain decision, invariant record, "ADR/DDR" as an undecided family

**Decision Record Family**: "One of the two record families (`adr` or `ddr`) that a qualifying design decision resolves to via the ordered routing test — a decision encoding a **Domain Invariant** is a `ddr`, otherwise it is an `adr`; a record's entry lives in exactly one index, its own family's."
*Avoid*: record type, record class, template family, bare "family"

**Domain Invariant**: "A constraint the pipeline's domain imposes that must hold of the pipeline's artifacts, records, or behavior at all times, stated as a property of the domain rather than as the mechanism that upholds it — the first test of the ordered routing test, which resolves a qualifying decision to the **DDR** family."
*Avoid*: business rule, hard constraint, invariant check, domain rule

## Relationships

- A **DDR** encodes a **Domain Invariant**; an **ADR** documents a decision that does not.
- A qualifying design decision resolves to exactly one **Decision Record Family** via the ordered routing test — a **Domain Invariant** routes to **DDR**, anything else routes to **ADR** — and the resolved family is recorded in `design.md` as the `**Record family**` marker; the outermost implementing command creates the record at its close.

## Flagged ambiguities

- none
