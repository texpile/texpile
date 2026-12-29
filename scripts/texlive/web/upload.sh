#!/usr/bin/env bash
# <out> from pack.mjs to dl.texpile.com/vendor/texlive-web/<version>/. A published version is never replaced:
# manifest.json goes up last, and its presence stops a second upload.
#   scripts/texlive/web/upload.sh <out> <version>
# Reads CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID; BUCKET defaults to texpile-releases.
set -euo pipefail
out="$(cd "$1" && pwd)" version="$2"
bucket="${BUCKET:-texpile-releases}"
prefix="vendor/texlive-web/$version"
if npx wrangler@4 r2 object get "$bucket/$prefix/manifest.json" --file "$(mktemp)" --remote > /dev/null 2>&1; then
	echo "$prefix is already published; the app pins it" >&2
	exit 1
fi
put() { npx wrangler@4 r2 object put "$bucket/$prefix/$1" --file "$out/$1" --remote --content-type "$2" "${@:3}"; }
brotli=(--content-encoding br)
put glyphs.pack application/octet-stream
put busytex.wasm application/wasm "${brotli[@]}"
put busytex.mjs 'text/javascript; charset=utf-8' "${brotli[@]}"
put core.bundle application/octet-stream "${brotli[@]}"
for file in "$out"/packages/*.bundle; do put "packages/$(basename "$file")" application/octet-stream "${brotli[@]}"; done
put manifest.json 'application/json; charset=utf-8' "${brotli[@]}"
