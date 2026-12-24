# ADR 0374: Run the shared-ai sandboxes on Docker Sandboxes (sbx) instead of an own container

## Status

Accepted.

## Context

People who use shared-ai every day run Claude Code and OpenCode directly on their own machine, where the agents can reach everything the person can. Setting up an isolated environment by hand is hard: it needs both CLIs, their credentials, a network allow list, and the shared-ai prerequisites. The isolation has to keep provider keys on the host, limit the network by default, and give each agent only the credentials it uses.

## Decision

The isolated environment is three Docker Sandboxes (`sbx`) kits, v3 workload kits under `sandboxes/`: `sandboxes/claude` (Claude Code only), `sandboxes/opencode` (OpenCode only), and `sandboxes/both` (both agents). Each kit has a descriptor, a Dockerfile, agent instructions, and a check script (`sai-sandbox-check`). Provider keys stay on the host and reach the sandbox only through the sbx proxy, which injects them into requests; the one credential stored inside a sandbox is the Claude Code subscription sign-in. Each kit declares its own default-deny network allow list, and shared-ai is installed once by the person inside the sandbox.

Three rules follow from how sbx and OpenCode behave:

- Every credential is optional and is declared without `proxyManaged`. With it, sbx sets the key variable even when no key is stored, and the agent takes an unconfigured provider as configured. The image reads `SBX_CRED_<SERVICE>_MODE` and sets the placeholders itself.
- Every `opencode` launch in the image goes through `sai-opencode`. OpenCode runs a background service that keeps the environment of the launch that started it, so the launcher sets the providers and the default model before any OpenCode command runs.
- The OpenAI sign-in stays on the host. sbx writes a file with placeholder tokens, and the launcher imports it into the OpenCode database, because OpenCode reads that file only when it creates the database.

## Alternatives Considered

- An own Docker container extending the clean-install image: rejected because it shares the host kernel, keeps credentials inside, and leaves the network open unless limited by hand.
- The OpenCode project image as base: rejected because it is a minimal Alpine image that lacks almost everything needed.
- A combined sandbox based on Docker's OpenCode template: not used, because it needed more adaptation than the Claude Code base, which passed the proof of concept.

## Consequences

Isolation, credential handling, and the network policy follow sbx, so the kits depend on sbx v3 kit support and on Docker Sandboxes, which is Early Access and has no official support on CachyOS or Arch Linux. Every kit pins OpenSpec and CodeGraph, and the OpenCode kits pin `@opencode/cli`, so the pins are a maintenance point that the repository tests check across kits. sbx adds the hosts of the global policy of the person to the list of a kit, so a kit cannot narrow a permissive global policy.

## Provenance

Change `add-docker-sandbox-kits`, decision "Docker Sandboxes over an own container".
