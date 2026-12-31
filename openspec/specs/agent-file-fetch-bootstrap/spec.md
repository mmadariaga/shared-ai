# agent-file-fetch-bootstrap Specification

## Purpose

TBD - created by syncing change include-fetch-skill-in-budget-agents.

## Requirements

### Requirement: Harness-specific managed-agent fetch bootstrap

Every managed agent projection that loads instruction files, on Claude Code and on opencode, SHALL begin its post-frontmatter body with a preamble before any Fetch directive; `sai-expert-worker`, whose installed body is its whole contract, SHALL carry no preamble and no Fetch directive. The preamble SHALL load the fetch skill with the harness skill tool alone (the `Skill` tool with skill name `fetch` on Claude Code, the `skill` tool with name `fetch` on opencode) and wait for its result; on opencode it SHALL also check that the loaded skill names `opencode` as its active harness identity, and treat any other identity as a failed load. It SHALL state that this load completes the fetch-skill directive, because the fetch tool rejects a skill path. It SHALL then run the skill's `fetch.js` with the shell tool in the command form the skill gives for the base directory it reports, state that the paths in the other Fetch lines are arguments for that script and never files to read or search for, and read the unconditional files at the absolute paths a printed tree lists. It SHALL state that the `skills/` and `sai/` folders of the working directory are task material and never the agent's instructions. It SHALL name no literal harness directory. On a failed load, a script that cannot run, or a path the script does not resolve, the agent SHALL report the error and stop, with no disk search and no read of another copy. The preamble SHALL be followed by the harness fetch-skill directive, written as ``Fetch `@skills/fetch/SKILL.md` ``, and that directive SHALL precede every canonical policy or worker-contract Fetch directive.

#### Scenario: Projected agent begins with the harness bootstrap
- **WHEN** the installer projects any managed agent except `sai-expert-worker` for Claude Code or opencode
- **THEN** the first post-frontmatter body line is the preamble, and the fetch-skill directive ``Fetch `@skills/fetch/SKILL.md` `` precedes the canonical fetch

#### Scenario: Failed fetch load stops the agent without a disk search
- **WHEN** a projected agent cannot load the fetch skill, cannot run its `fetch.js`, or gets no resolved file for one of its Fetch paths
- **THEN** it reports the error and stops, and it neither searches the disk nor reads another copy of the instructions

#### Scenario: Opencode bootstrap rejects a foreign harness identity
- **WHEN** a projected opencode agent loads the fetch skill and the skill names any identity other than `opencode`
- **THEN** the agent treats the load as failed and stops as the failed-load scenario states

#### Scenario: Repository folders with the instruction names stay task material
- **WHEN** a projected agent starts in a repository that has its own `skills/` and `sai/` folders
- **THEN** it loads its instructions from the paths the fetch tool prints, and reads those folders only as material of its task

#### Scenario: Reinstall replaces an old bootstrap
- **WHEN** the installer runs over an agent file that holds the previous bootstrap line, tuned `model`, `effort` or `variant`, and `harness` lines, and text below the user customization marker
- **THEN** the file holds the preamble, and those lines and that text stay as they were
