#!/usr/bin/env bash
# The browser's pdfLaTeX engine: busytex's pdfTeX, bibtex8, makeindex and kpathsea applets, built with Emscripten from
# TeX Live's source, as <out>/busytex.mjs and <out>/busytex.wasm.
#   scripts/texlive/web/engine.sh <texlive-source.tar.xz> <out>
# WORK keeps the checkouts and the build between runs; a fresh temporary folder otherwise.
set -euo pipefail
source_tar="$(realpath "$1")"
mkdir -p "$2"
out="$(cd "$2" && pwd)"
here="$(cd "$(dirname "$0")" && pwd)"
work="${WORK:-$(mktemp -d)}"
emsdk_version=6.0.6
busytex_commit=2beec8babad2f00b0429b548f51afcbcd8a53eb4
export GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null

if [ ! -d "$work/emsdk" ]; then git clone -q https://github.com/emscripten-core/emsdk "$work/emsdk"; fi
"$work/emsdk/emsdk" install "$emsdk_version" > /dev/null
"$work/emsdk/emsdk" activate "$emsdk_version" > /dev/null
# shellcheck disable=SC1091
source "$work/emsdk/emsdk_env.sh" > /dev/null 2>&1

if [ ! -d "$work/busytex" ]; then
	git clone -q https://github.com/busytex/busytex "$work/busytex"
	git -C "$work/busytex" checkout -q "$busytex_commit"
	# globals pdfTeX gained after busytex's TeX Live 2023, which would clash with the other engines' copies
	sed -i 's/^PDFTEX_REDEFINE = /PDFTEX_REDEFINE = zisbitset savearitherror outputcanend oldselectorignorederr /' "$work/busytex/Makefile"
	# names busytex's ICU options misspell
	sed -i 's/PKGDATA_OPTS="$(PKGDATAFLAGS_IC)"/PKGDATA_OPTS="$(PKGDATAFLAGS_ICU_wasm)"/; s/PKGDATA_OPTS="$(PKGDATAFLAGS_ICU)"/PKGDATA_OPTS="$(PKGDATAFLAGS_ICU_native)"/' "$work/busytex/Makefile"
	mkdir -p "$work/busytex/source/texlive"
	tar -xJf "$source_tar" -C "$work/busytex/source/texlive" --strip-components=1
	find "$work/busytex/source/texlive" > "$work/busytex/source/texlive.txt"
fi
cd "$work/busytex"
export MAKEFLAGS="-j$(nproc)"

# pdfTeX's C comes from tangle and web2c built natively, and ICU's data from native tools, so the native side builds first
for target in native wasm; do
	b="build/$target"
	make "$b/texlive.configured"
	# bibtex-x builds bibtexu beside bibtex8, which needs ICU
	make "$b/texlive/libs/icu/icu-build/lib/libicuuc.a"
	make "$b/texlive/libs/zlib/libz.a" "$b/texlive/libs/libpng/libpng.a" "$b/texlive/libs/xpdf/libxpdf.a"
	make "$b/texlive/texk/kpathsea/.libs/libkpathsea.a" "$b/texlive/texk/web2c/lib/lib.a"
	make "$b/texlive/texk/web2c/busytex_libpdftex.a"
done
b=build/wasm
make $b/texlive/texk/kpathsea/busytex_kpsewhich.o $b/texlive/texk/kpathsea/busytex_kpsestat.o \
	$b/texlive/texk/kpathsea/busytex_kpseaccess.o $b/texlive/texk/kpathsea/busytex_kpsereadlink.o \
	$b/texlive/texk/makeindexk/busytex_makeindex.a $b/texlive/texk/bibtex-x/busytex_bibtex8.a

w=$b/texlive/texk/web2c
# the LuaTeX build makes it in busytex's own targets
emmake make -C $w libmd5.a
emcc -Oz -DBUSYTEX_PDFTEX -DBUSYTEX_BIBTEX8 -DBUSYTEX_KPSE -DBUSYTEX_MAKEINDEX -c busytex.c -o $b/busytex-pdf.o
emcc -Oz -c "$here/pdftexAlone.c" -o $b/pdftexAlone.o
em++ -Oz -o "$out/busytex.mjs" $b/busytex-pdf.o $b/pdftexAlone.o \
	$w/synctexdir/pdftex-synctex.o $w/pdftex-pdftexini.o $w/pdftex-pdftex0.o $w/pdftex-pdftex-pool.o \
	$w/pdftexdir/pdftex-pdftexextra.o $w/lib/lib.a $w/libmd5.a $w/busytex_libpdftex.a \
	$b/texlive/texk/bibtex-x/busytex_bibtex8.a $b/texlive/texk/makeindexk/busytex_makeindex.a \
	$b/texlive/libs/xpdf/libxpdf.a $b/texlive/libs/libpng/libpng.a $b/texlive/libs/zlib/libz.a \
	$b/texlive/texk/kpathsea/busytex_kpsewhich.o $b/texlive/texk/kpathsea/busytex_kpsestat.o \
	$b/texlive/texk/kpathsea/busytex_kpseaccess.o $b/texlive/texk/kpathsea/busytex_kpsereadlink.o \
	$b/texlive/texk/kpathsea/.libs/libkpathsea.a \
	--static -sERROR_ON_UNDEFINED_SYMBOLS=1 -sTOTAL_MEMORY=536870912 -sSTACK_SIZE=8388608 -sEXIT_RUNTIME=0 \
	-sINVOKE_RUN=0 -sFORCE_FILESYSTEM=1 -sMODULARIZE=1 -sEXPORT_ES6=1 -sENVIRONMENT=worker -sEXPORT_NAME=busytex \
	-sEXPORTED_FUNCTIONS='["_main","_flush_streams"]' -sEXPORTED_RUNTIME_METHODS='["callMain","FS","ENV","HEAPU8"]'
ls -l "$out"
