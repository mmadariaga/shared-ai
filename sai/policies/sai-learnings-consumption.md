# SAI_LEARNINGS.md Consumption

Follow the root `SAI_LEARNINGS.md` in what you write or review, so the facts that execution already proved about this repository hold in every change. Design (in its research step), RED, GREEN, and review read the file directly when it exists; no instruction copies its entries into another artifact, so the file stays the only copy. When the file does not exist, skip it silently: no warning, no prompt, no halt.

- **An entry wins over contradicting code.** What you write follows the entry. Existing code that does the opposite is wrong: correct it in the same step when the change already modifies that file. When the change does not touch the file, leave it unchanged and report its path and the entry's key (the RED and GREEN workers report them in `notes`; the coordinator lists them in the closing report).
- **Execution settles a doubt.** When following an entry fails on execution (the compiler, linter, or tests reject what it directs), the entry is stale. Write the alternative that works, and report the entry's key and the failure as evidence (the RED and GREEN workers report them in `notes`); the coordinator records a deviation and corrects the entry at close.
- **Review checks conventions against the code and these entries.** A new construct that an entry rules out is a Consistency finding.
