#!/usr/bin/env bash
# libfontconfig.a for the browser's XeTeX, after its FreeType. Runs in busytex's checkout with Emscripten on the path.
#   scripts/texlive/web/xetex/fontconfig.sh <build-dir>
set -euo pipefail
b="$PWD/$1"
source="$PWD/source"
freetype="$b/texlive/libs/freetype2"
make "$1/expat/libexpat.a"
mkdir -p "$b/fontconfig"
cd "$b/fontconfig"
emconfigure "$source/fontconfig/configure" --host=none-none-none --prefix=/ --sysconfdir=/etc --localstatedir=/var \
	--enable-static --disable-shared --disable-docs --disable-nls \
	--with-expat-includes="$source/expat/lib" --with-expat-lib="$b/expat" \
	CFLAGS="-Oz -Duuid_generate_random=uuid_generate" \
	FREETYPE_CFLAGS="-I$freetype -I$freetype/freetype2" FREETYPE_LIBS="-L$freetype -lfreetype"
for part in fc-case fc-lang src; do emmake make -C "$part"; done
