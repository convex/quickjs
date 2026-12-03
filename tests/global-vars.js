import * as std from "qjs:std";
import { assert } from "./assert.js";

// Module code, global code and sloppy direct eval code keep their top-level
// declarations in a list, and each declaration looks its name up in it, by
// hash once the list holds 32 or more. The hash must find the entry the scan
// finds, so a program compiles the same way however many other declarations
// come before or between its own.

var v0 = 0, v1 = 1, v2 = 2, v3 = 3, v4 = 4, v5 = 5, v6 = 6, v7 = 7;
let l0 = 0, l1 = 1, l2 = 2, l3 = 3, l4 = 4, l5 = 5, l6 = 6, l7 = 7;
const c0 = 0, c1 = 1, c2 = 2, c3 = 3, c4 = 4, c5 = 5, c6 = 6, c7 = 7;
function f0() { return 0; }
function f1() { return 1; }
async function f2() { return 2; }
function* f3() { yield 3; }
class K0 {}
class K1 extends K0 {}
{ var b0 = "block"; }
var v0 = "redeclared";
export default function () { return "default"; }
export { l7 as exported };

assert(v0 + v7 + l0 + l7 + c0 + c7, "redeclared70707");
assert(f0() + f1() + f3().next().value, 4);
assert(Object.getPrototypeOf(K1), K0);
assert(b0, "block");

function compile(src, module) {
    try {
        std.evalScript(src, { compile_module: module, compile_only: true });
        return "ok";
    } catch (e) {
        return `${e.name}: ${e.message}`;
    }
}

function filler(n) {
    let s = "";
    for (let i = 0; i < n; i++) {
        s += [`var d${i};`, `let d${i};`, `const d${i} = 0;`,
              `function d${i}() {}`, `class d${i} {}`, `{ var d${i}; }`][i % 6];
        s += "\n";
    }
    return s;
}

const ok = "ok", err = "SyntaxError";

// [declarations, result as a module, result as a script], where the spec and
// V8 agree on whether the program is valid
const controls = [
    [["var x;", "var x;"], ok, ok],
    [["var x;", "let x;"], err, err],
    [["let x;", "var x;"], err, err],
    [["let x;", "let x;"], err, err],
    [["const x = 1;", "var x;"], err, err],
    [["function x() {}", "function x() {}"], err, ok],
    [["function x() {}", "let x;"], err, err],
    [["var x;", "function x() {}"], err, ok],
    [["class x {}", "var x;"], err, err],
    [["{ var x; }", "let x;"], err, err],
    [["{ { var x; } }", "let x;"], err, err],
    [["{ { var x; } let x; }"], err, err],
    [["var x;", "{ let x; { var x; } }"], err, err],
    [["{ function x() {} }", "var x;"], ok, ok],
];
for (const [decls, asModule, asScript] of controls) {
    const src = decls.join("\n");
    assert(compile(src, true).split(":")[0], asModule, src);
    assert(compile(src, false).split(":")[0], asScript, src);
}

// Programs whose result depends on which earlier declaration of a name the
// lookup finds. QuickJS accepts some of them although the spec rejects them,
// so only their independence from the other declarations is checked.
const firstMatch = [
    ["let x;", "function x() {}"],
    ["function x() {}", "var x;"],
    ["let x;", "{ var x; }"],
    ["{ var x; }", "{ { var x; } let x; }"],
    ["var x;", "var x;", "{ { var x; } let x; }"],
];

// Each program must compile to the same result, error message included, with
// other declarations before it or between its first declaration and the rest.
for (const n of [1, 31, 32, 33, 64, 65, 1000]) {
    for (const decls of [...controls.map((c) => c[0]), ...firstMatch]) {
        for (const module of [true, false]) {
            const expected = compile(decls.join("\n"), module);
            for (const src of [filler(n) + decls.join("\n"),
                               decls[0] + "\n" + filler(n) + decls.slice(1).join("\n")])
                assert(compile(src, module), expected, src);
        }
    }
}

// global eval code and sloppy direct eval code with many declarations
(0, eval)(filler(40).replaceAll("d", "gs") + "var gs0 = 'again'; function gsf() { return gs0; }");
assert(gsf(), "again");
assert(typeof gs3, "function");
assert("gs5" in globalThis, true);
assert("gs1" in globalThis, false);
const evalDecls = new Function("src", "eval(src); return [evf(), typeof ev3, typeof ev1];");
assert(evalDecls(filler(40).replaceAll("d", "ev") + "var ev0 = 'eval var'; function evf() { return ev0; }").join(),
       "eval var,function,undefined");
