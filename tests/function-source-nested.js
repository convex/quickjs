import * as std from "qjs:std";
import * as bjson from "qjs:bjson";
import { assert } from "./assert.js";

// Every function compiled from one script shares one copy of its source
// text; check that each still reports exactly its own range of it, for
// each kind of function, nested several levels deep, after non-ASCII
// text, and after a bytecode round trip.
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

// The text from the first occurrence of `start` through the first
// occurrence of `end` after it.
function between(start, end) {
    const i = src.indexOf(start);
    assert(i >= 0, true, start);
    const j = src.indexOf(end, i);
    assert(j >= 0, true, end);
    return src.slice(i, j + end.length);
}

function check(outer) {
    const r = outer(2);
    const i = r.i;
    const K = r.K;
    const desc = Object.getOwnPropertyDescriptor(K.prototype, "g");
    const cases = [
        [outer, src.slice(src.indexOf("(function") + 1, -1)],
        [r.inner, between("function inner(y)", "\n  }")],
        [i.arrow, "z => z + y"],
        [i.arrowBody, "(z) => { return z * x; /* 😀 */ }"],
        [i.deep, between("function deep()", "}; }")],
        [i.deep(), "function deeper() { return () => x; }"],
        [i.deep()(), "() => x"],
        [r.Base, "class Base {}"],
        [K, between("class K extends Base {", "\n  }")],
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

// Keep only inner functions alive: they must keep the shared source.
function check_outlives_outer() {
    let f = std.evalScript(src)(3).i.deep()();
    std.gc();
    assert(f.toString(), "() => x");
    assert(f(), 3);
}

function check_function_constructor() {
    const f = new Function("a", "b", "return () => a + b;");
    assert(f.toString(), "function anonymous(a,b\n) {\nreturn () => a + b;\n}");
    assert(f(1, 2).toString(), "() => a + b");
}

function check_bytecode_round_trip() {
    const compiled = std.evalScript(src, {compile_only: true});
    const buf = bjson.write(compiled, bjson.WRITE_OBJ_BYTECODE);
    const read = bjson.read(buf, 0, buf.byteLength, bjson.READ_OBJ_BYTECODE);
    check(std.evalScript(read, {eval_function: true}));
}

// Text between top-level functions is not kept, so these land in
// separate shared buffers.
function check_separate_runs() {
    const pad = "x".repeat(1000);
    const src = `var a = function a() { return () => 1; };
var pad1 = "${pad}";
var b = (y) => { return function c() { return y; }; };
var pad2 = "${pad}";
var E = class E { m() { return 2; } };
[a, b, E];`;
    const expected = (fns) => {
        const [a, b, E] = fns;
        assert(a.toString(), "function a() { return () => 1; }");
        assert(a().toString(), "() => 1");
        assert(b.toString(), "(y) => { return function c() { return y; }; }");
        assert(b(1).toString(), "function c() { return y; }");
        assert(E.toString(), "class E { m() { return 2; } }");
        assert(E.prototype.m.toString(), "m() { return 2; }");
    };
    expected(std.evalScript(src));
    const compiled = std.evalScript(src, {compile_only: true});
    const buf = bjson.write(compiled, bjson.WRITE_OBJ_BYTECODE);
    const read = bjson.read(buf, 0, buf.byteLength, bjson.READ_OBJ_BYTECODE);
    expected(std.evalScript(read, {eval_function: true}));
}

check(std.evalScript(src));
check_separate_runs();
check_outlives_outer();
check_function_constructor();
check_bytecode_round_trip();
