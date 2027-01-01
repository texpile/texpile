#!/usr/bin/env bash
# fontconfig and the XML reader it needs, checked and unpacked for busytex's Makefile.
#   scripts/texlive/web/xetex/fontconfigSource.sh <busytex-source-dir>
set -euo pipefail
cd "$1"
get() {
	local name="$1" url="$2" sum="$3"
	curl -fsSL --retry 3 -o "$name.tar" "$url"
	echo "$sum  $name.tar" | sha256sum -c -
	mkdir -p "$name"
	tar -xf "$name.tar" -C "$name" --strip-components=1
	rm "$name.tar"
	find "$name" > "$name.txt"
}
get expat https://github.com/libexpat/libexpat/releases/download/R_2_5_0/expat-2.5.0.tar.gz 6b902ab103843592be5e99504f846ec109c1abb692e85347587f237a4ffa1033
get fontconfig https://www.freedesktop.org/software/fontconfig/release/fontconfig-2.14.2.tar.xz dba695b57bce15023d2ceedef82062c2b925e51f5d4cc4aef736cf13f60a468b
# Emscripten has no hard links and says so with this error, which fontconfig's lock does not expect
sed -i 's/errno == EPERM/errno == EPERM || errno == EMLINK/' fontconfig/src/fcatomic.c
