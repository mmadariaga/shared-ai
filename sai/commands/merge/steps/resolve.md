# Merge step: resolve

Fetch `@sai/commands/merge/steps/common.md` and read it once.

Goal: decide how every conflict of the files you are given resolves, write the resolution, and report exactly what you wrote, in this one step. The brief names the snapshot record and its hash, the files you resolve, the method, the run directory, and, when they exist, the paths of findings to fix, the decisions the user chose for escalated conflicts, and the correction snapshot of a test or final-tree correction.

## Decide

Read the bundle of the snapshot in the brief. For every affected file and region, reconstruct what each side meant to achieve, classify the region as obvious or semantic, and choose the outcome that serves the intent of both sides:

- Keep the current branch's version, adopt the selected branch's version, or combine them. A combined outcome keeps one owner for each responsibility, one authoritative source for each fact, and no duplicated gate or conflicting contract. It is scoped to the conflict region and never built by concatenating fragments.
- A file that admits only a whole-side choice takes the side its commit intent favors.
- When a declared rule governs a region, it decides. When it rejects both sides, the outcome is new text that satisfies it. A conflicted file that is itself a governing rule is resolved first, and the regions that depend on it follow it.

A decision the brief carries from the user stands, and is written as given. Otherwise write what you decided without a pause for approval: the coordinator reviews the written text together with your decisions.

When commit intent cannot decide between two sides (they change the same behavior incompatibly and no rule or evidence prefers one), do not pick, and write nothing. Save this report instead, as a YAML file:

```yaml
status: completed | failed
summary: string
changed_files: []
strategy: string
decisions: {conflict_id: string, decision: ours|theirs|synthesis}[]
escalations: {conflict_id: string, sides: string, recommendation: string}[]
```

- `strategy`: Markdown covering every affected file in order. Per file: its category, the outcome per region with the rule or pattern that settles an obvious one, and for a semantic one the objectives of both sides, the facts and inferences, what the outcome keeps and gives up, and the risks.
- `decisions`: the decisions you could make, one per semantic region and one per whole-side file. `ours` and `theirs` are git stages (`steps/common.md` § Sides).
- `escalations`: each undecidable conflict with what each side does, what each choice gives up, and what you would recommend.
- `status`: `completed`, with a non-empty `escalations`; `failed` when the bundle or snapshot cannot be read, with the blocker and the affected path in `summary` and no `strategy`, `decisions`, or `escalations`.

Before authoring a code resolution or a coordinator-authorized code correction,
Fetch? `@sai/policies/code-quality-priority-stack.md`
Apply it within your decisions by commit intent, behavior-preservation requirements, and authorized ranges; those restrictions prevail. Choosing a complete existing version (`git-ours` or `git-theirs`) alone requires no policy load.

## Writing

The tool places the bytes; you supply the plan. Compose one `merge.js write` call for every file of the stop, in the resolution form of `merge.js write --help`: every region of every `authored` file, every whole-side file with its source, and the semantic decisions (one per semantic region and per whole-side file; a file whose regions were all obvious has none). Write the payload as a UTF-8 JSON file in the run directory with your own file-write tool and pass it with `--input-file`, never through a shell, whose transport can change non-ASCII characters, and pass `--resolution <run directory>/<a new file name>.json`:

```text
node <merge-tool> write --record <snapshot> --record-hash <sha256> --input-file <payload-file> --resolution <resolution-file> --json --cwd <project-root>
```

A region entry carries exactly one of two forms:

- `segments` composes the region from pieces: `{"side": "ours"}`, `{"side": "theirs"}`, or `{"side": "base"}`, which the tool copies from the snapshot (the same versions `bundle` shows), or `{"text": "<literal text>"}`, joined in order with nothing between them, so a separator is a `text` piece. Use `segments` for every region that equals one side or a concatenation of sides: you never retype what the tool already holds. A `base` piece is rejected when the region has no base version (`base_from: unavailable`).
- `text` is the region's complete replacement, final line ending included. Use it only for line-level synthesis that no composition of sides expresses.

A call is whole: `outcome: failure` means nothing was written. Correct the named input and call again. To fix a region you already wrote, send its `conflict_id` again with the corrected entry, together with every whole-side file and decision of the stop and a new resolution file: the regions written earlier enter the record as written. Edit an affected file only through this call. When no complete marker-free outcome exists for a file, report `failed` and leave the conflict untouched.

When the brief names a correction snapshot (a test correction or a final-tree correction), pass its record and hash, without `--resolution`: its `conflict_id`s name the authorized byte ranges, and nothing outside them changes. A correction has no resolution record and no `decisions`; its `summary` names what changed in each range, and the coordinator reviews the diff itself.

## Result

Save the result as a JSON report:

```json
{
  "status": "completed",
  "summary": "<outcome in plain sentences: paths written, per semantic region the objectives of both sides and what the outcome gives up, new problems>",
  "changed_files": ["<every path the tool wrote>"],
  "decisions": [{"conflict_id": "code:src/output.js#1", "decision": "synthesis"}],
  "resolution": {"path": "<the resolution path write printed>", "sha256": "<its sha256>"},
  "recipe": [{"path": "<recipe file>", "signature": "<signature id>"}]
}
```

- `decisions` is the same list you sent to `write`, and `resolution` is what `write` printed: `merge.js resolution` checks the written files against them.
- `recipe` is optional and described below.
- When you cannot write what you decided (a new conflict, an inconsistent contract, or a fix that would change an objective), write nothing more and set `status` to `failed` with the finding in `summary`, so the coordinator can decide again.

## Saving a recipe

A repeated conflict is a repeated procedure. When the method in the brief is a rebase, so that later stops can follow, and you resolved a file by a procedure that would work unchanged at a later stop with the same conflict signature (a regenerated or generated file, a version or changelog line, a mechanical rule of the repository), save that procedure as a recipe: a new Markdown file in `<run directory>/recipes/` under a unique name, holding procedure, never resolution text to paste:

```text
signature: <the signature id of the file, copied from the snapshot>
file: <repository-relative path>

## Procedure
<per region position (`region 1`, `region 2`): the segments to compose or the rule that derives the text from the two sides>

## Why it repeats
<the intent the procedure serves, so a reviewer can tell a misapplied recipe>
```

List it in the report's `recipe` as `{path, signature}`, where `signature` is the `signature.id` of that file in the snapshot, copied as it is. Save none when the brief carries a decision of the user (the stop went through an escalation, so a later stop with the same signature gets its own decision), for text that only this stop explains, or in a message that carries a correction snapshot. One recipe covers one file.
