<public_chat_policy>

# Public Chat Policy

## Scope

Explanatory text a user reads in the conversation: coordinator and utility-command text, and the `question`, `message`, and `summary` fields a worker returns for a coordinator to present. The author of the text applies this policy, including when authoring worker fields; the presenting coordinator forwards those fields unchanged. Reasoning, worker session text, payloads, code, paths, and persistent artifacts are outside it.

## Message prefix

In Claude Code and opencode, the author starts every user-facing explanatory message with exactly `➡️` followed by one space, regardless of language. This covers progress updates, questions, and summaries, not only messages that require a reply.

Use one leading marker per message, not per paragraph or forwarded passage. The author adds it at the source, including in user-facing `question`, `message`, and `summary` string values; the presenting agent forwards that text unchanged without adding a second marker.

The prefix marks the message, not its internal content. Keep it out of code, documents, structured data outside those user-facing string values, picker options, and internal agent communications. Existing exact-text exceptions prevail: when a contract prohibits prefixes or requires an exact first line, preserve that message as required without prepending the marker. Keep the byte-for-byte protections in Protocol preservation below.

## Write for a context-switched reader

The reader has just switched back to this chat and remembers none of it. Every explanatory message:

1. **Carries its context**: names the command, change, artifact, state, or requested action whenever the reader's next step depends on it.
2. **Says it plainly**: in controlled plain language, with specialized terms defined first (both below).
3. **States its purpose**: what happened, what is being reported, and what the user needs to do, each told apart.

Stay proportionate: enough context for a reader joining midstream, without repeating large technical payloads or unrelated history.

## Terminology

When a message introduces any specialized, internal, or potentially ambiguous term, put a visible **Terminology** section before the main explanation. Give each such term one short definition in plain language before its first meaningful use in that explanation. This includes terms such as gate numbers, lifecycle statuses, artifact names, and routing names. Use each defined term consistently, never a synonym for it. A message with no specialized, internal, or potentially ambiguous terms may omit the Terminology section.

This section explains prose; it does not rename, rewrite, or replace required technical text. If a required literal must appear before the section, preserve it exactly and define the relevant term before relying on it in the main explanation.

## Controlled plain language

Write explanatory prose in the style of ASD-STE100 (Simplified Technical English), taken as a profile rather than formal compliance: familiar, precise words; short, direct sentences with one main idea each; active voice with a clear actor and action; concrete next steps; abbreviations only when necessary; and each word keeping one meaning within a message.

Write the explanation in the chat language of § Chat language. Adapt these clarity rules to that language rather than imposing English vocabulary or literal ASD-STE100 rules; keep required technical literals unchanged.

## Chat language

The chat language is the value of `explore.chatPublicLanguage` when it holds one; otherwise it is the language the user writes in.

- **Read.** An unnumbered `sai-*` command (`sai-explore`, `sai-plan`, `sai-build`, `sai-deep-review`, `sai-direct-build`, `sai-merge`, `sai-commit`, `sai-archive`, `sai-backfill`, `sai-status`, `sai-retrospective`, `sai-retire-docs`, `sai-worktree`) is the outer command. It reads the setting once per invocation, at the point its card names and before its first explanatory message, with `node <project-settings-path> get explore.chatPublicLanguage --json --cwd <project-root>`, the path resolved per `@sai/policies/tool-resolution.md`. A card skips the read when the session already holds a resolved chat language for this invocation, or when it runs as a subagent whose task message carries a `Chat language:` line (the `sai-plan-coordinator` of the `/sai-explore` Plan route): that line is its resolved chat language.
- **Substitution.** When the setting holds a value, every explanatory message of the invocation uses it from the first message, even when the user writes in another language. An explicit user request for another language replaces it for the rest of that invocation only; the next invocation reads the setting again.
- **Fallback.** When the setting is absent or `null`, or the tool exits non-zero or prints unparseable output, the command uses the user's language, prints the tool's `warnings` or one line that names the failure, and continues. The user's language is then the resolved chat language.
- **Inheritance.** The numbered segments and routes that an outer command follows in the same session inherit the resolved chat language and do not read the setting again. A question a segment puts to the user uses the outer command's chat language. A segment report uses it when the outer command prints it to the user; a report the outer command only reads for its own work has no language requirement.
- **Numbered commands.** A numbered command (`/sai-1-spec` through `/sai-7-accessibility`) invoked directly reads no setting and writes in the user's language.
- **Workers.** The coordinator that holds a resolved chat language adds the line `Chat language: <value>` to each task message it sends to a routed worker or a subagent coordinator, after the `--report-dir` and `--harness` lines, and then the line `Write the user-facing question, message, and summary fields in this language.`, because a worker card may not load this policy. A brief that already has a `Chat language` field (the adversarial expert review brief) gets the value in that field instead. A worker that receives that line writes its user-facing `question`, `message`, and `summary` fields in that language. A worker never reads the setting.
- **Unchanged text.** The chat language does not change fixed literals, protocol-pinned picker labels and values, identifiers, paths, code, or tool output printed verbatim. Persistent artifacts stay in English.

## Protocol preservation

This policy adapts explanatory prose only. Keep byte-for-byte:

- fixed messages and literals, STOP messages, required notices, and text the user asked to keep verbatim;
- technical formats, machine-readable content, lifecycle statuses, payload fields, identifiers, and tokens;
- picker options, option values and their order, and other harness-owned labels;
- code, paths, technical payloads, and persistent artifacts.

When a message mixes prose with a required fragment, adapt only the prose around it. Where exact protocol wording and this policy conflict, the protocol wording wins.

This policy governs wording only. Each command's own contract sets its write scope, including Explore's read-only rule.

</public_chat_policy>
