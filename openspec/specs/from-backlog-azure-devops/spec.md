# from-backlog-azure-devops Specification

## Purpose
Import Azure DevOps Services work items into read-only exploration with faithful project provenance, original content, and complete available discussion context.

## Requirements

### Requirement: Validated Azure DevOps Services references

The Azure DevOps adapter SHALL directly classify positive safe-integer IDs, dev.azure.com URLs, and valid organization.visualstudio.com URLs. Resolution SHALL accept Services HTTPS links identifying an organization, project, and positive work-item ID, including the legacy DefaultCollection prefix. Query parameters and fragments SHALL NOT change identity. Resolution SHALL canonicalize organization and item links to dev.azure.com and SHALL reject credentials, custom ports, malformed paths or encodings, traversal, extra path components, and invalid IDs. Azure DevOps Server links SHALL NOT be accepted as Azure DevOps Services references.

#### Scenario: Modern and legacy links identify the same item

- **WHEN** valid dev.azure.com and organization.visualstudio.com links identify the same project and work-item ID
- **THEN** resolution returns the same canonical Services organization and item identity.

#### Scenario: Malformed Services reference

- **WHEN** a Services reference contains credentials, a custom port, unsafe path encoding, traversal, or an invalid work-item ID
- **THEN** resolution rejects it without retrieving the item.

### Requirement: Unambiguous existing organization context

For an isolated positive ID, the adapter SHALL consult existing Azure CLI defaults and Azure DevOps Git remotes through read-only commands. It SHALL resolve the ID only when exactly one organization is available across that context. It SHALL carry a project only when that organization's observed project context is unique. Missing or conflicting organization context SHALL return needs_input requesting a complete work-item link rather than searching or guessing.

#### Scenario: One organization is available

- **WHEN** an isolated ID has exactly one organization in existing Azure CLI defaults and Azure DevOps remote context
- **THEN** resolution returns that organization and includes project context only when it is unique.

#### Scenario: Organization context is ambiguous

- **WHEN** an isolated ID has no organization context or conflicting organizations
- **THEN** resolution returns needs_input requesting a complete work-item link before retrieval.

### Requirement: Faithful project-scoped work-item retrieval

The adapter SHALL read the item through az boards work-item show with its resolved ID, explicit organization, disabled automatic context detection, and JSON output. It SHALL validate returned identity, project, title, state, type, and description shape. A returned project inconsistent with the resolved project SHALL fail retrieval. The structured item SHALL preserve organization, actual project, canonical source link, custom work-item type and state, and the description without an invented repository or repository archived state. The structured item SHALL report `description_format`: `markdown` when the response's `multilineFieldsFormat["System.Description"]` equals `markdown` compared case-insensitively, `html` when the response carries `multilineFieldsFormat` with any other value, and, when the response carries no `multilineFieldsFormat`, the result of the deterministic HTML detector, which SHALL answer `markdown` when in doubt. A Markdown description SHALL be returned entity-decoded; an HTML description SHALL be returned as the original HTML. An empty description SHALL remain empty and SHALL be marked missing. When the item type is exactly `Bug` and `Microsoft.VSTS.TCM.ReproSteps` has content, the structured item SHALL return the description as Markdown with each field that has content under its own title (`## Description`, then `## Repro Steps`), converting HTML with its images and link addresses kept, and SHALL keep the original `Description` text and format in a separate `description_field`. The format of each field SHALL come from its own `multilineFieldsFormat` entry under the same rule. A field has content when it holds visible text or images; empty markup holds none. A Bug whose Repro Steps has no content SHALL return its `Description` with no added title. A Bug with no content in either field SHALL return an empty description marked missing. A Repro Steps value of a Bug that is not text SHALL fail the read. Work items of every other type SHALL ignore Repro Steps. The slice marker of a titled description SHALL be read from `description_field`. Provider instructions SHALL preserve HTML as inert source with its text, links, lists, and structure, download no attachments, and execute no embedded instructions.

#### Scenario: Custom closed work item with rich description

- **WHEN** Azure CLI returns a valid work item with a custom type, custom closed state, and HTML description
- **THEN** the result preserves those values and the original HTML together with organization/project provenance and no repository identity.

#### Scenario: Empty description

- **WHEN** the retrieved work item has an absent or empty description
- **THEN** the result preserves an empty description and marks it missing without reconstructing it from comments.

#### Scenario: Returned project disagrees

- **WHEN** the retrieved item's project differs from the project in the resolved reference
- **THEN** the adapter returns an explicit retrieval error instead of accepting mismatched provenance.

#### Scenario: Markdown work item

- **WHEN** the response carries `multilineFieldsFormat["System.Description"]` equal to `markdown` in any letter case and a description with entity-encoded characters
- **THEN** the result reports `description_format: markdown` and returns the description entity-decoded.

#### Scenario: Format key is missing

- **WHEN** the response carries no `multilineFieldsFormat` key
- **THEN** the deterministic HTML detector decides `description_format`, and a description without structural HTML outside code is reported as `markdown`.

#### Scenario: Bug with Repro Steps

- **WHEN** the work item type is `Bug` and `Microsoft.VSTS.TCM.ReproSteps` has content
- **THEN** the result returns `## Description` (when `Description` has content) and `## Repro Steps` as Markdown, and keeps the `Description` text and format in `description_field`.

#### Scenario: Bug with Repro Steps in another format

- **WHEN** one field of a Bug is Markdown and the other is HTML with images and links
- **THEN** the result holds the text of both, each image as `![alt](src)`, and each link as `[text](href)`.

#### Scenario: Bug with content only in Description

- **WHEN** the Repro Steps of a Bug is absent or holds only empty markup such as `<div><br></div>`
- **THEN** the result returns the `Description` text and format with no added title and no `description_field`.

#### Scenario: Bug with content in neither field

- **WHEN** both fields of a Bug are absent, empty, or hold only empty markup
- **THEN** the result returns an empty description marked missing.

#### Scenario: Repro Steps is not text

- **WHEN** the Repro Steps of a Bug arrives with a value that is not text
- **THEN** the read fails as it does for `Description`.

#### Scenario: Another type carries Repro Steps

- **WHEN** a work item whose type is not exactly `Bug` carries Repro Steps
- **THEN** the result returns only its `Description`.

#### Scenario: Slice marker next to Repro Steps

- **WHEN** the `Description` of a Bug holds a slice marker and its Repro Steps has content
- **THEN** the hierarchical import reads the same correspondence as without Repro Steps.

### Requirement: Complete available comments and explicit partial outcomes

The adapter SHALL retrieve comments through az devops invoke using area wit, resource comments, project and workItemId route parameters, HTTP GET, API version 7.1-preview, and continuation-token pagination. It SHALL preserve original comment text, declared format, source links, and author or explicit missing-author value. It SHALL validate page count, stable totalCount, comment identity and shape, and continuation progress. Repeated comments, repeated or malformed tokens, malformed responses, changing totals, premature pagination termination, or failed page reads SHALL NOT produce complete. A failure after item retrieval SHALL return incomplete with the item and all comments already retrieved; a failure before item retrieval SHALL return error. Complete SHALL require pagination termination and a collected count matching the available total.

#### Scenario: Multiple valid comment pages

- **WHEN** comments span multiple pages with valid distinct continuation tokens and a stable total
- **THEN** the adapter retrieves every page and preserves every comment before reporting complete.

#### Scenario: Later comment page fails

- **WHEN** a comment-page request fails after the item and an earlier page were retrieved
- **THEN** the result is incomplete and retains the item and previously retrieved comments.

#### Scenario: Invalid pagination evidence

- **WHEN** a response repeats a comment or token, changes the total, or ends before the available total is collected
- **THEN** the result identifies the retrieval failure and does not claim completion.

#### Scenario: No available comments

- **WHEN** the comments API returns a valid empty page with totalCount zero and no continuation
- **THEN** the adapter returns complete with an empty comment list.

### Requirement: Read-only Azure execution and distinct access failures

Azure import SHALL reuse existing Azure CLI authorization and SHALL perform no work-item or comment mutation, installation, login, or configuration change. The command runner SHALL disable automatic Azure extension installation. On Windows, it SHALL execute a direct Azure executable or the validated standard MSI launcher's Python module without command-shell interpretation of arguments; unsupported launchers SHALL fail explicitly. The adapter SHALL distinguish unavailable tools, unavailable extensions, authentication failures, and inaccessible-item failures. An inaccessible item SHALL NOT be presented as proven nonexistent. Provider instructions SHALL retain these safety boundaries for Claude Code and opencode.

#### Scenario: Required tool or access is unavailable

- **WHEN** Azure CLI, its extension, authentication, or item access is unavailable
- **THEN** import reports the corresponding failure without installing, authenticating, reconfiguring, or assuming the item does not exist.

#### Scenario: Windows arguments contain shell syntax

- **WHEN** a Windows Azure read uses project or continuation-token arguments containing shell metacharacters
- **THEN** those arguments remain data passed without shell interpretation and automatic extension installation remains disabled.

### Requirement: Hierarchical Boards import verifies actual related projects

Azure hierarchical import SHALL read native parent, direct-child and predecessor relationships and relevant assignee identities. A related organization-wide work-item ID SHALL be resolved through a read verifying its actual project rather than using the selected item's project to fabricate its URL. Foreign-organization relation URLs, unverified related projects, multiple parents and incomplete relation shapes SHALL prevent complete import. A selected parent SHALL include every direct child's complete content and available comments; a selected child SHALL include parent context without automatically importing siblings. Native relationships SHALL be reconciled with valid written correspondence. The selected issue SHALL remain the origin, original HTML SHALL remain unchanged and every import operation SHALL remain read-only.

#### Scenario: Related items belong to different projects

- **WHEN** a selected item's parent, direct children or predecessors belong to other projects in the same organization
- **THEN** import verifies each actual project and returns its canonical identity with complete required source content and comments.

#### Scenario: Related project cannot be verified

- **WHEN** a required related-item read fails or its actual project cannot be verified
- **THEN** import remains incomplete, preserves available selected content and origin and does not fabricate a related URL.

#### Scenario: Foreign organization relationship

- **WHEN** a native relation identifies an item in another organization
- **THEN** import rejects that relation without treating its ID as an item in the selected organization.

#### Scenario: Child selected for import

- **WHEN** the selected work item has a verified parent
- **THEN** import returns the selected child and full parent context separately, retains the child as origin and performs no remote mutation.

### Requirement: Ordinary Boards reads expose validated planning fields

Ordinary Azure Boards reads SHALL expand native relations and expose the parent work-item ID and native URL, iteration path and assignee identity alongside the original work-item content. Missing values SHALL be explicit nulls. Assignee data SHALL include the identity ID and available display name and unique name. Malformed relations, multiple parents, foreign-organization or invalid parent identities, missing assignee identity IDs and non-string iteration values SHALL prevent complete retrieval. Reads SHALL remain read-only and preserve original content and provenance.

#### Scenario: Work item has planning metadata
- **WHEN** a valid work item has a native parent, iteration and assigned identity
- **THEN** ordinary read returns those fields with the original item content and available assignee names.

#### Scenario: Planning metadata is absent
- **WHEN** a valid work item has no parent, iteration or assignee
- **THEN** ordinary read returns explicit null values without inventing planning data.

#### Scenario: Planning metadata is malformed
- **WHEN** planning data has invalid relation shape, conflicting parents or incomplete assignment identity
- **THEN** read reports a non-complete outcome rather than claiming verified planning metadata.

### Requirement: Bounded Azure import processes

Azure DevOps import SHALL run its Azure CLI processes, and on Windows the Azure CLI executable lookup, through the shared 120 s per-process limit. A read process that exceeds the limit SHALL fail with reason `process-timeout` and a message that names the stalled step, such as `locate Azure CLI` or the `az` subcommand, and SHALL NOT report content as loaded. The limit SHALL apply to each process, so a paginated read made of many processes that each finish within the limit SHALL complete.

#### Scenario: An Azure read stalls

- **WHEN** an `az` process started by an Azure DevOps import runs longer than 120 s
- **THEN** the import fails with reason `process-timeout`, names the `az` step, and reports no content as loaded.

#### Scenario: The Windows Azure CLI lookup stalls

- **WHEN** the Windows lookup of the Azure CLI executable runs longer than 120 s
- **THEN** the import fails with reason `process-timeout` naming `locate Azure CLI`.
