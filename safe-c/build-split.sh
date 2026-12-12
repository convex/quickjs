#!/bin/bash
# usage: build-split.sh OUTDIR PARSER_CC "PARSER_FLAGS" [RUNTIME_EXTRA]
set -e
OUT=$1; PCC=$2; PFLAGS=$3
CC=${CC:-~/.safe-c/bin/clang}
Q=$(cd "$(dirname "$0")/.." && pwd); B=$Q/safe-c/bench
F="-O2 -DNDEBUG -funsigned-char -D_GNU_SOURCE -DQUICKJS_NG_BUILD -w"
mkdir -p $OUT
for f in dtoa libregexp libunicode quickjs quickjs-libc; do $CC $F -c $Q/$f.c -o $OUT/$f.o & done
$PCC $F $PFLAGS -c $Q/quickjs-parser.c -o $OUT/quickjs-parser.o
wait
$CC -O2 -I$Q -c $B/bench_core.c -o $OUT/bench_core.o
$CC -O2 -c $B/native_main.c -o $OUT/native_main.o
$CC $F -c $Q/qjs.c -o $OUT/qjs.o
$CC -O2 -c $Q/run-test262.c $F -o $OUT/run-test262.o
L="$OUT/dtoa.o $OUT/libregexp.o $OUT/libunicode.o $OUT/quickjs.o $OUT/quickjs-parser.o"
$CC $L $OUT/bench_core.o $OUT/native_main.o -lm -o $OUT/bench
$CC $F -c $Q/gen/repl.c -o $OUT/repl.o; $CC $F -c $Q/gen/standalone.c -o $OUT/standalone.o
$CC $L $OUT/quickjs-libc.o $OUT/repl.o $OUT/standalone.o $OUT/qjs.o -lm -lpthread -ldl -o $OUT/qjs
$CC $L $OUT/quickjs-libc.o $OUT/run-test262.o -lm -lpthread -ldl -o $OUT/run-test262
