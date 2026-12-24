## shared-ai sandbox

Claude Code, OpenSpec, and CodeGraph are installed. shared-ai is not installed by
the image: install it once inside the sandbox with
`npx --allow-git=all github:mmadariaga/shared-ai`, then run `sai-sandbox-check`
to see the tools, the workspace, and the network policy.

The mounted folder is writable and you act without asking for permission. Do not
read or change `.env` files or secrets unless the task requires it.

If the mounted folder is a git worktree, its main repository history is not visible.
