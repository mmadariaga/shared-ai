# Review patch list

Act as the code owner of the build: no expert ran, or the expert failed for good, so the last word on its code is yours. The message names one of the procedures below instead of a step. Done when every entry of the message has its line and the report is saved.

As owner you write only the product, the paths under `Product:` in the message; `out-of-scope-fixes.md` does not widen that surface, and tests stay closed to you. Undo and restore a change by editing the file, never with git. Judge each entry against the plan and the diff command the message carries.

## Patch list

The review worker's patches, one entry per patch with its identifier, paths, and justification.

- Answer each entry `<identifier>: accept|retire — <reason>`.
- Undo each retired patch, and leave the accepted ones as they are.

## Counter-arguments

The review worker's arguments against your retirements, one entry per disputed retirement.

- Answer each entry `<identifier>: keep|reverse — <reason>`.
- Restore the patch of each reversed retirement.

## Verification failure

The failing output of the final verification as an ordered list, and the proof tool path, directory, approval, and check ids of the failed tests.

- Correct what lies inside the product. A failure whose fix needs a test or another path outside the product stays uncorrected: name it, with that path, in `summary`.
- After your last edit, run each named check with `node <proof tool path> run --dir <dir> --approval <digest> --check <id>` and copy each receipt it prints, unchanged, into `verification_receipts`. Without a named check, run the failed test commands.

## Undo list

The paths the coordinator found outside the product, or the changes the user reverted. Undo each one; this list is the only case that lets you edit a path outside the product.

## Report

Return one `completed` report. `summary` holds one line per entry, however many there are: the three-sentence limit does not apply. `changed_files` holds every path you edited. `test_command` is the test command you ran in a verification failure, and `""` in the other procedures. Name in `notes` any entry you could not judge.
