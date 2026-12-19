# Provider-owned destination resolution

Contributor page for adding or changing a `/to-backlog` provider adapter
(`sai/tools/to-backlog-<id>.js`) and its entry in
`skills/universal/to-backlog/providers/registry.json`. Nothing installed reads it.

The registry's default is host-based selection and shared destination resolution.
Keep existing entries unchanged to retain that behavior.

Set `resolution` to `provider` for an adapter that owns destination resolution.
Its `hosts` may be absent: registered host matches win, and otherwise such an
entry is a candidate for an address on an unknown host. Several candidates
require a provider choice. An explicit or configured provider selects its own
resolver before shared host compatibility or repository checks.

Export `resolve({ explicit, config, remotes }, io)`. The inputs are unchanged
destination fields and raw remote addresses; apply explicit fields before
configuration, then remotes. Use `io.run(command, args, input)` for read-only CLI
resolution, passing arguments and content as data. Validate compatibility in
the adapter, not a shared host catalogue. Return `resolved` with the canonical
`repository` and any `project`, or an existing `needs_input`/`unsupported`
outcome. The shared tool attaches the selected provider, instructions and
adapter. A `provider-ambiguous`, `repository-ambiguous`, or `destination-ambiguous` result allows the CLI
wrapper to gather Git remotes and repeat resolution.

For variable cloud hostnames set `classification` to `provider` and export pure
`classify(address)` returning `match` or null. Matches win before host fallback.
Such entries are not unknown-host fallback candidates and reject incompatible
explicit addresses themselves. The same registry selects adapter and references.

Resolution grants no publication authority. Query, confirmation, publication,
origin-update and recovery operations retain their existing contracts. Install
the adapter through the shared `sai-tools` projection and provider references
through the universal skill projection for Claude Code and opencode. Both
harnesses call the shared helper; resolution adds no direct CLI permission.

## Import reference resolution (`from-backlog`)

Contributor guidance for adding or changing a `/from-backlog` provider adapter
(`sai/tools/from-backlog-<id>.js`) and its entry in
`skills/universal/from-backlog/providers/registry.json`. The adapter's accepted
references, statuses, and fields belong in `node sai/tools/from-backlog.js <verb> --help`.

### Selection

The registry's default uses `hosts` or `domainless` for selection, then calls
the adapter's `normalize(value)`. Existing entries retain this behavior.
Under default classification, registered host matches win. For a complete URL
on an unmatched host, entries with `resolution: provider` are fallback
candidates. `hosts` may be absent. Domainless references require an explicit
`domainless` registry declaration.

To own reference classification, set `classification` to `provider` and export
`classify(value)`. It receives the raw trimmed reference, including references
that are not URLs. Return exactly `match` for a direct claim, `fallback` for a
compatibility candidate, or `null` to decline. Classification is pure: inspect
the reference only, with no CLI reads, context lookup, or side effects.

Direct claims win over fallback candidates across both classification modes.
Exactly one candidate in the winning tier is required before context resolution
runs. Classification selects an adapter; it does not validate or resolve the
reference. An adapter with provider-owned classification must validate its raw
reference during resolution. Azure DevOps uses direct claims for Services hosts
and isolated positive IDs; GitHub paths and GitLab host fallback retain their
existing selection. Azure DevOps resolves isolated IDs only with unambiguous
existing organization context, otherwise returning `needs_input` for a full link.

### Issue URL detection

`from-backlog.js detect <registry> --input-file <path>` answers offline whether
one complete `https://` URL has the issue route shape of the provider that
selection would pick: `{verdict: "issue"|"none", provider}`. It uses the same
selection tiers as above, then asks that adapter's pure `issueRoute(value)`,
which inspects the URL only (no CLI, context lookup, or network). A new
provider exports its own `issueRoute`; an adapter without one never detects.

### Context resolution

Set `resolution` to `provider` to export `resolve(value, io)` instead.
Default shared parsing establishes a URL, not compatibility: the selected
resolver validates the raw trimmed reference,
including protocol, credentials, port and issue path, through provider mechanics.

Use `io.run(command, args, input)` for read-only CLI resolution with data
arguments. Return `resolved` with the canonical reference fields used by
`read`, or an existing error outcome. The shared helper attaches provider,
instructions and adapter, and calls `read` only after `resolved`. Resolution
does not import partial content or change origin provenance.

Install adapters through the shared `sai-tools` projection and references
through the universal skill projection for Claude Code and opencode. Both
harnesses use the existing read-only helper permission; no direct CLI grant is
needed.
