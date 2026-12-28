# code-quality-priority-stack Specification

## Purpose

Defines the Code Quality Priority Stack: the single policy file that ranks the code-quality rules the implementing workers apply, the project-alignment meta-rule that outranks it, and the deterministic resolution of tensions between its rules.

## Requirements

### Requirement: Priority Stack Section In Implementation Instructions

The Code Quality Priority Stack SHALL live in its own policy file, `sai/policies/code-quality-priority-stack.md`, which opens with the heading `# Code Quality Priority Stack`. The rules shared by the RED and GREEN workers (`sai/commands/implement/worker-common.md`) SHALL load it unconditionally with the line ``Fetch `@sai/policies/code-quality-priority-stack.md` `` in its opening fetch block. It MUST NOT contain a `## Code Quality Priority Stack` section of its own. No other file under `sai/` SHALL contain a `## Code Quality Priority Stack` section. The policy MUST define exactly seven code-quality rules in a fixed priority order, where a lower number outranks a higher number:

1. YAGNI — do not build behavior, abstraction, or configurability that is not required by the current change.
2. Root fix over workaround — correct a problem where its cause originates, so every file and caller that shares the cause behaves the same way.
3. SOLID (object-oriented designs only), expressed operationally.
4. Self-documenting code and clean-code naming/structure.
5. Dependency ladder — prefer an already-installed project dependency over the standard library, and the standard library over a native platform feature. Do not add a new dependency if any of the previous rungs covers the need.
6. No boilerplate (unless it is project standard), DRY, deletion over addition, and "boring over clever" — remove duplication, prefer deleting and rewriting over patching, and choose the obvious single implementation path.
7. Minimum surface area — the least code, configuration, and public API necessary.

#### Scenario: Section present and ordered

- **WHEN** a reader inspects `sai/policies/code-quality-priority-stack.md`
- **THEN** it opens with `# Code Quality Priority Stack`
- **AND** it lists the seven rules in the exact priority order above, numbered so that a lower number outranks a higher one

#### Scenario: Implementation workers always load the policy

- **WHEN** a reader inspects `sai/commands/implement/worker-common.md`
- **THEN** its opening fetch block contains the line ``Fetch `@sai/policies/code-quality-priority-stack.md` ``
- **AND** the file contains no `## Code Quality Priority Stack` section

#### Scenario: The stack has a single source

- **WHEN** every Markdown file under `sai/` is searched for the heading `## Code Quality Priority Stack`
- **THEN** no file contains it

### Requirement: SOLID Stated Operationally

Within the priority stack, the SOLID rule MUST be expressed as concrete, checkable behaviors (for example: a unit has one reason to change; new behavior is added by extension without breaking existing callers) and MUST NOT be stated as the bare slogan "follow SOLID". A bare slogan gives the worker nothing to check.

#### Scenario: No generic SOLID slogan

- **WHEN** the SOLID rule in the priority stack is read
- **THEN** it describes at least one operational, checkable behavior
- **AND** it does not rely on the phrase "follow SOLID" as its definition

### Requirement: Project-Alignment Meta-Rule Overrides The Stack

The section MUST define a single meta-rule stating that alignment with the conventions and patterns of the surrounding codebase outranks rules 4 through 7 of the stack, subject to a minimum-violation budget that counts rules 1 through 3 as well. When following a numbered rule would diverge from an established pattern in the code being changed, the implementation agent MUST follow the established pattern AND break the fewest additional numbered rules as possible. An established pattern that is itself a workaround is excluded from this alignment before the count, so the count never justifies adding another workaround.

#### Scenario: Existing pattern wins over a lower-priority rule

- **WHEN** applying a numbered rule (e.g. the dependency ladder, rule 5) would contradict an established convention already present in the surrounding code
- **THEN** the meta-rule directs the agent to follow the existing convention
- **AND** the numbered rule yields

#### Scenario: Minimum-violation budget caps the override

- **WHEN** following the established pattern itself would require breaking a higher-priority numbered rule (rule 1, 2, or 3)
- **THEN** the meta-rule does not apply unconditionally
- **AND** the agent selects the path that breaks the fewest total numbered rules

#### Scenario: Established workaround justifies no other one

- **WHEN** the established pattern in the code being changed is itself a workaround
- **THEN** the agent excludes it from project alignment before it counts broken rules
- **AND** neither the pattern nor the count justifies adding another workaround

### Requirement: Deterministic Resolution Of Quality Tensions

The priority order MUST act as a deterministic tie-breaker when two rules pull in different directions: the rule with the lower priority number wins. The section MUST make this resolution behavior explicit so the implementation agent does not have to improvise.

#### Scenario: YAGNI outranks honoring an abstraction

- **WHEN** an existing abstraction invites speculative generality that the current change does not need
- **THEN** YAGNI (rule 1) outranks the lower-priority rules
- **AND** the agent omits the unneeded generality

#### Scenario: Project dependency preferred over standard library

- **WHEN** the project already has a dependency that covers a capability that the standard library could also provide
- **THEN** the dependency ladder (rule 5) directs the agent to use the project's existing dependency
- **AND** the agent does not introduce a stdlib-based rewrite in place of the existing project dependency

#### Scenario: Standard library preferred over a new dependency

- **WHEN** a capability can be met by the standard library or by adding a new third-party dependency
- **THEN** the dependency ladder (rule 5) directs the agent to use the standard library
- **AND** a new dependency is added only when no project dependency, no standard library, and no native platform feature covers the need

### Requirement: Review Maintainability Rule References The Stack

The Maintainability review category (pass 6) in `sai/commands/review/steps/resolve-review-analysis.md` SHALL reference the Code Quality Priority Stack as the resolution order for code-quality tensions, in a single sentence, rather than restating the seven rules. The reference MUST NOT duplicate the rule list. The sentence SHALL load the stack conditionally: only on a tension between two Maintainability practices, in a finding the reviewer reports or dismisses, with the marked directive ``Fetch? `@sai/policies/code-quality-priority-stack.md` ``, resolving the tension there. A reported finding that rests on a tension SHALL name its result as `<winner> over <loser>`, each side written as `rule N <name>` or `project alignment`.

#### Scenario: Reviewer cites the stack without duplicating it

- **WHEN** pass 6 in `sai/commands/review/steps/resolve-review-analysis.md` is read
- **THEN** it points to `sai/policies/code-quality-priority-stack.md` through a marked `Fetch?` line as the tie-breaking order
- **AND** it does not re-enumerate the seven rules

#### Scenario: Review without a tension loads no policy

- **WHEN** the review raises no tension between two Maintainability practices in any finding it reports or dismisses
- **THEN** pass 6 directs no load of `sai/policies/code-quality-priority-stack.md`
- **AND** the `review.md` format is unchanged

#### Scenario: Reported tension finding names the winning rule

- **WHEN** a reported Maintainability finding rests on a tension between two practices
- **THEN** pass 6 directs the reviewer to fetch the policy through the marked `Fetch?` line and resolve the tension there
- **AND** the finding names the result as `rule N <name> over rule M <name>` or `project alignment over rule M <name>`

### Requirement: Root Fix Over Workaround

The code quality priority stack SHALL rank root fix over workaround as rule 2, directly after YAGNI. The rule SHALL cover predictability across files: the same concept has the same name and the same mechanism. A problem SHALL be corrected where its cause originates, so every file and caller that shares the cause behaves the same way, and the fix SHALL reach the files and callers that share the cause and stop there. YAGNI SHALL limit only abstraction or configuration for future cases, not that reach. When the cause lies outside the authorized scope, the worker SHALL do what the scope allows and report the pending cause; a workaround the user chose, or one in an agreed implementation detail, SHALL stand.

#### Scenario: Root fix ranks second

- **WHEN** a reader inspects `sai/policies/code-quality-priority-stack.md`
- **THEN** rule 2 is "Root fix over workaround", directly after YAGNI
- **AND** rules 3 to 7 are SOLID, self-documenting code, the dependency ladder, no boilerplate, and minimum surface area, in that order

#### Scenario: Shared cause reached, unrelated behavior untouched

- **WHEN** a problem's cause is shared by several files and callers
- **THEN** the fix is made where the cause originates, and every file and caller that shares it behaves the same way
- **AND** inconsistencies that do not share the cause stay as they are
- **AND** the fix adds no abstraction or configuration for future cases

#### Scenario: Cause outside the authorized scope

- **WHEN** a worker finds that the cause lies outside its authorized scope
- **THEN** it does what the scope allows and reports the pending cause

#### Scenario: Agreed workaround stands

- **WHEN** the user chose a workaround, or an agreed implementation detail contains one
- **THEN** the worker implements it and does not replace it with a root fix
