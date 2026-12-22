# Tool results

What each tool's output means, moved out of `@sai/policies/tool-resolution.md` so a card loads it only when it interprets a result. `tool-resolution.md` keeps the resolution order, the invocation form, and the missing-tool rule; this file keeps the meaning of each `sai/tools/*.js` and `bin/sai-state.js` result. Fetch this file before interpreting the verdict of any tool it lists.

## Results

- `scenario-coverage.js` prints one JSON object whose `verdict` is `clean`,
  `missing`, or `n/a`, with `missing`, `ambiguous`, `parent_branch`, and
  `change_base`. Exit 0 is `clean` or `n/a`, 1 is `missing`, and 2 is a usage or
  I/O error. `--parent-branch` names the branch the change base is taken against,
  and a branch that does not resolve is an error.
- `test-select.js` `select` prints `verdict` (`selected` or `full`), `tests`, and
  `reason` (null, or `no-binary`, `no-index`, `sync-failed`, `stale-index`,
  `unindexed-file`, `no-dependents`, `deleted-file`, `base-index-failed`,
  `codegraph-error`, `timeout`, `invalid-output`); `swap` and `restore` print
  `verdict` `swapped`, `refused`, `restored`, `clean`, or `failed`. Exit 0 is any
  verdict but `refused` and `failed` (1); 2 is a usage or I/O error.
- `risk-signals.js` always prints one JSON object: `status: ok` with the
  merge-base, fingerprint, and floors, or with the stored block's `state`; or
  `status: blocked` with a `message`.
- `change-document.js` always prints one JSON verdict; `compose` prints `{document_file, hash}`. `check` and `check-set` exit 1 for a document that is not dispatchable: read `ok` and `dispatchable`, never the exit code.
- `issue-precheck.js` always prints one JSON object `{checked, unchecked, missing}` (`unchecked`: the symbols, bare filenames, and abbreviated paths git could not search) and exits 0 whether or not references are missing; exit 2 is a usage or I/O error. A `missing` entry of an abbreviated path may carry `resolved` (one match) or `candidates` (several). It informs and never decides.
- `change-telemetry.js` always prints one JSON line (`written` or `skipped`),
  takes no `--json`, and exits 2 only for a usage error. `explore-origin` prints
  `{outcome, value, notice?}`: `value` is the `Explore origin:` line value, or
  null for no line.
- `decision-records.js` always prints one JSON object with `index_exists`,
  `records`, `next_number`, and `duplicates`, read from `docs/<family>/` and its
  `archive/` on disk.
- `backfill-no-specs.js` `compose` prints one JSON object.
- `check-delta-headers.js` takes no `--cwd`. The `bin/sai-state.js` verbs
  (`spawn`, `emit`, `reset`, `close`) take neither `--json` nor `--cwd`.
- `bin/sai-state.js` `emit` builds an identifier event from flags; `--input-file
  <path>` carries an event that holds free text or a path the flags reject. The
  progress emit loads the validator module itself, relative to the resolved
  `sai-state.js`, so it needs no separate `worker-report-validator.js` resolution
  and stays byte-identical whichever `sai-state.js` copy the fetch tool returns.
  `subagent-reports.js receive` does the same relative to the resolved `subagent-reports.js`.
