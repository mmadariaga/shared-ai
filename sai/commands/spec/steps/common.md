# Spec Step — Common

Loaded at dispatch and in force for the whole run.

Fetch `@skills/budget-ro/SKILL.md`

## Glossary

Write each domain term, new or redefined, the moment you resolve it, the document's `Terms` included.
Fetch? `@sai/policies/glossary-format.md` before the first one and follow it.
Fetch? `@sai/policies/glossary-migration.md` when the root `GLOSSARY.md` exists, even beside an index.
A glossary file in the brief's protected paths had uncommitted changes when the run started: write no term.
Put the glossary facts to report in the `notes` of the report whose message produced them.

## Step delivery

Steps arrive as `plan/worker-common.md` § Messages says. Follow only the step
file the pointer line names; open no other step file.

## Cost discipline

Fetch? `@sai/policies/bounded-dispatch-retry.md` before your first
`budget-explorer` dispatch and follow it for every dispatch.

The budget skill defines subagent spawning, the tool-call ceiling, and the
output-contract format. Your side of it:

1. Delegate I/O to `budget-explorer` subagents: web fetches, broad
   `Grep`/`Glob` searches, and open-ended exploration. Yourself, you may open a
   single known file or run a targeted search for a known symbol or literal.
2. Run independent explorers in parallel.
3. Reuse what is already in context; re-read a file only when it may have
   changed. Read OpenSpec artifacts at their direct paths under `openspec/`,
   never by recursive glob.
4. An audit-class task is one you can split into at least three concrete
   categories. Spawn one `budget-explorer` per category in parallel, each
   required to return complete results rather than a top N. You may read the
   audit's target artifacts directly, up to 15 reads and 30 `Grep`/`Glob` calls
   per pass; delegate beyond that.

## Verification

Verification is the checklist below, which includes Rule #1 and Rule #2. The
validation step runs it, and so does every fix round and every edit of an
existing artifact. Correct every failure before the step completes.

- `proposal.md` exists and is non-empty.
- The Spec checks pass: `openspec validate <name>` (it enforces the spec
  files, the scenarios, and `skip_specs`) and every other check the brief
  supplies.
- This invocation writes only within the write surface of `worker.md`. Pre-existing
  later-phase artifacts such as `design.md` or `tasks.md` are left untouched
  and do not fail this check.
- Rule #1 and Rule #2 hold; under `skip_specs: true` they have nothing to check.

### Rule #1 — Proposal-to-spec self-consistency gate

On the same re-read that produces the decision summary, reconcile the proposal
narrative against `specs/**/*.md`: no statement in `proposal.md` may contradict
a requirement or scenario. The specs are normative. On a contradiction:

- When the spec is clearly normative for the topic, edit the proposal to match
  the spec, never the reverse, and add the decision-summary line
  `Reconciled proposal: spec is normative for <topic>`.
- When intent is genuinely ambiguous, change neither artifact. Report one
  warning naming both sides and their locations; the user
  decides.

Silence is not a contradiction: a proposal note about deferred or out-of-scope
work that the specs do not cover is consistent.

### Rule #2 — Source-grounding of spec-pinned literals

A **pinned literal** is a value a requirement or scenario reproduces verbatim:
a message string, config key, path, or flag. Classify each literal this change
pins, from the spec text and the change's own proposal:

- **Preserved** — the spec restates it without changing it: a MODIFIED
  requirement whose new value equals its baseline value, or an ADDED
  requirement quoting existing source.
- **Introduced** — the value this change establishes: a MODIFIED requirement
  whose new value differs from its baseline, or an ADDED requirement with a
  brand-new literal. Current source holds the old value or nothing; that gap is
  the change itself.
- **Ambiguous** — the spec and proposal do not settle which of the two it is.

Ground each Preserved and Ambiguous literal against current source with one
targeted search of your own, covering only the literals this change pins, never
unrelated specs. Then:

- Preserved, found and equal → no warning.
- Preserved or Ambiguous, found but different → one report
  warning naming the spec assertion and its location, the source value and its
  `file:line`, and the disagreement. Reconcile neither side; the user decides
  which one is stale.
- Preserved or Ambiguous, not found → one warning with disagreement
  `could not ground literal <X>: not found`.
- Introduced → no search and no warning.
