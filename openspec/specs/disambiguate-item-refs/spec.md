# disambiguate-item-refs Specification

## Purpose
TBD - created by archiving change disambiguate-explore-item-references. Update Purpose after archive.
## Requirements
### Requirement: Crystallization citations SHALL resolve by name
Citations in the crystallization steps that previously used bare `item N` SHALL name the target protocol or gate so a reader does not resolve them against global instructions numbering.
#### Scenario: Single-change protocol cites the language gate by name
- **WHEN** a reader follows the single-change crystallization protocol reference to the language gate
- **THEN** the text names the crystallization language gate by its file, crystallization-language-gates.md, or by paragraph name, with no item number

### Requirement: Crystallization steps SHALL carry no step-local item numbers
crystallization-language-gates.md SHALL open with the `# Crystallization language gate` heading and no step-local item number, and the crystallization step files and their callers SHALL cite one another by file or paragraph name, never by a legacy item number such as `item 4`, `item 5`, `item 6`, or `item 8`.
#### Scenario: Language gate header carries no number
- **WHEN** a reader opens the crystallization language gate
- **THEN** its heading names the gate with no item number and the gate semantics are unchanged

### Requirement: Global instruction numbering SHALL remain unchanged
The implementation SHALL NOT renumber global instructions.md items 4-11 and SHALL limit wording changes to the four crystallization step files.
#### Scenario: Global numbering preserved
- **WHEN** the four step files are compared against instructions.md items 4 through 11
- **THEN** the global item numbers and order are identical before and after the change

