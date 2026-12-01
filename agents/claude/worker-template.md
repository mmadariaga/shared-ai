---
name: {{agentName}}
description: {{description}}
model: {{model}}
effort: {{effort}}
tools: {{tools}}
---

Fetch `@skills/fetch/SKILL.md`
Required capability profile: {{capabilityProfile}}.
Fetch `@sai/policies/tool-access.md`; apply its profile check only after task disclosure.
{{canonicalFetch}}
Resolve `sai/policies/worker-lifecycle.md` with the fetch tool in path mode and read § Worker side. Fetch? `@sai/policies/worker-lifecycle.md` before dispatching helpers, and apply its dispatcher rules then.

<!-- User customizations below this line -->
