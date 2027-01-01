#!/usr/bin/env bash
# Every compiled CPAN module biber loads, as <perl>/lib/auto/<Name>/<Leaf>.a for the link.
#   modules.sh <perl> <cpan> <libxml2 prefix>
set -euo pipefail
perl_src="$(realpath "$1")" cpan="$(realpath "$2")" xml="$(realpath "$3")"
flags=(-O2 -fwrapv -fno-strict-aliasing -fwasm-exceptions -sSUPPORT_LONGJMP=wasm -D_GNU_SOURCE -D_LARGEFILE_SOURCE -D_FILE_OFFSET_BITS=64 -w "-I$perl_src")
one() { # <dist> <Module::Name> <folder of the .xs> [extra flags]
	local dir="$cpan/$1" name="$2" at="$3"
	shift 3
	cd "$dir/$at"
	local version out typemaps=() objects=() source xs
	version="$(cd "$dir" && perl -MJSON::PP -0777 -ne 'print decode_json($_)->{version}' META.json 2>/dev/null || sed -n "s/^version: *'\{0,1\}\([0-9._]*\).*/\1/p" "$dir/META.yml")"
	out="$perl_src/lib/auto/${name//:://}"
	mkdir -p "$out"
	rm -f "$out"/*.a
	for source in "$perl_src/lib/ExtUtils/typemap" "$dir/typemap" "$PWD/typemap"; do [ -f "$source" ] && typemaps+=(-typemap "$source"); done
	for xs in *.xs; do perl "$perl_src/dist/ExtUtils-ParseXS/lib/ExtUtils/xsubpp" "${typemaps[@]}" "$xs" > "${xs%.xs}.c"; done
	for source in *.c ${SOURCES:-}; do
		emcc "${flags[@]}" -I. "-I$dir" "$@" "-DVERSION=\"$version\"" "-DXS_VERSION=\"$version\"" -c "$source" -o "${source%.c}.o"
		objects+=("${source%.c}.o")
	done
	emar rcs "$out/${name##*::}.a" "${objects[@]}"
	echo "$name $version"
}
export -f one
run() { one "$@" & while [ "$(jobs -rp | wc -l)" -ge 4 ]; do wait -n; done; }

# what its Makefile.PL finds out about the compiler
printf '#define %s 1\n' HAVE_FEATURE_STATEMENT_EXPRESSION HAVE_SIZE_T HAVE_SSIZE_T HAVE_TIME_H HAVE_SYS_TIME_H > "$cpan/List-MoreUtils-XS/LMUconfig.h"
# the same name is in Perl's own PerlIO
sed -i 's/\bPerlIOBase_flush_linebuf\b/utf8_strict_flush_linebuf/g' "$cpan/PerlIO-utf8_strict/utf8_strict.xs"
bt="$cpan/Text-BibTeX/btparse/src"
sed -e 's/\[% F\?PACKAGE %\]/"libbtparse"/; s/\[% VERSION %\]/"0.89"/' -e 's/\[% ALLOCA_H %\]/define HAVE_ALLOCA_H 1/' \
	-e 's/\[% VSNPRINTF %\]/define HAVE_VSNPRINTF 1/; s/\[% STRLCAT %\]/define HAVE_STRLCAT 1/' "$bt/bt_config.h.in" > "$bt/bt_config.h"
sombok="$cpan/Unicode-LineBreak/sombok"
sed -e 's/@PACKAGE_VERSION@/2.4.0/; /@SOMBOK_UNICHAR_T_IS_/d; s/@SOMBOK_UNICHAR_T@/unsigned int/' "$sombok/include/sombok.h.in" > "$sombok/include/sombok.h"
printf '#define VERSION "2.4.0"\n' > "$sombok/include/config.h"

for dist in Class-XSAccessor:cxsa Clone DateTime List-MoreUtils-XS List-SomeUtils-XS Package-Stash-XS PerlIO-utf8_strict Sort-Key Text-CSV_XS autovivification Variable-Magic Sub-Identify; do
	name="${dist%%:*}"
	run "$name" "${name//-/::}" .
done
run Params-Util Params::Util .
run Params-Validate Params::Validate::XS lib/Params/Validate "-I$cpan/Params-Validate/c"
SOURCES="$(cd "$bt" && ls "$bt"/*.c | tr '\n' ' ')" run Text-BibTeX Text::BibTeX xscode "-I$bt"
SOURCES="$(ls "$sombok"/lib/*.c | tr '\n' ' ')" run Unicode-LineBreak Unicode::LineBreak . "-I$sombok/include" -DHAVE_CONFIG_H
run XML-LibXML XML::LibXML . "-I$xml/include/libxml2" -DHAVE_UTF8
fail=0; for job in $(jobs -p); do wait "$job" || fail=1; done; exit $fail
