#!/usr/bin/env bash
# The Typst compiler for the browser (typst.ts, Apache-2.0) and the fonts Typst embeds, as <out> for upload.sh
#   scripts/typst/web/download.sh <typst.ts version> <typst-assets version> <out>
set -euo pipefail
compiler="$1" assets="$2"
mkdir -p "$3"
out="$(cd "$3" && pwd)"
dir="$(mktemp -d)"
curl -fsSL --retry 3 "https://registry.npmjs.org/@myriaddreamin/typst-ts-web-compiler/-/typst-ts-web-compiler-$compiler.tgz" | tar -xz -C "$dir"
curl -fsSL --retry 3 "https://static.crates.io/crates/typst-assets/typst-assets-$assets.crate" | tar -xz -C "$dir"
# the stubs it builds from strings, which the page's Content-Security-Policy refuses; typst.worker.ts sets its own in their place
sed -e 's/new Function(getStringFromWasm0(arg0, arg1), getStringFromWasm0(arg2, arg3))/(path) => path/' \
	-e 's/new Function(getStringFromWasm0(arg0, arg1))/() => 0/' "$dir/package/pkg/typst_ts_web_compiler.mjs" > "$out/compiler.mjs"
if grep -q 'new Function' "$out/compiler.mjs"; then
	echo "typst.ts $compiler builds functions in another way" >&2
	exit 1
fi
cp "$dir/package/pkg/typst_ts_web_compiler_bg.wasm" "$out/compiler.wasm"
cp "$dir/typst-assets-$assets/LICENSE" "$dir/typst-assets-$assets/NOTICE" "$out/"
mkdir -p "$out/fonts"
for font in LibertinusSerif-{Regular,Bold,Italic,BoldItalic}.otf NewCMMath-Regular.otf DejaVuSansMono{,-Bold}.ttf; do
	cp "$dir/typst-assets-$assets/files/fonts/$font" "$out/fonts/"
done
node -e '
const { readFileSync, writeFileSync } = require("node:fs"), zlib = require("node:zlib");
for (const file of process.argv.slice(1)) writeFileSync(file, zlib.brotliCompressSync(readFileSync(file)));
' "$out"/compiler.* "$out"/fonts/*
