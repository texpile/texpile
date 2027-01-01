#!/usr/bin/env bash
# Perl's Errno.pm with the error numbers of Emscripten's libc:  errno.sh <desktop biber's Errno.pm> > Errno.pm
set -euo pipefail
names="$(echo '#include <errno.h>' | emcc -E -dM - | sed -nE 's/^#define (E[A-Z0-9]+) .*/\1/p' | sort)"
numbers="$( (echo '#include <errno.h>'; for name in $names; do echo "\"$name\" => $name,"; done) | emcc -E -P - | sed -nE 's/^"(E[A-Z0-9]+)" => \(?([0-9]+)\)?,$/\t\1 => \2,/p')"
NUMBERS="$numbers" perl -0777 -pe 's/^"\$Config.*?;\n//ms; s/(%err = \(\n).*?(^\s*\);)/$1$ENV{NUMBERS}\n$2/ms' "$1"
