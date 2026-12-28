# Change document format

The `## Change` section and the stored form of a **change document**: the backlog
issue format of `sai/policies/issue-format.md`, extended with the sections of an
agreed implementation and this metadata section, stored as one file that
`sai/tools/change-document.js` parses, validates, hashes, and verifies. Read it
together with `issue-format.md` whenever you compose, amend, or verify a
crystallized change document.

## Change — required to dispatch

The last section, present once the change is crystallized: the metadata of the
change as visible `Key: value` lines (a list marker before the key is accepted),
in any order. Metadata is visible text because a hidden marker never carries
agreed content and readers see the problem first. The identifier-counters comment
stays directly after Maturity, ahead of this section.

Each key appears once, and a key with several values holds them comma-separated.

- `Change name:` — required; the kebab-case name of the change.
- `Depends on:` — optional; the immediate dependencies, comma-separated, or `None`:
  each a change name of the set or a canonical issue URL (a URL is preferred, because
  a reader can follow it from the issue). Real immediate dependencies only, never
  branch ancestry. A URL that is the `Backlog origin:` of another document of the set
  is that document's name. A URL that names an issue outside the set is read for its
  state and never raises a missing dependency or a cycle. A repeated entry, or the
  document's own `Backlog origin:`, makes the document not dispatchable. A contradiction
  that needs an agreement change goes to the user, and an agreed edge is never invented
  or deleted to pass validation. `change-document.js check-set` validates a set and
  removes a dependency whose issue is closed (`--help`).
- `Blocked by:` — optional; `None`, or comma-separated change names or full issue URLs in the
  canonical `Backlog origin:` form (a URL is preferred), each an issue outside this change set
  that must be delivered first. A short reference such as `#17`, a repeated entry, or the
  document's own `Backlog origin:` makes the document not dispatchable. Offline checks read no state;
  `check-set` reads it, removes a delivered blocker (state `closed`) from the line as
  it removes a closed dependency, and leaves every other blocker. `blocked-by.md` gates
  the start on the URLs of this line only, so an open external prerequisite that must hold
  the start goes here, as a URL; on `Depends on:` it records a dependency and holds nothing.
- `Parent:` — optional; the change name or issue URL of the set this change is a part of,
  one value. Informative: the recorded relation is the set's marker, so editing this line
  does not change it. Publication writes it, and `Child:`, inside this section.
- `Child:` — optional; the change names or issue URLs of the parts of this change,
  comma-separated, each once. Informative, like `Parent:`.
- `Specs:` — optional; `none — <reason>` declares that the change has no
  spec-level behavior. The crystallization agrees it with the user and no worker
  decides it. Every phase then honors it: the spec segment writes only `proposal.md`
  and sets `skip_specs: true` in `.openspec.yaml`, the design and implement segments
  work from the proposal, `/sai-status` shows the specs as `skipped`, `/sai-archive`
  syncs no delta, and Direct Build backfills no spec.
  A document without the line keeps the rule that every phase requires at least one
  non-empty spec file, and files already under `specs/` win over the line.
- `Creates:` — optional; the backticked references the change adds, comma-separated,
  such as `` `src/banner.js`, `BannerView` ``. The crystallization records each
  missing reference the change creates, as agreed with the user, so the reference
  check skips it and `/sai-plan` imports the published issue (`issue-precheck.js
  --help`).
- `Explore origin:` — optional; the ordered root sessions of the `/sai-explore`
  chats that crystallized the document, each as `<harness> <sessionID>`
  (`change-telemetry.js explore-origin --help`). Spec, backfill, and Direct Build
  persist the bare ids as the `explore_origin` list in `.openspec.yaml`, and the
  change's `telemetry.md` records each listed exploration
  (`change-telemetry.js collect`). Provenance only: no
  requirement, scenario, or scope derives from it.
- `Backlog origin:` — optional; the canonical GitHub, GitLab, or Azure DevOps issue
  URL of the item the change came from. Provenance, not remote-mutation authority.
  Retain the selected child URL, never its parent context URL; Spec preserves it
  under `.openspec.yaml`'s `backlog_origin`, and the implementation coordinators
  verify the selected child and parent independently before assignment. A document
  cannot name the URL of its own publication, so a published change document that is
  imported again takes the imported URL as `Backlog origin:`; a different value in
  its text is quoted data, named in a warning only
  (`@sai/policies/issue-origin-preservation.md`).

An unknown key, a repeated key, or a value of an invalid form makes the document
not dispatchable.

## Change document

The change document is this format stored as one file for one crystallized
change. Section headings and the keys of `## Change` are always English; the
language gate of the crystallization decides only the language of the content.

**File form.** The first line is `# <title>` with a non-empty title, the
description follows, and `## Change` comes last. One file holds one document: a
second `# ` heading, a missing first line, or an empty title fails verification.
A heading or a `---` line inside a fenced code block is content; a `---` outside
a fence is ordinary content and separates nothing, because it is a valid Markdown
horizontal rule. A slice set is several files, never several documents in one.

**Hash.** The sha256 over the whole file with line endings normalized to LF, so a
CRLF copy hashes like its LF text. The hash identifies the stored agreement: every
reader of an exported file verifies it before it reads the file.

**Dispatchable.** A document is dispatchable when `change-document.js check`, or
`check-set` for the documents of a set, names no failed check and every line its
lexical pre-filter flags carries a `context` verdict; `check --help` lists the
checks with a dispatchable example, and `check-set --help` the set checks. Report
the `removed` and `dependencies` entries of `check-set` to the user, and send and
display the file it rewrote. The validator checks completeness, never
contradictions inside the prose; the agreement and update boundary of `issue-format.md`
handles those.

**Acceptance.** A consumer accepts a change document only when `change-document.js`
reports `dispatchable: true` for it, before any dependent work or question: a stored
file is first verified with `verify-file`, a pasted document is written verbatim to
one file and checked, a structural violation shows every violation with its line
number, problem, and detail, and a flagged line without a `context` verdict refuses
the document. When the consumer resolves flagged lines, it follows
`@sai/policies/block-hygiene-judgment.md` and checks again with the verdicts file;
a `violation` verdict shows its clause, line number, and evidence and is refused, and
a pending line that remains unresolved is refused the same way. `/sai-plan` and
`/sai-backfill` both follow this acceptance criterion and never restate its rules.

**Hygiene.** When a check flags a line, Fetch? `@sai/policies/block-hygiene-judgment.md` and follow it.

**Transport.** The document and its verdicts travel as files, never through a shell
command (no stdin pipe, heredoc, or here-string), on Claude Code and opencode
alike. `change-document.js --help` gives each verb's form; resolve the tool per
`@sai/policies/tool-resolution.md`.

- **Preparing.** Write each document as UTF-8 to its own file in the directory
  `subagent-reports.js open` returns, exactly as it will be displayed, with the
  harness-native file-write tool (`Write` on Claude Code, `write` on opencode);
  `subagent-reports.js put` reads stdin and is not used. The directory is outside the
  repository, so a `/sai-explore` session writes no repository file.
- **Registering and exporting.** Fetch? `@sai/policies/stage-machine-documents.md`
  before a registration, an amendment, or an export, and follow its § Verbs and
  § Document-emit delivery.
- **Receiving.** A worker or coordinator that receives a document requires both the
  `--document-file <absolute path>` and the `--document-hash <sha256>` line and runs
  `verify-file` before dependent work. On a missing, unreadable, unsafe, or
  mismatched file it returns `failed` with no changes, naming the problem, and never
  reconstructs or repairs the document from chat; only after success does it read
  the verified file, as the sole document input. Export anew after every amendment
  and before every fresh dispatch or replacement, and carry the new file and its
  hash as one reference: a previous file is never paired with a new hash. Retain
  transfer directories while any continuation or recovery may need them. The Plan
  hand-off dispatches nothing and carries no hash.
- **Publishing.** The title line of the document is the issue title and the rest is
  the description, with nothing rewritten (`split`). After a completed publication,
  `@sai/policies/backlog-origin-transport.md` gives each stored document its actual
  issue URL as `Backlog origin:`.
