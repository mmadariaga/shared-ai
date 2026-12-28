# ADR 0381: Copy the sandbox kits into each project

<!-- adr-index: refs 0374 -->

## Status

Accepted. It refines where the kits of ADR 0374 are delivered. ADR 0374's decision to run the sandboxes on Docker Sandboxes (`sbx`) with three kits stands.

## Context

The sandbox kits lived only in a shared-ai checkout, and the published package did not include them. A person could start a sandbox only from that checkout, and `setup` placed nothing in a project. The short command `sbx run ./sandboxes/claude` needs the kit folder relative to the project, so the kits must exist in the project itself.

## Decision

1. `setup` copies every file of the three published kits (`sandboxes/claude`, `sandboxes/opencode`, `sandboxes/both`) into `sandboxes/` of the project. The package ships `sandboxes/`, and the copy reads the kit files without a file list in the code.
2. Missing files arrive without a question. A kit differs when a file present in both has different content. For each differing kit, `setup` shows the differences and asks once whether to overwrite that kit. The default answer is no, and only `y` or `yes` overwrites. The answer covers the missing files of that kit too, because the files of a kit depend on each other.
3. Without an interactive terminal, `setup` keeps the differing kits, shows their differences, and finishes successfully.
4. Files the person added and other folders under `sandboxes/` are not touched. Symbolic links and folders in the place of files are skipped with a notice.
5. The copy stays outside the install manifest, so `doctor` reports no drift for it, and `uninstall` keeps the copies.

Deviation: none. The code does what the decision states.

## Alternatives Considered

- **Kits in a fixed folder in the home directory.** Rejected: it does not give the `./sandboxes/claude` command from the project root.
- **Links from the project to the installed kits.** Rejected in favor of copies, so a project can version its kits.
- **Always overwriting the copies.** Rejected: it discards local adjustments such as allowed hosts.

## Consequences

- Each project carries its own kits, so the person runs the short command from the project root and can version the kits with the project.
- Local adjustments survive a `setup` run unless the person accepts the overwrite.
- The sandbox mounts the project as writable, so an agent can edit the kit copies, including the network allow list, unless the `sandboxes/` folder is mounted read-only.
- A copy goes out of date until `setup` runs again in the project.

## Provenance

Change `add-project-sandbox-kits`, decision "Each project gets copies of the kits".
