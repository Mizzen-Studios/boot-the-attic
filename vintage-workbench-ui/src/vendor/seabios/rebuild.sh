#!/bin/sh
set -eu
cd "$(dirname "$0")"
if [ ! -d source ]; then tar xzf seabios-corresponding-source.tar.gz; fi
cd source
make -j2 EXTRAVERSION=-gea1b7a0
