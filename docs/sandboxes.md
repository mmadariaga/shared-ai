# Isolated sandboxes

Run shared-AI inside a Docker Sandboxes (`sbx`) sandbox for daily work. The agents
then reach only the folder you mount and the network hosts you allow, and
your provider keys stay on the host. Three kits cover the agents you use:

| Kit | Folder | Agents | Starts with |
|-----|--------|--------|-------------|
| Claude Code only | `sandboxes/claude` | Claude Code | `claude --dangerously-skip-permissions` |
| OpenCode only | `sandboxes/opencode` | OpenCode | `sai-opencode` |
| Both | `sandboxes/both` | Claude Code and OpenCode | Claude Code; run `opencode` for OpenCode |

To open OpenCode in the running `both` sandbox: `sbx exec -it <sandbox> opencode`.

Every kit installs OpenSpec, CodeGraph, and the agents. It does not install shared-AI:
you install it once inside the sandbox (see [Install shared-AI](#install-shared-ai)).

## Requirements

- `sbx` (Docker Sandboxes) with kit support. The kits were validated with `sbx` 0.57.0.
- Docker Sandboxes is Early Access.
- The project's `sandboxes/` folder, which `setup` fills with the kits (see [Start a sandbox](#start-a-sandbox)).

## Terminology

- **Kit**: a folder that `sbx` builds into a sandbox image, with a descriptor (`*.yaml`), a Dockerfile, and the agent instructions.
- **Proxy**: the host component that adds your keys to requests. The sandbox sees only a placeholder value.
- **Allow list**: the hosts a kit opens for its sandbox (see [Network access](#network-access)).

## Store the provider keys

Keys live on the host. Store the ones you use before you create the sandbox; each
provider is optional, and a sandbox starts and works with the providers you configured.

```bash
# Claude Code API key (not needed with a Claude subscription). OpenCode uses it too.
sbx secret set anthropic

# OpenAI for OpenCode: a ChatGPT subscription, or an API key without --oauth
sbx secret set openai --oauth

# OpenCode Go
printf '%s' "$OPENCODE_GO_KEY" | sbx secret set-custom --host opencode.ai --env OPENCODE_API_KEY --value-stdin
```

The OpenCode kits also take the API keys of the other providers that `sbx` has a service
for: `google`, `groq`, `mistral`, `nebius`, `openrouter`, and `xai`. Only OpenCode Go and
the ChatGPT sign-in were tested with real accounts.

Stored secrets apply from the first start, with nothing copied by hand. `sbx` gives a
credential to a kit only with your approval: create the first sandbox from a terminal and
accept the credentials it lists. When it prints `no binding authorizes <service>`, the
sandbox started without that credential. To add a provider later, store its key, then remove
the sandbox and create it again.

The Claude Code subscription sign-in (`/login`) is the one credential stored inside the
sandbox (see [Lifecycle](#lifecycle)).

## Start a sandbox

On the host, run `setup` once for the project before the first sandbox. It copies the three
kits into `sandboxes/` of the project, so you can start a sandbox from the project root:

```bash
npx --allow-git=all github:mmadariaga/shared-ai setup .
sbx run ./sandboxes/claude
sbx run ./sandboxes/opencode --name sai-opencode
sbx run ./sandboxes/both
```

The project folder is the main workspace and is mounted at the same path inside the sandbox.
To run the agent against a git worktree, see [Git worktrees](#git-worktrees).

**Kit copies.** `setup` asks before it overwrites a kit that differs from the published one,
and shows the differences first; the default answer is no, so your local changes, such as the
allowed hosts, survive. The question is per kit, because the files of a kit depend on each
other. Without a terminal, `setup` keeps the differing kits and finishes. Files you add and
other folders under `sandboxes/` are not touched. `uninstall` keeps the copies. A copy goes out
of date until you run `setup` again.

**Read-only kits.** The agent can edit the kit copies in the writable project folder, including
the network allow list. To protect them, mount `sandboxes/` read-only as a second folder. The
`.` is required, because the first path is the main workspace:

```bash
sbx run ./sandboxes/claude . ./sandboxes:ro
```

Update read-only kits by running `setup` on the host: `setup` inside that sandbox cannot write them.

## Install shared-AI

Open a shell in the sandbox with `sbx exec -it <sandbox> bash`. In the project folder,
install shared-AI once, then set up each project as usual:

```bash
npx --allow-git=all github:mmadariaga/shared-ai
npx --allow-git=all github:mmadariaga/shared-ai setup .
```

In a single-agent sandbox, choose only the agent it has. Restart the agent afterwards.

Then run `sai-sandbox-check` to confirm the tools, the agents, the mounted folder,
and the network policy. The check exits with status 1 when a required tool is missing,
the folder is not writable, an allowed host is blocked, or a blocked host is reachable.
It probes a provider only when it is configured, and shows that its host is reachable, not
that your key is valid.

## Permissions and what the agents can change

The mounted folder is writable, and the agents run without asking for permission.
They can read and change everything in that folder, including `.env` files and any
secrets stored there. Keep secrets outside the mounted folder when you can.

## Network access

The network is blocked by default, and each kit allows only what its agents need. A kit
does not depend on your global `sbx` policy, but `sbx` adds the hosts that policy allows, and
the `balanced` policy allows many. For the lists below alone, use the `deny-all` global
policy; `sbx policy ls <sandbox>` shows what applies.

| Host | Claude Code | OpenCode | Both | Why |
|------|:-----------:|:--------:|:----:|-----|
| `api.anthropic.com` | yes | yes | yes | Anthropic API |
| `claude.ai`, `platform.claude.com` | yes | | yes | Claude Code sign-in |
| `opencode.ai` | | yes | yes | OpenCode Go provider |
| `models.opencode.ai` | | yes | yes | OpenCode model catalog |
| `api.openai.com` | | yes | yes | OpenAI with an API key |
| `auth.openai.com`, `chatgpt.com` | | yes | yes | OpenAI with a ChatGPT subscription |
| `generativelanguage.googleapis.com`, `api.groq.com`, `api.mistral.ai`, `api.tokenfactory.nebius.com`, `openrouter.ai`, `api.x.ai` | | yes | yes | The other API-key providers |
| `registry.npmjs.org` | yes | yes | yes | Installer and package registry |
| `github.com`, `codeload.github.com`, `raw.githubusercontent.com` | yes | yes | yes | Installer (`github:` source) and the version check of `doctor` |

## Model choice (OpenCode)

In the sandbox, `opencode` runs `sai-opencode`, which sets the default model from the
providers you configured:

1. OpenCode Go configured: `opencode-go/deepseek-v4.1-flash`.
2. Otherwise OpenAI configured: `openai/gpt-5.6-luna`.
3. Neither: no default; choose the model inside OpenCode.

The default applies to each launch through `OPENCODE_CONFIG_CONTENT`; your OpenCode
configuration files are not changed.

## Lifecycle

- **Stop and start** keep the Claude Code sign-in and the shared-AI installation:

  ```bash
  sbx stop sai-opencode
  sbx run --name sai-opencode
  ```

- **Remove** deletes the sandbox, its sign-in, and its installation:

  ```bash
  sbx rm sai-opencode
  ```

  Then install shared-AI again and repeat `/login` in Claude Code if you use it. Stored
  host secrets still apply on the first start of the new sandbox.

## Git worktrees

When the mounted folder is a git worktree, the sandbox does not see the history of its
main repository. To give the agents that history, mount the main repository as a second
folder. Run the command from the root of the main repository, where `setup` copied the kits:

```bash
sbx run ./sandboxes/both ~/src/my-project-worktree ~/src/my-project
```

Without the second folder, the installer also installs no project wrapper in a worktree.

## Pinned versions

| Tool | Version | Kits |
|------|---------|------|
| OpenSpec (`@fission-ai/openspec`) | 2.4.2 | all |
| CodeGraph (`@colbymchenry/codegraph`) | 1.6.7 | all |
| OpenCode (`@opencode/cli`) | 2.6.7 | `opencode`, `both` |

Change a pin in the `args` defaults of the kit descriptor. The repository tests check that the
pins match across kits.

## Limits

With `sbx` 0.57.0, the three kits were created and `sai-sandbox-check` passed in each. OpenCode
answered with OpenCode Go and with the ChatGPT sign-in, and the shared-AI installer and `doctor`
finished without errors in both single-agent sandboxes. The Claude Code `/login` and the
API-key providers were not run with a real account.
