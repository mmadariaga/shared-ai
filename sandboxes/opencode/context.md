## shared-ai sandbox

OpenCode, OpenSpec, and CodeGraph are installed. shared-ai is not installed by
the image: install it once inside the sandbox with
`npx --allow-git=all github:mmadariaga/shared-ai`, then run `sai-sandbox-check`
to see the tools, the workspace, and the network policy.

`opencode` sets the default model of the configured providers (OpenCode Go first,
then OpenAI). With neither, choose the model inside OpenCode.

The mounted folder is writable and you act without asking for permission. Do not
read or change `.env` files or secrets unless the task requires it.

If the mounted folder is a git worktree, its main repository history is not visible.
