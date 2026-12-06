#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
scratch="$(mktemp -d)"
trap 'rm -rf "$scratch"' EXIT
pushy_ref=fd0fe76474d220f7da4bf9a1a400b038ae81ce68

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
cp -R "$root/web/dist/." "$out/tanks/"
cp -R "$scratch/pushy/web/dist/." "$out/pushy-balloon/"
