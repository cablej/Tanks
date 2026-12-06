#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
scratch="$(mktemp -d)"
trap 'rm -rf "$scratch"' EXIT
pushy_ref=4903cfa3c322fad493ec448496008d8e7b5f8b7c

curl --fail --silent --show-error --location --max-time 60 \
  "https://codeload.github.com/cablej/Pushy-Ballon/tar.gz/$pushy_ref" \
  --output "$scratch/pushy.tar.gz"
mkdir "$scratch/pushy"
tar -xzf "$scratch/pushy.tar.gz" --strip-components=1 -C "$scratch/pushy"

npm --prefix "$root/web" run build
npm --prefix "$scratch/pushy/web" ci
npm --prefix "$scratch/pushy/web" run build

out="$root/arcade/dist"
mkdir -p "$out/tanks" "$out/pushy-balloon"
cp "$root/arcade/index.html" "$out/index.html"
cp -R "$root/arcade/assets" "$out/"
cp -R "$root/web/dist/." "$out/tanks/"
cp -R "$scratch/pushy/web/dist/." "$out/pushy-balloon/"
