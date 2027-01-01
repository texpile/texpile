#!/usr/bin/env bash
# The browser's biber: Perl with the compiled modules biber loads in <out>/biber.{mjs,wasm}, built with Emscripten, and
# the Perl files of the desktop's biber in <out>/biber/, so both are the same version.
#   scripts/texlive/web/biber/biber.sh <texlive-dir> <out>
# WORK keeps the downloads and the build between runs; a fresh temporary folder otherwise.
set -euo pipefail
desktop_biber="$(realpath "$1")/bin/x86_64-linux/biber"
mkdir -p "$2"
out="$(realpath "$2")"
here="$(cd "$(dirname "$0")" && pwd)"
work="${WORK:-$(mktemp -d)}"
perl_cross_commit=545903ae308b7a056b1c69c7842b23dd108db5bf
export GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null
# shellcheck source=../emsdk.sh
source "$here/../emsdk.sh" "$work"
export PATH="$EMSDK/upstream/bin:$PATH" MAKEFLAGS="-j$(nproc)"

mkdir -p "$work/downloads"
grep -v '^#' "$here/sources.txt" | while read -r sum url; do
	file="$work/downloads/${url##*/}"
	[ -f "$file" ] || curl -fsSL --retry 3 -o "$file" "$url"
	echo "$sum  $file" | sha256sum -c --quiet -
done
unpack() { mkdir -p "$2" && tar -xf "$work/downloads/"$1 -C "$2" --strip-components=1; }

build="$work/biber"
rm -rf "$build" "$out/biber"
mkdir -p "$build/cpan"
unpack 'perl-*' "$build/perl"
unpack 'libxml2-*' "$build/libxml2"
for file in "$work"/downloads/*-[0-9]*.t*gz; do
	name="${file##*/}"
	unpack "$name" "$build/cpan/${name%-*}"
done
# a zip inside the program
unzip -qo "$desktop_biber" -d "$build/desktop" || [ $? = 1 ]

"$here/perl.sh" "$build" "$perl_cross_commit" &
perl_build=$!
flags="-O2 -fwasm-exceptions -sSUPPORT_LONGJMP=wasm"
(
	cd "$build/libxml2"
	emconfigure ./configure --host=wasm32-unknown-linux --disable-shared --prefix="$build/xml" CFLAGS="$flags" --without-python \
		--without-zlib --without-lzma --without-icu --without-http --without-ftp --without-modules --without-threads --without-iconv
	emmake make libxml2.la
	emmake make install-libLTLIBRARIES
	make -C include install
) > "$build/libxml2.log" 2>&1
wait "$perl_build"
"$here/modules.sh" "$build/perl" "$build/cpan" "$build/xml"
"$here/link.sh" "$build/perl" "$build/xml" "$out"

"$here/errno.sh" "$build/desktop/lib/Errno.pm" > "$build/Errno.pm"
perl "$here/tree.pl" "$build/desktop" "$build/perl/lib" "$build/Errno.pm" "$out/biber"
ls -l "$out"
