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
it once; `services/compliance.ts` checks pages against it. An operation that changes it goes
through `changeSystem` in `services/workspace.ts`; projects take the change over when they are
synced.

| Service | What it does |
|---|---|
| `components` | Demo pages and variants; writes copies on pages, matched by `data-map-key` |
| `library` | What agents do with components, with their warnings |
| `pages` | Adds the links a page needs to shared files |
| `screens` | Feature folders and `index.html` |
| `map` | Steps of the usage guide |
| `spec` | The pages of the project specification |
| `turns` | The short id that stands for a user's message in later calls |
| `files` | `update_file`, `edit_file`, `delete_file`, `upload_asset`, `import_project` |
| `check` | Keys, paths, broken references and steps |
| `migrate` | Moves projects and systems of earlier releases to feature and component folders |

The web app has two areas, listed in `src/features/shell/pages.ts`: project pages (`#screens`)
and system pages (`#system/components`; a project's as `#p/<name>/<page>`, and each request says which project it is for). The system area previews files under `/preview/~system/`.

## Storage

Plain files, no database. `DATA_DIR` holds one folder per project (with its records in `.map/`),
`.system/` for the design system and `.current`, the open project.

No earlier states are kept. `services/snapshot.ts` compares the files before and after a call, to
record what it changed, and zips a project for download. `services/archive.ts` writes and reads the
`.designmap` file that holds a whole project.

## Speed

Every state read looks at all pages, so what a page's source parsed to is kept (`lib/html.ts`; the
trees are only read) and what is the same for every page is read once per pass. The state carries the
calls of the latest ten messages; the history fetches `/api/history`. The app reads the state one at
a time.

## Preview

A page is shown in a sandboxed frame without an origin, where the project's scripts run.
`preview/render.ts` adds one script first in the head on the way out. While annotating or frozen it
catches events before the project hears them. It locates and marks elements (again when the page
changes), holds states, delays timers while frozen, replays the clicks of a comment, forwards
shortcut keys and reports which screen a link led to. It also stands in for `localStorage`, which a
page without an origin does not have; what is stored there is kept in the frame's name and by the
app, for the next page. A project's preview is reloaded only when the revision of the
page shown changes (`pageRevisions` in `services/snapshot.ts`); the script reports the scroll
position and takes it back after such a reload.

## Deployment

`k8s.yaml`: one pod on Docker Desktop Kubernetes, a volume for `DATA_DIR` and an ingress for
`localhost` (the app, and `/mcp` for agents). The source is handed over as a ConfigMap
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
