/* Shared by every build: compile JS source to bytecode with QuickJS. */
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include "quickjs.h"

static JSRuntime *rt;
static JSContext *ctx;

#if defined(__wasm__)
#define EXPORT(name) __attribute__((export_name(#name)))
#else
#define EXPORT(name)
#endif

EXPORT(bench_alloc) void *bench_alloc(size_t n) { return malloc(n); }
EXPORT(bench_free) void bench_free(void *p) { free(p); }

EXPORT(bench_init) int bench_init(void)
{
    rt = JS_NewRuntime();
    if (!rt)
        return -1;
    ctx = JS_NewContext(rt);
    return ctx ? 0 : -1;
}

static uint64_t fnv1a(const uint8_t *p, size_t n)
{
    uint64_t h = 1469598103934665603ULL;
    for (size_t i = 0; i < n; i++) {
        h ^= p[i];
        h *= 1099511628211ULL;
    }
    return h;
}

/* src must be NUL-terminated at src[len]. Returns 0 on success. If hash is
   non-null, stores an FNV-1a hash of the serialized bytecode there and the
   serialized size in *size. */
EXPORT(bench_compile) int bench_compile(const char *src, size_t len,
                                        uint64_t *hash, uint64_t *size)
{
    JSValue v = JS_Eval(ctx, src, len, "<input>",
                        JS_EVAL_TYPE_GLOBAL | JS_EVAL_FLAG_COMPILE_ONLY);
    if (JS_IsException(v)) {
        JSValue e = JS_GetException(ctx);
        JS_FreeValue(ctx, e);
        return -1;
    }
    if (hash) {
        size_t n = 0;
        uint8_t *buf = JS_WriteObject(ctx, &n, v, JS_WRITE_OBJ_BYTECODE);
        if (!buf) {
            JS_FreeValue(ctx, v);
            return -2;
        }
        *hash = fnv1a(buf, n);
        *size = n;
        js_free(ctx, buf);
    }
    JS_FreeValue(ctx, v);
    return 0;
}
