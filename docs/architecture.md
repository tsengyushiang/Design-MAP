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
| `project` | Creates, finds and deletes project folders |
| `workspace` | The open project, the state the app reads, changes to the system |
| `templates` | What a new project and system start with, and the rules for agents |
| `readme` | Keeps the rules in a project's README current |
| `tokens`, `terminology` | The two YAML files; a project's own token values |
| `comments` | Comments and the prompts made of them |
| `prompts` | What was typed to agents, the calls made for it, failed calls |
| `seen` | Refuses a write over a change the agent has not read |
| `kit` | What an agent needs to start writing |
| `snapshot` | What a call changed, and page revisions |
| `archive` | The `.designmap` file |
| `delivery` | The download for developers; takes its words from `src/i18n/locales` |
| `migrate` | Moves projects and systems of earlier releases to feature and component folders |

The web app has two areas, listed in `src/features/shell/pages.ts`: project pages (`#p/<name>/<page>`;
`#overview`, the first, is the home, and an address without a project is given the open one) and system
pages (`#system/components`). Each request says which project it is for. The system area previews
files under `/preview/~system/`.

## Storage

Plain files, no database. `DATA_DIR` holds one folder per project (with its records in `.map/`),
`.system/` for the design system and `.current`, the open project.

No earlier states are kept. `services/snapshot.ts` compares the files before and after a call, to
record what it changed. `services/delivery.ts` zips a project for download and
`services/archive.ts` writes and reads the `.designmap` file that holds a whole project.

## Speed

Every state read looks at all pages, so what a page's source parsed to is kept (`lib/html.ts`; the
trees are only read) and what is the same for every page is read once per pass. The state carries the
calls of the latest ten messages; the history fetches `/api/history`. The app reads the state one at
a time.

## Preview

A page is shown in a sandboxed frame without an origin, where the project's scripts run. Its
content security policy lets it load from this server, `data:` and `blob:` only and connect nowhere;
the app's own policy keeps the frame from going elsewhere.
`preview/render.ts` adds one script first in the head on the way out. While annotating or frozen it
catches events before the project hears them. It locates and marks elements (again when the page
changes), holds states, delays timers while frozen, replays the clicks of a comment, forwards
shortcut keys and reports which screen a link led to. It also stands in for `localStorage`, which a
page without an origin does not have; what is stored there is kept in the frame's name and by the
app, for the next page. A project's preview is reloaded only when the revision of the
page shown changes (`pageRevisions` in `services/snapshot.ts`); the script reports the scroll
position and takes it back after such a reload. Asked to, the script tells a short print of how the
page renders, which 「全部狀態」 compares with that of the page under `~before/`
(`services/before.ts`).

## Rendering on the server

The server has no layout engine: `services/browser.ts` drives a headless Chromium beside it
(`BROWSER_URL`) over the DevTools protocol, with no library, and opens at most 5 tabs at a time
over all requests. `services/layout.ts` measures layouts with it, and `services/changes.ts`
(`GET /api/changes`) compares the print of each screen and state with that under `~before/`,
keeping the answer until a file differs. Asked for
detail, the preview's print names each element (by ID and repeated item, or its place under one),
and `differing` in that service picks those to frame; the app hands their keys back to the preview. What measuring finds are codes with numbers and names
(`shared/layout.ts`): agents get them in English, the app translates them, and
`services/layoutResults.ts` keeps them for as long as the screen is as measured. Every request of a page is intercepted
and answered by the server's own preview code, and the browser resolves no host name, so the
project's scripts reach nothing. `preview/measure.ts` runs in the page: it measures the page as it
loaded, then changes it (long text, sent entries, copied rows) and measures again, with navigations
aborted so that the page stays. `services/coverage.ts` names what a screen has to show beside how
it starts and asks each state's page for it. A declared state is told to the preview by the query
and hash of `shared/state.ts`; its sample storage lives in that page only. `lib/plain.ts` reads
pages without the generated attributes and puts them back after an edit written so.

## Deployment

`k8s.yaml`: one pod on Docker Desktop Kubernetes, a volume for `DATA_DIR` and an ingress for
`localhost` (the app, and `/mcp` for agents). The source is handed over as a ConfigMap
and built by an init container, so no image is built. That container also runs the type check and
the tests: a failure fails the deployment. The volume is 1 Gi, there is one pod, and it is replaced
rather than rolled, so an update interrupts for a moment. A second container, `browser`
(`chromedp/headless-shell`, about 240 MB to download and 830 MB on disk, limited to 512 Mi of
memory), renders screens for `check_screens` and for the list of what changed; the init container hands it Noto Sans TC, which the
image lacks. `kubectl delete -f k8s.yaml` removes
everything, data included: export what is to be kept first. `/healthz` answers the health check
whatever the host name. A request body is at most 40 MB (an import file 200 MB).

## Settings

Read in `server/config.ts` from the environment:

| Variable | Meaning | Default |
|---|---|---|
| `PORT` | Port listened on | 4310 |
| `HOST` | Address listened on | `127.0.0.1` |
| `DATA_DIR` | Folder of projects and the design system | none: the system is in `~/.design-map/system` |
| `ALLOWED_HOSTS` | Host names answered to, separated by commas | `127.0.0.1:<PORT>,localhost:<PORT>` |
| `BROWSER_URL` | DevTools address of a headless browser for layout measuring | none: not measured |
| `SEED_PROJECT` | The project whose design wins when the system is first made | none |

## Adding an operation

1. Put the logic in a service. Throw `AppError` with a code from `shared/errors.ts` for problems
   the user can fix, and add its translation in `src/i18n/locales/zh-Hant.ts`.
2. Register it in `server/actions/` with `define(description, schema, run)`.
   It is then available as `POST /api/<name>`, and to agents when `mcp: true`.
3. Call it from the web app with `act('<name>', input)`.

## Conventions

- TypeScript strict mode. ESLint and Prettier; settings are in the repo root.
- `sh scripts/check.sh` formats, lints, type-checks and tests inside a pod, and copies the formatted
  files and `package-lock.json` back over yours.
- `sh deploy.sh` builds and deploys to Docker Desktop Kubernetes.
