# ADR 0322: `invocation.js deep-review` parses Start and resolves the shared parent branch

<!-- adr-index: refs 0282 -->

## Status

Accepted. Refines ADR 0282, which stays unedited.

## Context

ADR 0282 gave `/sai-plan`, `/sai-build`, and `/sai-direct-build` one read-only argument parser and left `/sai-deep-review` its own rule. The deep-review card parsed the union of four `options.md` files in prose, resolved the change name by pointing at the review card's Start, and handed each segment the options it declared. The parent branch of a diff scope was then detected four times: by the review worker and by each audit worker, each with its own copy of the chain. The review worker fell back to the default chain when an explicit `--parent-branch` did not verify, while the audits used the value unverified.

## Decision

`node sai/tools/invocation.js deep-review --cwd <project-root> -- <arguments...>` owns the Start of `/sai-deep-review`: the union grammar (`--full`, `--path`, `--parent-branch`, `--tier`, `--runtime`, `--url`), deep-review's own `--expert` next-token rule, the bare `--unattended`, the exact `Cannot start /sai-deep-review: …` stops, and the change-name resolution with its `proposal.md` check. For a diff scope it resolves the parent branch once through `change-base.js` (`resolveParentBranch`) and puts `--parent-branch <branch>` into the `options_for` list of the review and of every audit. An explicit `--parent-branch` that does not verify stops Start (`--parent-branch {branch} does not verify as a commit.`), and so does a diff scope whose default candidates all fail (`no parent branch verifies (tried {candidates}).`). It returns `{ok, change_name, expert, unattended, parent_branch, url_pending, options_for}`; `plan`, `build`, and `direct-build` are unchanged. The four `options.md` files retire.

## Alternatives Considered

- Keep the prose grammar and the four detection chains: one deterministic computation written five times, with divergent fallbacks.
- Resolve the branch in the review worker and hand it to the audits: the audits would wait on the review's report, and a typo would still review against the default branch.

## Consequences

A mistyped `--parent-branch` now stops the run before any question instead of silently reviewing against the default branch. The review and every audit diff against the same verified branch by construction (E7).

## Provenance

Change `deep-review-prompt-standard`, decision "DR.1 — `invocation.js deep-review` parses Start and resolves the change name", and decision "DR.13 — `invocation.js deep-review` resolves the parent branch once for every segment".
