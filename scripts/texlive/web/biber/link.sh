#!/usr/bin/env bash
# Perl with every module built so far linked in, as <out>/biber.{mjs,wasm}.
#   link.sh <perl> <libxml2 prefix> <out>
set -euo pipefail
perl_src="$(realpath "$1")" xml="$(realpath "$2")"
mkdir -p "$3"
out="$(realpath "$3")"
here="$(cd "$(dirname "$0")" && pwd)"
cd "$perl_src"
archives="$(find lib/auto -name '*.a' ! -path '*Devel/PPPort*' | sort)"
exts="$(sed 's|^lib/auto/||; s|/[^/]*$||' <<< "$archives")"
flags=(-O2 -fwrapv -fno-strict-aliasing -fwasm-exceptions -sSUPPORT_LONGJMP=wasm)
# shellcheck disable=SC2086
./miniperl_top -Ilib -MExtUtils::Miniperl -e 'writemain(\"perlmain.c", @ARGV)' $exts
emcc "${flags[@]}" -D_GNU_SOURCE -D_FILE_OFFSET_BITS=64 -w -I. -c perlmain.c -o perlmain.o
# shellcheck disable=SC2086
emcc "${flags[@]}" -o "$out/biber.mjs" "$here/missing.c" perlmain.o libperl.a $archives "$xml/lib/libxml2.a" \
	-sSTACK_SIZE=8388608 -sINITIAL_MEMORY=134217728 -sALLOW_MEMORY_GROWTH=1 -sEXIT_RUNTIME=1 -sINVOKE_RUN=0 \
	-sFORCE_FILESYSTEM=1 -sMODULARIZE=1 -sEXPORT_ES6=1 -sEXPORT_NAME=biber -sENVIRONMENT=web,worker,node \
	-sEXPORTED_RUNTIME_METHODS='["callMain","FS","ENV"]'
