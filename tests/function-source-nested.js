import * as std from "qjs:std";
import * as bjson from "qjs:bjson";
import { assert } from "./assert.js";

const src = `/* é ü 😀 */ (function outer(x) {
  function inner(y) {
    const arrow = z => z + y;
    const arrowBody = (z) => { return z * x; /* 😀 */ };
    return {
      arrow,
      arrowBody,
      deep: function deep() { return function deeper() { return () => x; }; },
    };
  }
  class Base {}
  class K extends Base {
    static #p = 1;
    static { K.s = K.#p; }
    constructor() { super(); }
    method(a) { return a; }
    get g() { return 1; }
    set g(v) {}
    static async *ag() { yield 1; }
    ['comp' + 'uted']() {}
  }
  class D extends K { m() {} }
  const obj = { short() { return "é"; }, async am() {}, *gm() {} };
  async function af() { await 0; }
  function* gen() { yield 1; }
  async (a) => a;
  return { inner, i: inner(1), Base, K, D, obj, af, gen,
           aa: async (a) => a, ag: async function* ag() {} };
})`;

function source_between(start, end) {
    const i = src.indexOf(start);
    assert(i >= 0, true, start);
    const j = src.indexOf(end, i);
    assert(j >= 0, true, end);
    return src.slice(i, j + end.length);
}

function check_function_sources(outer) {
    const r = outer(2);
    const i = r.i;
    const K = r.K;
    const desc = Object.getOwnPropertyDescriptor(K.prototype, "g");
    const cases = [
        [outer, src.slice(src.indexOf("(function") + 1, -1)],
        [r.inner, source_between("function inner(y)", "\n  }")],
        [i.arrow, "z => z + y"],
        [i.arrowBody, "(z) => { return z * x; /* 😀 */ }"],
        [i.deep, source_between("function deep()", "}; }")],
        [i.deep(), "function deeper() { return () => x; }"],
        [i.deep()(), "() => x"],
        [r.Base, "class Base {}"],
        [K, source_between("class K extends Base {", "\n  }")],
        [r.D, "class D extends K { m() {} }"],
        [r.D.prototype.m, "m() {}"],
        [K.prototype.method, "method(a) { return a; }"],
        [desc.get, "get g() { return 1; }"],
        [desc.set, "set g(v) {}"],
        [K.ag, "async *ag() { yield 1; }"],
        [K.prototype.computed, "['comp' + 'uted']() {}"],
        [r.obj.short, 'short() { return "é"; }'],
        [r.obj.am, "async am() {}"],
        [r.obj.gm, "*gm() {}"],
        [r.af, "async function af() { await 0; }"],
        [r.gen, "function* gen() { yield 1; }"],
        [r.aa, "async (a) => a"],
        [r.ag, "async function* ag() {}"],
    ];
    for (const [f, expected] of cases)
        assert(f.toString(), expected);
    assert(K.s, 1);
}

function check_outlives_outer() {
    const f = std.evalScript(src)(3).i.deep()();
    std.gc();
    assert(f.toString(), "() => x");
    assert(f(), 3);
}

function check_function_constructor() {
    const f = new Function("a", "b", "return () => a + b;");
    assert(f.toString(), "function anonymous(a,b\n) {\nreturn () => a + b;\n}");
    assert(f(1, 2).toString(), "() => a + b");
}

function eval_bytecode(src) {
    const compiled = std.evalScript(src, {compile_only: true});
    const buf = bjson.write(compiled, bjson.WRITE_OBJ_BYTECODE);
    const read = bjson.read(buf, 0, buf.byteLength, bjson.READ_OBJ_BYTECODE);
    return std.evalScript(read, {eval_function: true});
}

function check_separate_buffers() {
    // Each top-level function has its own source buffer.
    const src = `var a = function a() { return () => 1; };
var b = (y) => { return function c() { return y; }; };
var E = class E { m() { return 2; } };
[a, b, E];`;
    const check_sources = ([a, b, E]) => {
        assert(a.toString(), "function a() { return () => 1; }");
        assert(a().toString(), "() => 1");
        assert(b.toString(), "(y) => { return function c() { return y; }; }");
        assert(b(1).toString(), "function c() { return y; }");
        assert(E.toString(), "class E { m() { return 2; } }");
        assert(E.prototype.m.toString(), "m() { return 2; }");
    };
    check_sources(std.evalScript(src));
    check_sources(eval_bytecode(src));
}

function check_bytecode_shares_source() {
    const text = "function f() { return function g() { return () => 1; }; }";
    const compiled = std.evalScript(`(${text})`, {compile_only: true});
    const buf = bjson.write(compiled, bjson.WRITE_OBJ_BYTECODE);
    const tab = new Uint8Array(buf);
    const find = (from) => {
        for (let i = from; i + text.length <= tab.length; i++) {
            let j = 0;
            while (j < text.length && tab[i + j] === text.charCodeAt(j))
                j++;
            if (j === text.length)
                return i;
        }
        return -1;
    };
    // f, g and the arrow function share one copy of the text, which
    // follows its length.
    const i = find(0);
    assert(i > 0, true);
    assert(find(i + 1), -1);
    assert(tab[i - 1], text.length);

    // A length of 0 refers to the previous buffer, and there is none. A
    // checksum of 0xffffffff is exempt from verification.
    tab[i - 1] = 0;
    tab.fill(0xff, 1, 5);
    let message;
    try {
        bjson.read(buf, 0, buf.byteLength, bjson.READ_OBJ_BYTECODE);
    } catch (e) {
        message = String(e);
    }
    assert(message, "SyntaxError: invalid source range");
}

check_function_sources(std.evalScript(src));
check_separate_buffers();
check_bytecode_shares_source();
check_outlives_outer();
check_function_constructor();
check_function_sources(eval_bytecode(src));
