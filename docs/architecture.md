# Architecture

One Node.js server (Express) serves the React app, a JSON API, the previews and the MCP endpoint.

```
shared/            types and constants used by both sides
server/
  index.ts         starts the server
  app.ts           assembles middleware and routes
  config.ts        the only place that reads environment variables
  routes/          HTTP only: api, mcp, preview
  middleware/      host and origin checks, error handling
  actions/         every operation, with its zod input schema
  services/        business logic, one file per domain; no HTTP
  lib/             files, HTML editing, errors
  preview/         what is added to a screen on its way to the preview
src/
  api/             server state and actions
  components/      shared UI
  features/        one folder per page
  styles/          theme.css (variables), controls.css (buttons, fields), app.css (layout)
  i18n/            English and Traditional Chinese
tests/             service tests (node:test)
```

Dependencies point one way: routes → actions → services → lib.

## Design system

`services/system.ts` owns the shared store and copies it into projects; `services/seed.ts` creates
it once; `services/compliance.ts` checks screens against it. An operation that changes it goes
through `changeSystem` in `services/workspace.ts`, which records the version and updates every
project.

The web app has two areas, listed in `src/features/shell/pages.ts`: project pages (`#screens`)
and system pages (`#system/tokens`). The system area uses `/preview/~system/`, whose components
screen is built by `preview/sample.ts`.

## Storage

Plain files, no database. `DATA_DIR` holds one folder per project (with its `.map/` history),
`.system/` for the design system and `.current`, the open project.

`services/history.ts` saves the files on every change; `services/rounds.ts` groups those saves into
the versions people see, one per prompt sent. `lib/diff.ts` compares lines for the system history.

## Preview

A screen is shown in a sandboxed frame where project scripts cannot run. `preview/render.ts` adds
the only script on the way out: it marks and selects elements, follows links, applies show, hide
and toggle interactions, marks the chosen tab, forwards shortcut keys and, for map thumbnails,
reports where the clickable elements are. Previews are reloaded only when files change.

## Deployment

`k8s.yaml`: one pod on Docker Desktop Kubernetes, a volume for `DATA_DIR` and an ingress for
`design-map.localhost` (and `localhost/mcp` for agents). The source is handed over as a ConfigMap
and built by an init container, so no image is built.

## Adding an operation

1. Put the logic in a service. Throw `AppError` with a code from `shared/errors.ts` for problems
   the user can fix, and add its translation in `src/i18n/locales/zh-Hant.ts`.
2. Register it in `server/actions/` with `define(description, schema, run)`.
   It is then available as `POST /api/<name>`, and to agents when `mcp: true`.
3. Call it from the web app with `act('<name>', input)`.

## Conventions

- TypeScript strict mode. ESLint and Prettier; settings are in the repo root.
- `sh scripts/check.sh` formats, lints, type-checks and tests inside a pod.
- `sh deploy.sh` builds and deploys to Docker Desktop Kubernetes.
