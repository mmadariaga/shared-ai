# Skills

Skills are reusable behavior modules loaded by command wrappers, coordinators, and subagents at runtime. Pipeline wrappers load `fetch`; their cards load the behavior skills they need. The cache-warmer and benchmark wrappers load their own skills directly. SAI skills live under `skills/` and are installed globally by the main installer. OpenSpec skills are project-local and are installed by `openspec init` during project setup.

The backlog and branch workflow skills are described in the
[backlog command reference](backlog-commands.md).

## Behavior skills

Each `sai-*` command loads only the skills it needs. You can also trigger the
skills below directly in your prompts for cost discipline or guarded operations.

| Skill | Purpose | Trigger |
|-------|---------|---------|
| `sai-commands` | Resolves `/sai-*` invocations through the installed command files, which are the registry, and requires loading the matching file before execution. | `/sai-*` commands |
| `fetch` | Resolves `Fetch @` paths through the active harness's installed roots. Loaded first by the Claude Code and opencode pipeline wrappers. | auto-loaded |
| `safe-operations` | Confirmation rules for destructive, hard-to-reverse, or shared-system actions: the agent asks first, and never uses a destructive action as a shortcut. | `"dangerous"`, `"destructive"`, `"git push --force"`, `"rm -rf"`, `"delete files/branches"` |
| `token-efficient-languages` | Enforces a 3-rule language contract: (1) think/reason in English, (2) respond in user's language, (3) write artifacts in English unless the user explicitly requests another language. English tokenizers produce fewer tokens per unit of meaning. | `"budget language"`, `"cheap language"`, `"budget mode"`, `"cheap mode"`, `"low-cost mode"`, `"low cost mode"`, `"economy mode"` |
| `budget-explorer` | Read-only research and documentation lookup, with bounded output and a 40-call ceiling per execution segment. Main-agent synthesis stays outside the helper. | `"budget explorer"`, `"cheap explorer"` |
| `budget-executor` | Execute-only command runner on a cheap model for verbose CLI commands; no self-correction, minimal output, structured failure reports. | `"budget executor"`, `"cheap executor"` |
| `budget-subagent` | One well-scoped delegated task, with a structured completion report and approximately 30-call soft cap. | `"budget subagent"`, `"cheap subagent"`, `"budget task"` |
| `budget` | Loads the three budget subagent bindings together (`budget-explorer` + `budget-executor` + `budget-subagent`). Activates full cost-discipline for the session. | `"budget mode"`, `"cheap mode"`, `"low-cost mode"`, `"economy mode"` |
| `budget-ro` | Loads only read-only exploration and the language contract, without executor or writable task delegation. | `"budget read-only"`, `"budget ro"` |

Helper models come from the configured agent files, not each skill. Claude Code
and opencode both use `budget-explorer`, `budget-executor`, and `budget-subagent`.
Customize them through project `setup` or the corresponding agent overrides.

The three helpers always save their result into the report file their dispatcher names and end with a
short closing line, never the report as text. The dispatcher (an SAI command, a worker, or your own
session in budget mode) creates the report directory, names the file in each message, reads it
directly, and closes the directory when it no longer needs it.
`budget-explorer` and `budget-executor` have native write access only inside the SAI temp root, not in your
repository. The rules are in `sai/policies/subagent-worker.md` (agent side) and `sai/policies/subagent-coordinator.md` § Budget helpers (dispatcher side).

### Migrating existing opencode agents

Installation retires the `explore.md`, `executor.md`, and `budget.md` agent
files from the opencode global root and the current project's `.opencode/`
root when their content matches a managed version, including a copy whose only
differences are its tunables. A copy whose body differs from every managed
version is preserved and reported by `doctor`. The installer does not migrate
these three files' models, variants, or instruction text.
Existing `budget-*` definitions retain their own tunables and customization
section; absent global definitions receive shipped defaults. The installer
creates no local replacement files or aliases. Claude Code's generic-agent
names do not change.

Installation refreshes existing, current-name project-local SAI definitions in
the current project, preserving tunables and the customization section described
in [model configuration](models.md#keeping-your-configuration). Both harnesses
retire the exact file paths declared retired in `sai/install-manifest.json`: a
regular retired file is deleted only when its content matches a managed version
of the record, and a copy that matches no managed version is preserved, with
the skip reason in an installer notice and with `doctor` reporting an
unrecognized retired copy. Unrelated filenames stay intact. A retired
destination symbolic link is unlinked without reading or changing its target.
Linked directories below the harness root are traversed, so a linked
installation retires the same managed files as a plain one and the content gate
still protects a file reached outside the installation. A broken or otherwise
unusable linked directory, or a destination that is neither a regular file nor
a symbolic link, is skipped with a notice. Retirement never removes a directory
recursively. A usable linked global harness root is traversed; a linked project
root is skipped entirely, with one notice.

If a retirement record names a successor and the recognized regular file has
nonblank text below its customization marker, the installer transfers that text
before deleting the retired file. If the successor is missing, is not a regular
file, has no marker, or cannot be read or written, the installer reports the
reason and keeps the retired file. `doctor` stays read-only and recommends manual
review for an unrecognized copy, because reinstall does not delete it.

Update external dispatch references, permissions, and saved custom preset targets
to use current names. Review legacy configuration entries manually: an
`agent.explore` config entry can still override OpenCode's built-in explore,
and SAI never rewrites those entries. Doctor remains read-only, and uninstall
retains its managed-content protections for user files.

## Optional third-party skill

**writing-for-agents** helps word the Explore edge-case and
implementation-detail lists: each list is drafted, reviewed for wording, and
only then displayed. It is not bundled or SAI-managed. The global installer
offers installation through skills.sh only in an interactive terminal and only
after consent. You can also run:

```bash
npx skills@latest add mattpocock/skills --skill writing-for-agents
```

`pnpm dlx` and `bunx` are alternatives. skills.sh lets you choose assistant and
scope; no global scope or assistant is preselected. Without it, Explore warns
once per invocation and continues. Doctor and uninstall ignore this user-owned
skill. See [Third Party Tools](../README.md#third-party-tools).
