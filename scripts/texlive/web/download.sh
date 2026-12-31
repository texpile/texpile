#!/usr/bin/env bash
# A published vendor-texlive version's Linux tree, checked against its SHA256SUMS, and the source it names, into <dir>:
# <dir>/texlive and <dir>/source.tar.xz.
#   scripts/texlive/web/download.sh <version> <dir>
set -euo pipefail
version="$1"
mkdir -p "$2"
dir="$(cd "$2" && pwd)"
base="https://dl.texpile.com/vendor/texlive/$version"
cd "$dir"
curl -fsSL --retry 3 -o SHA256SUMS "$base/SHA256SUMS"
curl -fsSL --retry 3 -o texlive-x86_64-linux.tar.xz "$base/texlive-x86_64-linux.tar.xz"
grep ' texlive-x86_64-linux.tar.xz$' SHA256SUMS | sha256sum -c -
source="$(grep -o 'texlive-[0-9]*-source\.tar\.xz' SHA256SUMS | head -n 1)"
curl -fsSL --retry 3 -o source.tar.xz "$base/$source"
echo "$(grep " $source\$" SHA256SUMS | cut -d' ' -f1)  source.tar.xz" | sha256sum -c -
tar -xJf texlive-x86_64-linux.tar.xz
