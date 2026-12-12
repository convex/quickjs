#!/usr/bin/env python3
"""Mechanically split quickjs.c into a runtime TU (quickjs.c), a parser TU
(quickjs-parser.c) and their shared declarations (quickjs-internal.h)."""
import re, sys, subprocess
import clang.cindex as ci
from clang.cindex import CursorKind as K

QJS = sys.argv[1]
src_text = subprocess.check_output(['git', '-C', QJS, 'show', 'HEAD:quickjs.c'], text=True)
open('/tmp/quickjs-orig.c', 'w').write(src_text)
SRC = '/tmp/quickjs-orig.c'
L = src_text.split('\n')
N = len(L)
def line(n): return L[n-1]

# --- parser regions: top-level `#ifndef QJS_DISABLE_PARSER` blocks
regions = []; stack = []
for i, l in enumerate(L, 1):
    s = l.strip()
    if re.match(r'#\s*if', s): stack.append((i, s.startswith('#ifndef QJS_DISABLE_PARSER')))
    elif re.match(r'#\s*endif', s):
        st, isp = stack.pop()
        if isp and not any(p for _, p in stack): regions.append((st, i))
EXTRA_CROSS = ['ident_realloc', 'js_check_stack_overflow', '__JS_AtomIsTaggedInt']
GLUE = ('int JS_AddIntrinsicEval', 'bool JS_DetectModule')
def glue(r):
    return any(line(k).startswith(GLUE) for k in range(r[0]-12, r[0]))
regions = [r for r in regions if not glue(r)]
def inparser(n): return any(a <= n <= b for a, b in regions)

tu = ci.Index.create().parse(SRC, args=['-D_GNU_SOURCE', '-DQUICKJS_NG_BUILD', '-funsigned-char', '-I' + QJS, '-DNDEBUG'],
                             options=ci.TranslationUnit.PARSE_DETAILED_PROCESSING_RECORD)
top = [c for c in tu.cursor.get_children() if c.location.file and c.location.file.name == SRC]
funcdefs = {}; protos = {}
for c in top:
    if c.kind == K.FUNCTION_DECL:
        if c.is_definition(): funcdefs[c.spelling] = c
        else: protos.setdefault(c.spelling, []).append(c)
def ext(name):
    c = funcdefs[name]; return c.extent.start.line, c.extent.end.line

# --- what the parser uses from the runtime, and vice versa
def refs(c, out):
    for ch in c.get_children():
        if ch.kind == K.DECL_REF_EXPR and ch.referenced is not None and ch.referenced.kind == K.FUNCTION_DECL:
            out.add(ch.referenced.spelling)
        refs(ch, out)
p_uses = set(); r_uses = set()
for c in top:
    if c.kind == K.FUNCTION_DECL and c.is_definition():
        (p_uses if inparser(c.extent.start.line) else r_uses).update(
            x for x in (lambda s: (refs(c, s), s)[1])(set()))
cross = sorted(n for n in p_uses if n in funcdefs and not inparser(funcdefs[n].extent.start.line))
cross += sorted(n for n in r_uses if n in funcdefs and inparser(funcdefs[n].extent.start.line))
cross += ['__JS_EvalInternal'] + EXTRA_CROSS
cross = sorted(set(cross))
# token-paste generated JS_Throw* are declared in quickjs.h already
print('cross-TU functions:', len(cross), file=sys.stderr)

PRELUDE_END = next(i for i in range(1, N) if line(i).startswith('static inline bool double_is_int32')) - 1
keep_in_rt = []  # (start,end) ranges of the prelude that stay in quickjs.c
for name in ('js_new_source_buf', 'js_free_source_buf'):
    keep_in_rt.append(ext(name))
def find(pat, start=1, end=N):
    for i in range(start, end+1):
        if re.match(pat, line(i)): return i
    raise Exception(pat)
i = find(r'#define STRINGIFY_'); keep_in_rt.append((i, find(r'#undef STRINGIFY$', i)))
i = find(r'static uint8_t const typed_array_size_log2\['); keep_in_rt.append((i, i))
i = find(r'static const char js_atom_init\[\] ='); keep_in_rt.append((i, find(r';$', i+1)))
i = find(r'static const JSClassExoticMethods js_arguments_exotic_methods;'); keep_in_rt.append((i, i+3))

# chunks moved from the runtime body / parser body into the header
moves = []
def block(start_pat, end_pat):
    s = find(start_pat); e = find(end_pat, s); return (s, e)
moves.append(block(r'#define ATOM_GET_STR_BUF_SIZE', r'#define ATOM_GET_STR_BUF_SIZE'))
moves.append(block(r'typedef struct StringBuffer \{', r'\} StringBuffer;'))
moves.append(block(r'#define JS_BACKTRACE_FLAG_SKIP_FIRST_LEVEL', r'#define JS_BACKTRACE_FLAG_FILTER_FUNC'))
moves.append(block(r'#define DEFINE_GLOBAL_LEX_VAR', r'#define DEFINE_GLOBAL_FUNC_VAR'))
moves.append(block(r'#define ATOD_INT_ONLY', r'#define ATOD_MODE_BIGINT|#define ATOD_TYPE_MASK'))
moves.append(block(r'#define GLOBAL_VAR_OFFSET', r'#define ARGUMENT_VAR_OFFSET'))
s = find(r'/\* argument of OP_special_object \*/'); e = find(r'#define FUNC_RET_YIELD_STAR', s); moves.append((s, e))
moves.append(block(r'#define JS_DEFINE_CLASS_HAS_HERITAGE', r'#define JS_DEFINE_CLASS_HAS_HERITAGE'))
s = find(r'/\* JS parser \*/'); e = find(r'\} JSOpCode;', s); moves.append((s, e))
s = find(r'/\* After the final compilation pass, short opcodes are used'); e = find(r'\s+\(op\) \+ \(OP_TEMP_END', s); moves.append((s, e))
s = find(r'/\* js_parse_skip_parens_token\(\) result'); e = find(r'\} JSSkipEntry;', s); moves.append((s, e))
# ATOD block: extend through contiguous #define / comment lines
s, e = [m for m in moves if line(m[0]).startswith('#define ATOD_INT_ONLY')][0]
while line(e+1).startswith('#define ATOD') or line(e+1).startswith('/*'): e += 1
moves = [m for m in moves if not line(m[0]).startswith('#define ATOD_INT_ONLY')] + [(s, e)]
moves.sort()
moved = set()
for a, b in moves:
    moved.update(range(a, b+1))
# macros defined inside function bodies: copied, not moved
copies = []
copies.append(block(r'#define JS_THROW_VAR_RO', r'#define JS_THROW_ERROR_ITERATOR_THROW'))
copies.append(block(r'#define OP_DEFINE_METHOD_METHOD', r'#define OP_DEFINE_METHOD_ENUMERABLE'))

# --- de-static edits
edits = {}  # line -> new text
def destatic(n):
    t = line(n)
    m = re.match(r'static (inline )?(.*)', t)
    assert m, (n, t)
    edits[n] = 'QJS_INTERNAL ' + m.group(2)
gen_protos = []
for name in cross:
    s, e = ext(name)
    if s <= PRELUDE_END and name not in ('js_new_source_buf', 'js_free_source_buf'):
        continue
    if line(s).startswith('static'): destatic(s)
    have_proto = False
    for p in protos.get(name, []):
        pl = p.extent.start.line
        if line(pl).startswith('static'): destatic(pl)
        if pl <= PRELUDE_END: have_proto = True
    if not have_proto and name in line(s):
        # prototype = definition text up to the opening brace
        text = []
        for k in range(s, e+1):
            t = edits.get(k, line(k))
            if '{' in t:
                text.append(t[:t.index('{')].rstrip()); break
            text.append(t)
        while text and not text[-1].strip(): text.pop()
        gen_protos.append('\n'.join(text) + ';')
i = find(r'static const JSOpCode opcode_info\['); edits[i] = 'QJS_INTERNAL ' + line(i)[len('static '):]

def emit(rng, skip=()):
    out = []
    for k in range(rng[0], rng[1]+1):
        if k in skip: continue
        out.append(edits.get(k, line(k)))
    return out

LICENSE_END = find(r' \*/$')
lic = L[:LICENSE_END]
keep_lines = set()
for a, b in keep_in_rt: keep_lines.update(range(a, b+1))

# header
H = lic + ['', '/* Declarations shared by quickjs.c and quickjs-parser.c. */', '',
           '#ifndef QUICKJS_INTERNAL_H', '#define QUICKJS_INTERNAL_H', '',
           '#ifdef __SAFE_C__', '#pragma clang safe_c legacy', '#endif', '',
           '#define QJS_INTERNAL __attribute__((visibility("hidden")))', '']
pre = []
for k in range(LICENSE_END+1, PRELUDE_END+1):
    if k in keep_lines:
        if k == ext('js_new_source_buf')[0]:
            pre += ['QJS_INTERNAL JSSourceBuf *js_new_source_buf(JSContext *ctx, const void *data,', '                                     uint32_t len);']
        if k == ext('js_free_source_buf')[0]:
            pre += ['QJS_INTERNAL void js_free_source_buf(JSRuntime *rt, JSSourceBuf *sb);']
        continue
    pre.append(edits.get(k, line(k)))
H += pre
for a, b in moves + copies:
    H += [''] + emit((a, b))
    if line(b).startswith('} JSOpCode;'):
        H += ['', 'extern QJS_INTERNAL const JSOpCode opcode_info[OP_COUNT + (OP_TEMP_END - OP_TEMP_START)];']
H += ['', '/* Functions one file defines for the other. */'] + gen_protos + ['', '#endif /* QUICKJS_INTERNAL_H */', '']

# runtime
R = lic + ['', '#include "quickjs-internal.h"', '']
for a, b in sorted(keep_in_rt):
    R += emit((a, b)) + ['']
for k in range(PRELUDE_END+1, N+1):
    if k in moved or inparser(k): continue
    R.append(edits.get(k, line(k)))
for name in ('js_new_source_buf', 'js_free_source_buf'):
    pass
# parser
P = lic + ['', '#include "quickjs-internal.h"', '']
for a, b in regions:
    P += [''] + [edits.get(k, line(k)) for k in range(a, b+1) if k not in moved]
P.append('')

open(QJS + '/quickjs-internal.h', 'w').write('\n'.join(H))
open(QJS + '/quickjs.c', 'w').write('\n'.join(R))
open(QJS + '/quickjs-parser.c', 'w').write('\n'.join(P))
print('regions', regions, file=sys.stderr)
