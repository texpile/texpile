#!/usr/bin/env bash
# Perl for WebAssembly in <build>/perl, configured with perl-cross, all its compiled modules static.
#   perl.sh <build> <perl-cross commit>
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
cd "$1"
git clone -q https://github.com/arsv/perl-cross
git -C perl-cross checkout -q "$2"
git -C perl-cross archive HEAD | tar -x -C perl
cd perl

# the desktop's biber has a newer Encode than its Perl, and three more encoding modules
rm -rf cpan/Encode
mv ../cpan/Encode cpan/Encode
add_encodings() { # <Name> <ucm files>
	local name="$1" from="../cpan/Encode-$1"
	shift
	mkdir "cpan/Encode/$name"
	cp "$(find "$from" -name "$name.pm" | head -n 1)" "cpan/Encode/$name/"
	cp "${@/#/$from/ucm/}" cpan/Encode/ucm/
	NAME="$name" TABLES="$*" perl -0777 -pe 's/my \$name = .*?;/my \$name = "$ENV{NAME}";/; s/my %tables = \(.*?\n\s*\);/my %tables = (\L$ENV{NAME}\E_t => [qw($ENV{TABLES})]);/s' \
		cpan/Encode/Symbol/Makefile.PL > "cpan/Encode/$name/Makefile.PL"
	rm -r "$from"
}
add_encodings EUCJPASCII eucJP-ascii.ucm
add_encodings JIS2K euc-jp2k.ucm sjis-2k.ucm x0213-1.ucm x0213-2.ucm
# the other tables of HanExtra are a megabyte of encodings older than Unicode
add_encodings HanExtra gb18030.ucm

# the re module's own copy of the regular expressions leaves six names the same as in Perl
for name in reg_add_data populate_anyof_bitmap_from_invlist add_above_Latin1_folds set_ANYOF_arg get_ANYOFM_contents get_ANYOFHbbm_contents; do
	echo "#define Perl_$name my_$name"
done >> ext/re/re_top.h

export READELF="$here/readelf" OBJDUMP=llvm-objdump
# strict aliasing breaks Perl under Emscripten's clang
./configure --target=wasm32-unknown-linux --prefix=/perl -Dprivlib=/perl/lib -Darchlib=/perl/lib -Dsitelib=/perl/lib -Dsitearch=/perl/lib \
	--with-cc=emcc --with-ranlib=emranlib -Dar=emar --host-cc=gcc --all-static -Uusedl -Dlibs=-lm \
	-Dosname=linux -Darchname=wasm32-linux -Duse64bitint -Dbyteorder=12345678 -Dd_nanosleep=define \
	-Doptimize=-O2 -Accflags="-fwrapv -fno-strict-aliasing -D_GNU_SOURCE -fwasm-exceptions -sSUPPORT_LONGJMP=wasm" \
	--disable-mod=threads,threads-shared,SDBM_File,File-DosGlob,Compress-Raw-Bzip2,Compress-Raw-Zlib,Digest-SHA,Devel-Peek,Devel-PPPort,Time-Piece,PerlIO-mmap,PerlIO-via,Sys-Syslog,IPC-SysV,XS-APItest,XS-Typemap,Hash-Util-FieldHash \
	> ../configure.log 2>&1
# ends at its own link, which lacks the CPAN modules; link.sh makes the program
make perl > ../perl.log 2>&1 || true
make dist/lib/pm_to_blib >> ../perl.log 2>&1
for dir in cpan/Encode/*/Makefile; do make -C "${dir%/*}" static; done > ../encode.log 2>&1
