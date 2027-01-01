#!/usr/bin/env bash
# <out> from pack.mjs to dl.texpile.com/vendor/texlive-web/<version>/. A published version is never replaced:
# manifest.json goes up last, and its presence stops a second upload.
#   scripts/texlive/web/upload.sh <out> <version>-<build>
# Reads CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID; BUCKET defaults to texpile-releases.
set -euo pipefail
out="$(cd "$1" && pwd)" version="$2"
bucket="${BUCKET:-texpile-releases}"
prefix="vendor/texlive-web/$version"
if npx wrangler@4 r2 object get "$bucket/$prefix/manifest.json" --file "$(mktemp)" --remote > /dev/null 2>&1; then
	echo "$prefix is already published; the app pins it" >&2
	exit 1
fi
# Cloudflare refuses calls that come too fast for about a minute
put() {
	for wait in 70 70 70 0; do
		npx wrangler@4 r2 object put "$bucket/$prefix/$1" --file "$out/$1" --remote --content-type "$2" "${@:3}" && return
		sleep "$wait"
	done
	return 1
}
brotli=(--content-encoding br)
put glyphs.pack application/octet-stream
for engine in pdftex luahbtex xetex; do
	put "$engine.wasm" application/wasm "${brotli[@]}"
	put "$engine.mjs" 'text/javascript; charset=utf-8' "${brotli[@]}"
done
put core.bundle application/octet-stream "${brotli[@]}"
export -f put
export bucket prefix out
find "$out/packages" -name '*.bundle' -printf 'packages/%f\0' |
	xargs -0 -P 4 -I{} bash -euc 'put "$1" application/octet-stream --content-encoding br > /dev/null' _ {}
put manifest.json 'application/json; charset=utf-8' "${brotli[@]}"
