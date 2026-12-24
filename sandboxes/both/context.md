## shared-ai sandbox

Claude Code, OpenCode, OpenSpec, and CodeGraph are installed. shared-ai is not
installed by the image: install it once inside the sandbox with
`npx --allow-git=all github:mmadariaga/shared-ai`, then run `sai-sandbox-check`
to see the tools, the agents, the workspace, and the network policy.

`opencode` sets the default model of the configured providers (OpenCode Go first,
then OpenAI). With neither, choose the model inside OpenCode. Claude Code starts by default.

When one agent is missing or not signed in, shared-ai uses the other one and warns.

The mounted folder is writable and you act without asking for permission. Do not
read or change `.env` files or secrets unless the task requires it.

If the mounted folder is a git worktree, its main repository history is not visible.
