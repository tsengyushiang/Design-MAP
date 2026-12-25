#!/bin/sh
# Deploys to Docker Desktop Kubernetes. Install, test and build all run inside the pod.
set -e
cd "$(dirname "$0")"
k="kubectl --context docker-desktop"

$k apply -f k8s.yaml
# kubectl on Windows cannot read binary data from a pipe, so go through a file.
tar czf .source.tgz package.json package-lock.json tsconfig.json vite.config.ts index.html shared server src tests
trap 'rm -f .source.tgz' EXIT
# Not "apply": it keeps a copy of what it applied in an annotation, which the source has outgrown.
source="create configmap source --from-file=source.tgz=.source.tgz"
$k -n design-map $source --dry-run=client -o yaml | $k -n design-map replace -f - ||
  $k -n design-map $source
$k -n design-map rollout restart deploy/design-map
$k -n design-map rollout status deploy/design-map --timeout=300s
