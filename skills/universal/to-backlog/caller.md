# Prepare for a caller and act on a supplied answer

A workflow may drive this skill in two steps. Caller mode publishes nothing until
an answer bound to the exact proposal arrives.

## Prepare for a caller

Run sections 1–2 and the review requirements of section 3 (or the slice-set
branch's proposal). For creation return the full publication proposal, including
the complete parent and children for a new set even under an origin. For a single
or published-set update, return the contents of `review_file` unchanged instead,
with `baseline_digest` for a single update. Return the confirmation token and the
branch's confirm / edit / cancel question instead of asking it. Publish nothing,
create no destination, and write no remote state.

After a publication this mode prepared, return the verified result to the caller
as the tool returned it, including `issue.url` or the complete `correspondence`.

## Act on a supplied answer

A supplied answer is an explicit user answer that the workflow collected for the
exact proposal this skill prepared. Act on it only when it binds that proposal:
the same destination, the same final content, the same baseline version where applicable, and the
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
