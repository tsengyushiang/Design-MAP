# Design MAP

Mark up HTML designs, align with your design system, and generate prompts for AI agents.

**MAP = Mark, Align, Prompt**

## Overview

| Area | Purpose |
|---|---|
| **Projects** (專案) | Screens (preview and comment), History (one version per prompt) and Interaction map. |
| **Design system** (設計規範) | Tokens, Terminology, Components and History (with line changes), shared by all projects. |

```
Draft → Mark → Align → Prompt / MCP → Change (by agent) → Compare → Mark again
```

## Design system

Tokens (with a description of when to use each), terminology, component styles, shared components
and fonts belong to the whole app, and every project must follow them. People and agents can change
them; each change is a version and can be undone. See [design.md](design.md#design-system).

## Principles

- **No built-in agent.** Agents are external and connect through MCP.
- **No code required.** People work from the preview and ask in comments; agents change the screens.
  There is no code view, only a download button.
- **Plain output.** Static HTML and CSS, no JavaScript, ready for front-end implementation. Tabs,
  panels and messages that appear on click are described in `map.json` and played by the preview.
- **Files, no database.**
- **Two languages.** English and Traditional Chinese.

## Run

On Docker Desktop Kubernetes: `sh deploy.sh`, then open http://design-map.localhost.
Nothing is installed on the host. Projects and the design system are kept in a volume of the
cluster. There is no login, so use it only on a trusted network.

Connect an agent (Claude Code):

```
claude mcp add --transport http design-map http://localhost/mcp
```

## Develop

`sh scripts/check.sh` formats, lints, type-checks and tests inside a pod.

## Docs

- [Architecture](docs/architecture.md)
- [Design spec](design.md)
- [Review spec](review.md)
