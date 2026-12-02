import { assert, assertThrows } from "./assert.js";
import * as self from "./module-closure-vars.js";

// Module code holds its top-level bindings as closure variables, and the
// compiler looks them up by name in a hash table once there are 32 or more.
// Every lookup below must resolve to the binding that an in-order scan of the
// closure variables finds.

let v0 = 0, v1 = 1, v2 = 2, v3 = 3, v4 = 4, v5 = 5, v6 = 6, v7 = 7;
let v8 = 8, v9 = 9, v10 = 10, v11 = 11, v12 = 12, v13 = 13, v14 = 14;
let v15 = 15, v16 = 16, v17 = 17, v18 = 18, v19 = 19, v20 = 20, v21 = 21;
let v22 = 22, v23 = 23, v24 = 24, v25 = 25, v26 = 26, v27 = 27, v28 = 28;
let v29 = 29, v30 = 30, v31 = 31, v32 = 32, v33 = 33, v34 = 34, v35 = 35;
let v36 = 36, v37 = 37, v38 = 38, v39 = 39;
const c0 = "const";
export { v18 as renamed };

function sum() {
    return v0 + v1 + v2 + v3 + v4 + v5 + v6 + v7 + v8 + v9 + v10 + v11 + v12 +
        v13 + v14 + v15 + v16 + v17 + v18 + v19 + v20 + v21 + v22 + v23 + v24 +
        v25 + v26 + v27 + v28 + v29 + v30 + v31 + v32 + v33 + v34 + v35 + v36 +
        v37 + v38 + v39;
}
assert(sum(), 780);
assert((() => v0 + v39)(), 39);
assert(self.renamed, 18);

function argShadow(v3) { return v3; }
assert(argShadow("arg"), "arg");
function localShadow() { let v4 = "local"; return [v4, v5]; }
assert(localShadow().join(), "local,5");

// direct eval at module scope
assert(eval("v5 + v39"), 44);
assert(eval("let v20 = 'lex'; v20"), "lex");
assert(v20, 20);
eval("var v19 = 'eval var'");
assert(v19, 19);
eval("v6 = 'set by eval'");
assert(v6, "set by eval");
assertThrows(TypeError, () => eval("c0 = 1"));
assert(eval("eval('v14')"), 14);

// direct eval in functions that reference module bindings
function evalArg(v7) { return eval("v7 + ':' + v8"); }
assert(evalArg("arg"), "arg:8");
function evalBlock() { let v9 = "fn"; { let v9 = "block"; return eval("v9"); } }
assert(evalBlock(), "block");
function evalArguments(a) { return eval("arguments.length + v10"); }
assert(evalArguments(1, 2), 12);

// closures created during eval see later assignments
const getV11 = eval("() => v11");
function makeGetter() { return eval("() => v12 + v13"); }
const getV12V13 = makeGetter();
v11 = "later";
v12 = 100;
assert(getV11(), "later");
assert(getV12V13(), 113);

// class fields and private names
class Point {
    #x = v15;
    static s = v16;
    y = v17;
    getX() { return eval("this.#x"); }
}
assert(new Point().getX(), 15);
assert(Point.s, 16);
assert(new Point().y, 17);

// global references
globalThis.g0 = "global";
assert(g0, "global");
assert(eval("g0"), "global");
assert(typeof notDefinedAnywhere, "undefined");
assert(eval("typeof notDefinedAnywhere"), "undefined");

// sloppy functions with 32 or more variables, var objects and with
const decls = Array.from({ length: 40 }, (_, i) => `var w${i + 1} = ${i + 1};`).join(" ");
const sloppy = (0, eval)(`(function (w0) {
    ${decls}
    var r = [eval("w0"), eval("w1 + w40")];
    eval("var w41 = 41; var w2 = 'redefined'");
    r.push(w41, w2, eval("w41 + w3"));
    with ({ w3: "with" }) {
        r.push(w3, eval("w3 + w4"), eval("w5"));
    }
    return r;
})`);
assert(sloppy("arg").join(), "arg,41,41,redefined,44,with,with4,5");
const redecl = (0, eval)(`(function () {
    ${decls}
    let lex = 1;
    try {
        eval("var lex = 2");
    } catch (e) {
        return e instanceof SyntaxError;
    }
    return false;
})`);
assert(redecl(), true);
