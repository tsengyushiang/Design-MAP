# Design MAP

Mark up working HTML designs, align with your design system, and generate prompts for AI agents.

**MAP = Mark, Align, Prompt**

## Overview

| Area | Purpose |
|---|---|
| **Projects** (專案) | Overview (every screen and where its links lead), Screens (use them, mark what can be done, comment), Design (the tokens, terminology and components the project has, with how often it uses each component), Spec (the specification, to be read) and Statistics (tool calls over time, and which tools were called and files changed most). Screens also shows what agents are doing, and every message typed to them with the pages it changed. |
| **Design system** (設計規範) | Tokens, Terminology, Components (one variant at a time); projects take a copy. |

```
Draft → Mark → Align → Prompt / MCP → Change (by agent) → Mark again
```

## Design system

Tokens (with a description of when to use each), terminology, base styles, components
(HTML, CSS and JavaScript) and fonts form the design system. A new project takes a copy and keeps it
until you ask your agent to sync it; a project can also make components of its own, kept apart in
`project-components/`. No earlier states are kept, to save space: a change cannot be undone, so
export a project to keep a copy. See [design.md](design.md#design-system).

## Principles

- **No built-in agent.** Agents are external and connect through MCP.
- **No code required.** People work from the preview and ask in comments; agents change the screens.
  There is no code view, only a download button.
- **Deliverable output.** Static HTML, CSS and JavaScript, one folder per feature. The downloaded
  project works when double-clicked, without Design MAP. `map.json` only records the steps of the
  usage guide.
- **Files, no database.**
- **Two languages.** English and Traditional Chinese.

## Run

On Docker Desktop Kubernetes with the [ingress-nginx](https://kubernetes.github.io/ingress-nginx/deploy/)
controller installed: `sh deploy.sh`, then open http://localhost.
Nothing is installed on the host. Projects and the design system are kept in a volume of the
cluster. There is no login, so use it only on a trusted network.

Connect an agent (Claude Code):

```
claude mcp add --transport http design-map http://localhost/mcp
```

A new project's start page shows the same command and a first request to copy, in three steps.

## Develop

`sh scripts/check.sh` formats, lints, type-checks and tests inside a pod. It needs the `design-map`
namespace, so deploy first, and it leaves the pod `dev` for the next run
(`kubectl -n design-map delete pod dev` removes it).

## Docs

- [Architecture](docs/architecture.md)
- [Agent protocol](docs/agent-protocol.md): how agents and the platform work together
- [Design spec](design.md)
- [Review spec](review.md)
- [Feature and test checklist](docs/feature-checklist.md)
