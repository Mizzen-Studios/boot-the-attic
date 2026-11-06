#!/bin/sh
set -eu
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
as --32 -o "$tmp/KEYPROOF.o" KEYPROOF.S
ld -m elf_i386 -T com.ld -o KEYPROOF.COM "$tmp/KEYPROOF.o"
sha256sum KEYPROOF.S com.ld KEYPROOF.COM
