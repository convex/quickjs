# QuickJS's parser under Safe C (experiment)

This experiment builds QuickJS's parser and bytecode emitter with
[Safe C](https://github.com/safe-c-project/safe-c) (0.5.10, clang 24) and builds
the rest of the engine as plain C.

## Layout

- `quickjs-parser.c` is every top-level `#ifndef QJS_DISABLE_PARSER` region of
  `quickjs.c`, moved verbatim by `split.py` (libclang). Declarations both
  translation units need are in `quickjs-internal.h`. Functions that cross
  between them are `QJS_INTERNAL` (hidden visibility) rather than `static`.
- `quickjs-parser.c` is compiled with
  `safecc -mllvm -safe-c-ownership=false`, which checks bounds and nullability
  but not ownership. `cutils.h` and `quickjs-internal.h` are
  `#pragma clang safe_c legacy`: their code is trusted, and only their
  prototypes and struct fields carry bounds annotations.
- Under any other compiler the annotations expand to nothing. The plain build
  of the same tree produces identical bytecode.

## Build and test

```
safe-c/build-split.sh OUT ~/.local/bin/safecc "-mllvm -safe-c-ownership=false"
OUT/run-test262 -c tests.conf
OUT/run-test262 -m -c test262.conf -a
OUT/bench ITERS file.js...
```

`OUT/bench` compiles each file with `JS_EVAL_FLAG_COMPILE_ONLY` and prints
the median time per file. It also prints an FNV-1a hash of the
`JS_WriteObject` bytecode, which lets you compare builds.

## Results

- `tests.conf`: 0/151 errors.
- test262 (`e4fbf577`): 52/82550 errors. These are the same 52 failures as
  `test262_errors.txt` and the plain split build.
- The bytecode hash matches the unsplit native build on all inputs.

Each figure below is the median of 3 rounds of 20 compiles, in ms, on a
4-vCPU x86-64 cloud VM. All builds use the same clang 24 at `-O2`.

| input (size) | native | split, plain C | split, Safe C parser | wasm2c | wasm2c, prod flags |
|---|---|---|---|---|---|
| lodash (0.5 MB) | 8.03 | 8.39 (1.04x) | 9.22 (1.15x) | 9.49 (1.18x) | 9.23 (1.15x) |
| react-dom (1.0 MB) | 15.35 | 16.16 (1.05x) | 18.33 (1.19x) | 17.73 (1.16x) | 17.90 (1.17x) |
| webpack (2.6 MB) | 129.84 | 135.67 (1.04x) | 154.21 (1.19x) | 150.54 (1.16x) | 151.77 (1.17x) |
| react-compiler (3.8 MB) | 83.37 | 87.10 (1.04x) | 98.14 (1.18x) | 95.48 (1.15x) | 95.19 (1.14x) |
| typescript (9.1 MB) | 205.77 | 215.32 (1.05x) | 242.80 (1.18x) | 236.36 (1.15x) | 237.27 (1.15x) |
| geomean vs native | 1.00 | 1.047 | 1.177 | 1.158 | 1.156 |
