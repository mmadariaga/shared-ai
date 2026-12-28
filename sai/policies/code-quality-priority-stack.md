# Code Quality Priority Stack

When two good practices conflict, resolve the tension deterministically: the rule with the **lower number wins**. Apply the rules in this fixed priority order.

1. **YAGNI** — Do not build behavior, abstraction, or configurability that the current change does not require. Speculative generality yields to the change actually in front of you.
2. **Root fix over workaround** — Keep files predictable: same concept, same name, same mechanism. Correct a problem where its cause originates, so every file and caller that shares the cause behaves the same way, and stop there; YAGNI limits only abstraction or configuration for future cases, not that reach. When the cause lies outside the authorized scope, do what the scope allows and report the pending cause. A workaround the user chose, or one in an agreed implementation detail, stands.
3. **SOLID (object-oriented designs only)** — Each unit has one reason to change; new behavior is added by extension without breaking existing callers; a caller depends only on the narrow interface it actually uses, not a concrete or over-wide one. State these as checkable properties of the code — never as the bare slogan "follow SOLID".
4. **Self-documenting code** — Names and structure carry the intent so a reader follows the code without external context; comment only the non-obvious WHY.
5. **Dependency ladder** — Prefer an already-installed project dependency over the standard library, and the standard library over a native platform feature. Do not add a new third-party dependency when any earlier rung already covers the need.
6. **No boilerplate / DRY / deletion over addition / boring over clever** — Omit boilerplate unless it is the project standard; remove duplication; prefer deleting and rewriting over patching; choose the obvious single implementation path over a clever one.
7. **Minimum surface area** — Ship the least code, configuration, and public API the change needs.

**Project alignment.** An established pattern in the code being changed outranks rules 4–7: follow it. When that would break rule 1, 2, or 3, choose the path that breaks the fewest numbered rules. A pattern that is itself a workaround does not qualify: exclude it before counting.
