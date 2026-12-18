# Ratings block overflow

The final description exceeds the provider's limit. Choose whether to shorten
the other text or move the complete, unchanged ratings block to a managed comment.
This authoring option applies to GitHub, GitLab and Azure DevOps; relocation is
optional, never automatic. Azure's local maximum is 4000 UTF-16 units, measured
with JavaScript `description.length`, including Markdown and closing references.
Other providers gain no local limit: use their actual documented or reported
limit as overflow evidence, not an invented value. A description that still
exceeds its limit needs further editing. Never truncate or summarize the block.

When using a comment, remove the block from the description yourself and pass
`risk_placement:"comment"`, `risk_block` (the complete block), and
`description_overflow:{length,limit}` (the original oversized draft, before the
tool adds closing references; Azure's limit is exactly 4000) to
`query` and `publish`. The tool executes this allocation; it does not move
text. The final composed description must fit the supplied overflow limit,
including any tool-added closing references. The accepted original length and
limit are part of the approved proposal and must stay unchanged at publication.
Managed comments carry `<!-- sai-to-pr:inherent-risk -->` and belong to
the authenticated author. On update the tool reuses that author's single marked
comment; ambiguity needs clarification. Moving back to the description replaces
the managed comment's block with a location notice, preserving other comments.
