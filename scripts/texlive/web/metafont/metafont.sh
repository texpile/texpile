#!/usr/bin/env bash
# Metafont and gftopk as <out>/metafont.{mjs,wasm}, for the fonts that come as Metafont sources alone. Runs inside
# engine.sh's busytex folder once both sides are configured.
#   metafont.sh <out>
set -euo pipefail
out="$1"
here="$(cd "$(dirname "$0")" && pwd)"
native="$PWD/build/native/texlive/texk/web2c"
source="$PWD/source/texlive/texk/web2c"
make -C "$native" mfini.c mf-pool.c gftopk.c
mkdir -p build/wasm/metafont
b="$(realpath build/wasm)"
cd build/wasm/metafont
cp "$native"/{mfini.c,mf0.c,mf-pool.c,mfcoerce.h,mfd.h,gftopk.c,gftopk.h} .
compile() {
	emcc -Oz -w -DHAVE_CONFIG_H -I. -I"$b/texlive/texk/web2c" -I"$b/texlive/texk" -I"$source" -I"$source/.." "$@"
}
for file in mfini mf0 mf-pool; do compile -c "$file.c"; done
compile -DMFNOWIN -Dmain=metafont_main -c "$source/mfextra.c"
compile -Dmainbody=gftopk_body -c gftopk.c
compile -Dmainbody=gftopk_body -Dmain=gftopk_main -c "$source/lib/main.c" -o gftopk-main.o
emcc -Oz -o "$out/metafont.mjs" "$here/metafont.c" ./*.o "$b/texlive/texk/web2c/lib/lib.a" "$b/texlive/texk/kpathsea/.libs/libkpathsea.a" \
	-lproxyfs.js -sALLOW_MEMORY_GROWTH=1 -sEXIT_RUNTIME=1 -sINVOKE_RUN=0 -sFORCE_FILESYSTEM=1 -sMODULARIZE=1 -sEXPORT_ES6=1 \
	-sENVIRONMENT=worker,node -sEXPORT_NAME=metafont -sEXPORTED_RUNTIME_METHODS='["callMain","FS","ENV","PROXYFS"]'
