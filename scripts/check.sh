#!/bin/sh
# Formats, lints, type-checks and tests inside a pod. Nothing is installed on the host.
# Formatted files and the lock file are copied back.
set -e
cd "$(dirname "$0")/.."
export MSYS_NO_PATHCONV=1
k="kubectl --context docker-desktop -n design-map"
files="package.json tsconfig.json vite.config.ts eslint.config.js .prettierrc .prettierignore index.html shared server src tests"
[ -f package-lock.json ] && files="$files package-lock.json"

if ! $k get pod dev >/dev/null 2>&1; then
  $k run dev --image=node:24-slim --restart=Never --command -- sleep infinity
fi
$k wait --for=condition=Ready pod/dev --timeout=180s >/dev/null
# Start from the current files, but keep the installed packages.
$k exec dev -- sh -c 'mkdir -p /work && cd /work && find . -mindepth 1 -maxdepth 1 ! -name node_modules -exec rm -rf {} +'
tar czf - $files | $k exec -i dev -- tar xzf - -C /work
status=0
$k exec dev -- sh -c 'cd /work && npm install --no-audit --no-fund && npm run format --silent && npm run lint && npm run typecheck && npm test' || status=$?
$k exec dev -- sh -c "cd /work && tar czf - $files package-lock.json 2>/dev/null" > .check.tgz
tar xzf .check.tgz
rm .check.tgz
exit $status
