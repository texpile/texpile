#!/usr/bin/env bash
# The browser's engines: busytex's pdfTeX in <out>/pdftex.{mjs,wasm}, LuaHBTeX in <out>/luahbtex.{mjs,wasm} and XeTeX with
# xdvipdfmx in <out>/xetex.{mjs,wasm}, each with bibtex8, makeindex and the kpathsea applets, and Metafont with gftopk in
# <out>/metafont.{mjs,wasm}, built with Emscripten from TeX Live's source. Needs gperf.
#   scripts/texlive/web/engine.sh <texlive-source.tar.xz> <out>
# WORK keeps the checkouts and the build between runs; a fresh temporary folder otherwise.
set -euo pipefail
source_tar="$(realpath "$1")"
mkdir -p "$2"
out="$(cd "$2" && pwd)"
here="$(cd "$(dirname "$0")" && pwd)"
work="${WORK:-$(mktemp -d)}"
busytex_commit=2beec8babad2f00b0429b548f51afcbcd8a53eb4
export GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null

# shellcheck source=emsdk.sh
source "$here/emsdk.sh" "$work"

if [ ! -d "$work/busytex" ]; then
	git clone -q https://github.com/busytex/busytex "$work/busytex"
	git -C "$work/busytex" checkout -q "$busytex_commit"
	# globals pdfTeX gained after busytex's TeX Live 2023, which would clash with the other engines' copies
	sed -i 's/^PDFTEX_REDEFINE = /PDFTEX_REDEFINE = zisbitset savearitherror outputcanend oldselectorignorederr /' "$work/busytex/Makefile"
	# split off libluaharfbuzz.a after busytex's TeX Live 2023
	sed -i 's/ libluaharfbuzz\.a libmputil\.a / libluaharfbuzz.a libluaharfbuzzsubset.a libmputil.a /' "$work/busytex/Makefile"
	# names busytex's ICU options misspell
	sed -i 's/PKGDATA_OPTS="$(PKGDATAFLAGS_IC)"/PKGDATA_OPTS="$(PKGDATAFLAGS_ICU_wasm)"/; s/PKGDATA_OPTS="$(PKGDATAFLAGS_ICU)"/PKGDATA_OPTS="$(PKGDATAFLAGS_ICU_native)"/' "$work/busytex/Makefile"
	mkdir -p "$work/busytex/source/texlive"
	tar -xJf "$source_tar" -C "$work/busytex/source/texlive" --strip-components=1
	# XeTeX's last resort for a font it has no name for is to read every font, which in the browser downloads them all
	sed -i 's|^        cachedAll = true;$|        break;|' "$work/busytex/source/texlive/texk/web2c/xetexdir/XeTeXFontMgr_FC.cpp"
	# all of a run's missing bitmap fonts in missfont.log, where the engines stop at the first
	texk="$work/busytex/source/texlive/texk"
	sed -i 's|^        pdftex_fail("Font %s at %i not found"\(.*\)$|        tex_printf("\\n!pdfTeX error: Font %s at %i not found\\n"\1 return false;|' "$texk/web2c/pdftexdir/writet3.c"
	sed -i 's|formatted_error("type 3","font %s at|formatted_warning("type 3","font %s at|' "$texk/web2c/luatexdir/font/writet3.c"
	sed -i -z 's|  if (!fp)\n    return  -1;\n  MFCLOSE(fp);|  if (fp) MFCLOSE(fp);|; s|    ERROR("Could not find/open PK font file[^\n]*|    return -1;|' "$texk/dvipdfm-x/pkfont.c"
	find "$work/busytex/source/texlive" > "$work/busytex/source/texlive.txt"
	"$here/xetex/fontconfigSource.sh" "$work/busytex/source"
fi
cd "$work/busytex"
export MAKEFLAGS="-j$(nproc)"

# pdfTeX's C comes from tangle and web2c built natively, and ICU's data from native tools, so the native side builds first
for target in native wasm; do
	b="build/$target"
	make "$b/texlive.configured"
	# bibtex-x builds bibtexu beside bibtex8, which needs ICU
	make "$b/texlive/libs/icu/icu-build/lib/libicuuc.a"
	# one at a time: busytex names every library in one pattern rule, which make runs once for all of them
	for lib in zlib/libz.a libpng/libpng.a xpdf/libxpdf.a; do make "$b/texlive/libs/$lib"; done
	make "$b/texlive/texk/kpathsea/.libs/libkpathsea.a" "$b/texlive/texk/web2c/lib/lib.a"
	# before pdfTeX's names go into lib.a, which the program that tangles XeTeX links
	if [ $target = native ]; then make -C "$b/texlive/texk/web2c" otangle; fi
	make "$b/texlive/texk/web2c/busytex_libpdftex.a"
	# XeTeX's C, which the wasm side copies, and the tool that writes LuaTeX's MetaPost library as C
	if [ $target = native ]; then make -C "$b/texlive/texk/web2c" xetex-pool.c xetex0.c xetexd.h xetexcoerce.h ctangle tie; fi
done
b=build/wasm
for lib in harfbuzz/libharfbuzz.a graphite2/libgraphite2.a pplib/libpplib.a freetype2/libfreetype.a zziplib/libzzip.a lua53/.libs/libtexlua53.a teckit/libTECkit.a libpaper/libpaper.a; do
	make "$b/texlive/libs/$lib"
done
make $b/texlive/texk/web2c/busytex_libluahbtex.a
"$here/xetex/fontconfig.sh" $b
make $b/texlive/texk/dvipdfm-x/busytex_xdvipdfmx.a $b/texlive/texk/web2c/busytex_libxetex.a
icu_data="$(echo source/texlive/libs/icu/icu-src/source/data/in/icudt*l.dat)"
"$here/xetex/icuData.sh" build/native/texlive/libs/icu/icu-build "$icu_data" $b/icudata
emcc -Oz -I$b/texlive/libs/icu/include -c $b/icudata.c -o $b/icudata.o
make $b/texlive/texk/kpathsea/busytex_kpsewhich.o $b/texlive/texk/kpathsea/busytex_kpsestat.o \
	$b/texlive/texk/kpathsea/busytex_kpseaccess.o $b/texlive/texk/kpathsea/busytex_kpsereadlink.o \
	$b/texlive/texk/makeindexk/busytex_makeindex.a $b/texlive/texk/bibtex-x/busytex_bibtex8.a

w=$b/texlive/texk/web2c
emmake make -C $w libmd5.a
emcc -Oz -I$b/texlive/texk -Isource/texlive/texk -c "$here/kpsewhichPipe.c" -o $b/kpsewhichPipe.o
link() {
	local name="$1"
	shift
	em++ -Oz -o "$out/$name.mjs" "$@" $b/kpsewhichPipe.o $w/lib/lib.a $w/libmd5.a \
		$b/texlive/texk/bibtex-x/busytex_bibtex8.a $b/texlive/texk/makeindexk/busytex_makeindex.a \
		$b/texlive/libs/libpng/libpng.a $b/texlive/libs/zlib/libz.a \
		$b/texlive/texk/kpathsea/busytex_kpsewhich.o $b/texlive/texk/kpathsea/busytex_kpsestat.o \
		$b/texlive/texk/kpathsea/busytex_kpseaccess.o $b/texlive/texk/kpathsea/busytex_kpsereadlink.o \
		$b/texlive/texk/kpathsea/.libs/libkpathsea.a \
		--static -sERROR_ON_UNDEFINED_SYMBOLS=1 -sTOTAL_MEMORY=536870912 -sSTACK_SIZE=8388608 -sEXIT_RUNTIME=0 \
		-sINVOKE_RUN=0 -sFORCE_FILESYSTEM=1 -sMODULARIZE=1 -sEXPORT_ES6=1 -sENVIRONMENT=worker,node -sEXPORT_NAME=busytex \
		-sEXPORTED_FUNCTIONS='["_main","_flush_streams"]' -sEXPORTED_RUNTIME_METHODS='["callMain","FS","ENV","HEAPU8"]'
}
applets="-DBUSYTEX_BIBTEX8 -DBUSYTEX_KPSE -DBUSYTEX_MAKEINDEX"
emcc -Oz -DBUSYTEX_PDFTEX $applets -c busytex.c -o $b/busytex-pdf.o
emcc -Oz -DBUSYTEX_LUATEX $applets -c busytex.c -o $b/busytex-lua.o
emcc -Oz -c "$here/pdftexAlone.c" -o $b/pdftexAlone.o
link pdftex $b/busytex-pdf.o $b/pdftexAlone.o \
	$w/synctexdir/pdftex-synctex.o $w/pdftex-pdftexini.o $w/pdftex-pdftex0.o $w/pdftex-pdftex-pool.o \
	$w/pdftexdir/pdftex-pdftexextra.o $w/busytex_libpdftex.a $b/texlive/libs/xpdf/libxpdf.a
# Lua holds a font's tables while it makes the cache for it, and a large family needs more than the 512 MB a run starts with
link luahbtex -sALLOW_MEMORY_GROWTH=1 $b/busytex-lua.o \
	$w/luatexdir/luahbtex-luatex.o $w/mplibdir/luahbtex-lmplib.o $w/libluahbtexspecific.a $w/libluaharfbuzz.a \
	$w/libluaharfbuzzsubset.a $w/busytex_libluahbtex.a $w/libff.a $w/libluamisc.a $w/libluasocket.a $w/libluaffi.a \
	$w/libmplibcore.a $w/libmputil.a $w/libunilib.a $b/texlive/libs/harfbuzz/libharfbuzz.a \
	$b/texlive/libs/graphite2/libgraphite2.a $b/texlive/libs/freetype2/libfreetype.a $b/texlive/libs/pplib/libpplib.a \
	$b/texlive/libs/zziplib/libzzip.a $b/texlive/libs/lua53/.libs/libtexlua53.a
emcc -Oz -DBUSYTEX_XETEX -DBUSYTEX_XDVIPDFMX $applets -c busytex.c -o $b/busytex-xe.o
link xetex $b/busytex-xe.o \
	$w/synctexdir/xetex-synctex.o $w/xetex-xetexini.o $w/xetex-xetex0.o $w/xetex-xetex-pool.o \
	$w/xetexdir/xetex-xetexextra.o $w/busytex_libxetex.a $b/texlive/texk/dvipdfm-x/busytex_xdvipdfmx.a \
	$b/texlive/libs/harfbuzz/libharfbuzz.a $b/texlive/libs/graphite2/libgraphite2.a $b/texlive/libs/teckit/libTECkit.a \
	$b/fontconfig/src/.libs/libfontconfig.a $b/expat/libexpat.a $b/texlive/libs/freetype2/libfreetype.a \
	$b/texlive/libs/pplib/libpplib.a $b/texlive/libs/libpaper/libpaper.a $b/texlive/libs/icu/icu-build/lib/libicuuc.a $b/icudata.o
"$here/metafont/metafont.sh" "$out"
ls -l "$out"
