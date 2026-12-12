# ADR 0264: Managed-content retirement gate for installed files

## Status

Accepted.

## Context

The installer retires the exact installed paths declared in `sai/install-manifest.json`, and each retirement record carries the complete historical managed SHA-256 digests of the file it retires. `cleanupRetiredProjections` required every directory between the harness root and the destination to be a plain directory: it inspected each ancestor with `fs.lstatSync` and rejected a symbolic link. In the reported layout the Claude Code root links to another directory in the user's home, and its `agents`, `commands`, `sai`, and `skills` directories link to a sibling tree. Every retirement was therefore skipped, obsolete files stayed on disk, and `doctor` kept reporting them. The reported layout is an intentional installation layout, so a plain-directory requirement is not a valid safety boundary.

Path containment is not a valid gate either. Containing removal by the real root still skips the reported layout, because the managed directories link to a sibling of the real root. Containing removal by the managed roots accepts any link target, because the managed root resolves to that target, so unrelated same-named files could be deleted. Following linked ancestors without a content gate deletes a same-named file under any link target.

## Decision

Deletion is gated by content identity instead of path shape, so following a linked ancestor cannot delete unrelated user data. The installer follows each intermediate directory link and requires a directory, and it inspects the final destination entry without following it. It deletes a regular retired file only when the bytes match a managed variant declared by the retirement record: `managedHashes` exactly, or `managedBodyHashes` after the declared tuning keys are removed. For a record that declares `customizationsTo`, the managed portion before the customization suffix is compared as well, so text the install is about to carry does not hide a managed copy. A destination symbolic link is removed as a link, without reading or changing its target, and the customization carry applies only to regular files. A broken, looping, or inaccessible linked ancestor, a non-regular destination, and a regular file whose content matches no managed variant are skipped with a notice that names the reason, and nothing at that destination is removed.

When a recognized regular file carries nonblank customizations and its record declares `customizationsTo`, the installer carries the suffix into the successor and unlinks the retired file only after the carry succeeds. The successor must be a readable, writable regular file with the customization marker. If the carry fails, the installer reports why and leaves the retired file in place.

`doctor` shares the installer's recognition rule. It recommends manual review for a copy that matches no managed variant, and points to the successor when a recognized copy requires a carry. The guarded uninstall path keeps its existing content check.

## Alternatives Considered

- **Containment by the real root.** Rejected: the managed directories link to a sibling of the real root, so the reported layout stays skipped.
- **Containment by managed roots.** Rejected: the managed root resolves to the link target itself, so any link target would pass and unrelated files could be deleted.
- **Following linked ancestors without a content gate.** Rejected: it deletes a same-named file under any link target.

## Consequences

- In a plain layout, a retired file edited above the customization marker is preserved instead of deleted, and `doctor` reports it.
- Regular-file retirement reads the destination to check its identity; removing a destination link requires no read of its target.
- A linked ancestor with managed content retires the same files as a plain installation, and a linked ancestor with unrecognized content is preserved and reported by `doctor`.
- A broken or unusable linked ancestor is skipped during retirement with a notice. This does not change how writes of current projections handle unusable directories.

## Provenance

Change `installer-removes-retired-files-linked`, decision "Deletion is gated by content identity instead of path shape".
