#!/usr/bin/env bash
# <out> from download.sh to dl.texpile.com/vendor/typst-web/<version>/. A published version is never replaced:
# compiler.mjs goes up last, and its presence stops a second upload.
#   scripts/typst/web/upload.sh <out> <version>
# Reads CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID; BUCKET defaults to texpile-releases.
set -euo pipefail
out="$(cd "$1" && pwd)" version="$2"
bucket="${BUCKET:-texpile-releases}"
prefix="vendor/typst-web/$version"
if npx wrangler@4 r2 object get "$bucket/$prefix/compiler.mjs" --file "$(mktemp)" --remote > /dev/null 2>&1; then
	echo "$prefix is already published; the app pins it" >&2
	exit 1
fi
put() { npx wrangler@4 r2 object put "$bucket/$prefix/$1" --file "$out/$1" --remote --content-type "$2" "${@:3}"; }
brotli=(--content-encoding br)
for notice in LICENSE NOTICE; do put "$notice" 'text/plain; charset=utf-8'; done
for file in "$out"/fonts/*; do put "fonts/$(basename "$file")" application/octet-stream "${brotli[@]}"; done
put compiler.wasm application/wasm "${brotli[@]}"
put compiler.mjs 'text/javascript; charset=utf-8' "${brotli[@]}"
