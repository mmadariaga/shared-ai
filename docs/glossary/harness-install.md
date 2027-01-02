# Harness and installation

Harness adapters, installation, projections, customization, and the tool surface of installed copies.

## Language

**Autonomy Audit Log**: "The in-conversation-only entries (automatic corrections and ignored process statements) that the **Direct Build - Unattended** terminal report adds, written to no file or artifact."
*Avoid*: audit trail, decision log, autonomy report, answer log

**Customization Target**: "A worker or command file with tunable frontmatter — the unit of post-setup model customization, identified within one harness by its family (the `Workers` or `Commands` scope label) plus its bare name, and materialized as a project-local override under the family's destination directory."
*Avoid*: tunable file, override target, customizable item, bare "target"

**Destination Class**: "A named key in the installer's destination-class resolution that maps a projection's `destination.class` to a base directory under the harness root — `commands`, `sai`, `skills`, `agents`, `config`, and `root` — with the class-to-path map duplicated in the install flow, uninstall flow, and doctor, where an unknown class is a runtime expansion error."
*Avoid*: destination root, target class, install class, destination map

**Executable**: "The `claude` or `opencode` command that can be located on `PATH`."
*Avoid*: binary

**Fetch Namespace**: "The set of path prefixes (`sai/`, `commands/`, `skills/`) under a harness's project-local or user-global root that `Fetch @<path>` directives resolve to — a directive names exactly one exact file path inside this namespace, and the harness root itself is never named."
*Avoid*: fetch path space, fetch tree, global fetch paths, allowlist roots

**Harness**: "The program that runs the SAI commands, Claude Code or opencode."
*Avoid*: agent, host

**Harness Boot Adapter**: "Retired: the per-harness entry file (`sai/adapters/{harness}/boot.md`) that once selected a command card. Every wrapper now fetches the harness fetch skill and its card directly; `sai/adapters/{harness}/` no longer exists."
*Avoid*: harness loader, phase adapter, command wrapper

**Model Variant**: "An OpenCode model-specific settings modifier (such as `low`, `high`, or `max`) exposed by a model record's `variants` object in the opencode CLI model catalog and selectable per model through the post-setup model customizer; materialized as the separate optional `variant` frontmatter line on opencode agents (opencode commands keep the single-line `model` frontmatter with `#variant` suffix), it is the model-specific successor of the retired shared `effort` UI concept."
*Avoid*: effort, model effort, global effort list

**Orientation Index**: "The `SAI_AGENTS.md` document installed at the harness root by the `sai-agents-index` projection, containing one entry per SAI documentation surface — canonical location, purpose, writer, and a pointer to the canonical format file — with conditional-presence wording, no restated normative rules, and no harness named inside the file."
*Avoid*: agent guide, doc index, SAI manual, agent onboarding doc

**Resolution**: "The search that finds the installed path of a SAI tool: the fetch tool looks in the project-local root of the working directory first and then in the user-global root of the harness, and the first copy it returns is the copy that runs, as `sai/policies/tool-resolution.md` defines it."
*Avoid*: tool path lookup, path search, tool location

**User-global Directory**: "The user-level configuration directory of a harness, as the shared resolver returns it."
*Avoid*: global dir, home config directory

**Worker Matrix**: "The harness-specific parameter set that materializes one binding and one managed worker agent for each routed planning or audit phase, the RED and GREEN workers and the review worker of the implement and review commands, and the Direct Build implementer, from canonical templates."
*Avoid*: worker roster, worker grid, phase-file matrix, worker template set

**Worktree Name Triple**: "The three derived names of one git worktree under the `/sai-worktree` convention — the sibling directory suffix, the branch name, and the counter slot — each derivable from the others: the default `<main-dir>.worktree-<n>` directory maps to the `worktree-<n>` branch, a custom name maps to the branch obtained by stripping a leading `<main-dir>.` prefix (falling back to the whole name when no such prefix is present), and `n` is the first free slot."
*Avoid*: worktree naming, directory-branch pair, worktree pair, worktree slot naming

## Relationships

- An **Autonomy Audit Log** is presented in conversation in the **Direct Build - Unattended** terminal report and is never written to any file, artifact, or configuration.
- A **Worktree Name Triple** belongs to one git worktree created by `/sai-worktree` and is derived from the main worktree's directory name plus the first free counter slot.
- An **Orientation Index** is installed at the harness root through the `root` **Destination Class** projection of `sai/install-manifest.json`.
- A **Destination Class** resolves to one base directory for install, doctor, and uninstall expansions of the manifest projections that name it.
- A **Customization Target** belongs to exactly one customization family (`Workers` or `Commands`) and is identified within a harness by that family plus its bare name; a worker and a command sharing a name are distinct targets.
- A **Worker Matrix** preserves one shared worker lifecycle contract while carrying harness, phase, dispatch, continuation, model, and exceptional-option parameters for its materialized workers.

## Flagged ambiguities

- none
