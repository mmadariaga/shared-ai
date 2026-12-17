# Prepare for a caller and act on a supplied answer

A workflow may drive this skill in two steps. Caller mode publishes nothing until
an answer bound to the exact proposal arrives.

## Prepare for a caller

Run sections 1–2 and the review requirements of section 3 (or the slice-set
branch's proposal) and return the full publication proposal instead of asking:
destination, repository and visibility, final title and description (or the
complete parent and children), the baseline version for an update, the
confirmation token, and the confirm / edit / cancel question the selected branch
would ask. Publish nothing, create no destination, and write no remote state.

After a publication this mode prepared, return the verified result to the caller
as the tool returned it, including `issue.url` or the complete `correspondence`.

## Act on a supplied answer

A supplied answer is an explicit user answer that the workflow collected for the
exact proposal this skill prepared. Act on it only when it binds that proposal:
the same destination, the same final content, the same baseline version, and the
same confirmation token. Then:

- confirm continues at section 4 with the unchanged token;
- cancel ends without publication;
- edit returns to inspection and asks a full confirmation of the edited proposal
  with the branch's own question, never with a supplied answer.

On a mismatch or a missing answer, ask the branch's question yourself, as a
standalone run does. A supplied answer from a prior general grant, unattended
mode, or any answer to a different question is not confirmation. A proposal that
reports `auto_approve: true` needs no supplied answer (section 3,
"Auto-approved publication").

**Complete when:** the prepared proposal is returned with nothing published, or a
supplied answer bound to it has been acted on.
