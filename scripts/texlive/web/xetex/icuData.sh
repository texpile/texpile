#!/usr/bin/env bash
# The part of ICU's data XeTeX reads, as <out>.c: line breaking and the converters \XeTeXinputencoding names.
# The locales, and the converters only mainframes use, are two thirds of it.
#   scripts/texlive/web/xetex/icuData.sh <native-icu-build> <icudtNNl.dat> <out>
set -euo pipefail
icu="$1" data="$2" out="$3"
version="$(basename "$data" l.dat)"
work="$(mktemp -d)"
keep='\.cnv$|^brkitr/|^cnvalias\.icu$|^(root|res_index|pool)\.res$'
rare='^(icu-internal|euc-tw|cns-|iso-ir-165|jisx-212|ibm-(964|97[01]|954|33722|13(64|71|75|83|88|90|99)|93[0-9]|5471|5478|16684|4899|16804|12712|803|29[07]|2[78][0-9]|37_|1047|11[2-6][0-9]|42[0-4]|500|87[015]|102[56]|838|918|5123|8482)).*\.cnv$'
"$icu/bin/icupkg" -l "$data" > "$work/all.txt"
{ grep -vE "$keep" "$work/all.txt"; grep -E "$rare" "$work/all.txt"; } > "$work/remove.txt"
"$icu/bin/icupkg" -r "$work/remove.txt" "$data" "$work/$(basename "$data")"
"$icu/bin/genccode" -q -d "$work" -e "$version" "$work/$(basename "$data")"
mv "$work/$(basename "$data" .dat)_dat.c" "$out.c"
rm -r "$work"
