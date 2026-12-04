import { assert } from "./assert.js";

/* Appending at an array's length is a [[Set]] like any other, so an
   accessor or a read-only property at that index anywhere on the
   prototype chain decides the outcome. The engine skips the prototype
   chain for an array whose prototype is a realm's Array.prototype until
   that realm's Array.prototype or Object.prototype gets an index property
   or Array.prototype gets a new prototype, so each case below starts from
   a fresh realm. */

function run(src) {
    return $262.createRealm().evalScript(src);
}

function range(n) {
    return Array.from({ length: n }, (_, i) => i);
}

/* appends at index n to a literal of n elements, to an array grown by n
   appends and to a literal of n + 1 elements after pop(), assigning in
   sloppy and strict code and calling push. The script appends to no other
   array, since the property under test would apply to it too. */
function appendScript(setup, n) {
    return `
        ${setup}
        var arrays = [[${range(n)}], [], [${range(n + 1)}]];
        for (var i = 0; i < ${n}; i++)
            arrays[1][i] = i;
        arrays[2].pop();
        function sloppySet(a, v) { a[${n}] = v; }
        function strictSet(a, v) { "use strict"; a[${n}] = v; }
        var out = "";
        arrays.forEach(function (a) {
            sloppySet(a, "x");
            out += [Object.hasOwn(a, ${n}), a[${n}], a.length] + ",";
            try {
                strictSet(a, "x");
                out += "no throw,";
            } catch (e) {
                out += e.constructor.name + ",";
            }
            try {
                a.push("y");
                out += "no throw,";
            } catch (e) {
                out += e.constructor.name + ",";
            }
            out += [Object.hasOwn(a, ${n}), a.length] + ";";
        });
        out;
    `;
}

function rejected(n, value) {
    return `false,${value},${n},TypeError,TypeError,false,${n};`.repeat(3);
}

/* a getter-only accessor on Object.prototype */
for (let n = 1; n <= 6; n++) {
    assert(run(appendScript(`
        Object.defineProperty(Object.prototype, ${n}, { get() { return "G"; } });
    `, n)), rejected(n, "G"), `Object.prototype getter at ${n}`);
}

/* a read-only data property on Object.prototype */
assert(run(appendScript(`
    Object.defineProperty(Object.prototype, 3, { value: "R" });
`, 3)), rejected(3, "R"));

/* a getter on Array.prototype */
assert(run(appendScript(`
    Object.defineProperty(Array.prototype, 3, { get() { return "G"; } });
`, 3)), rejected(3, "G"));

/* a getter on an object inserted between Array.prototype and
   Object.prototype */
assert(run(appendScript(`
    var c = {};
    Object.defineProperty(c, 3, { get() { return "G"; } });
    Object.setPrototypeOf(Array.prototype, c);
`, 3)), rejected(3, "G"));

/* a setter on Object.prototype receives the appended value */
assert(run(`
    var log = "";
    Object.defineProperty(Object.prototype, 2, {
        set(v) { log += v + (this === a) + ","; }
    });
    var a = [0, 1];
    a[2] = "x";
    a.push("y");
    log + a.length + "," + Object.hasOwn(a, 2);
`), "xtrue,ytrue,3,false");

/* a proxy in the prototype chain sees the append */
assert(run(`
    var log = "";
    Object.setPrototypeOf(Array.prototype, new Proxy({}, {
        set(t, k, v, r) { log += k + ","; return Reflect.set(t, k, v, r); }
    }));
    var a = [0, 1];
    a[2] = "x";
    a.push("y");
    log + a.length;
`), "2,3,4");

/* the Object.prototype of another realm, changed from this one */
{
    const r = $262.createRealm();
    const a = r.evalScript("var a = [0, 1, 2]; a");
    Object.defineProperty(r.global.Object.prototype, 3, { get() { return "G"; } });
    let e;
    try {
        a[3] = "x";
    } catch (err) {
        e = err;
    }
    assert(e instanceof TypeError, true);
    assert(r.evalScript("a[3] = 'x'; Object.hasOwn(a, 3) + ',' + a[3] + ',' + a.length"), "false,G,3");
    const b = [0, 1, 2];
    b[3] = "x";
    assert(Object.hasOwn(b, 3), true);
}

/* builtins that append to arrays they create, or to lists the spec keeps
   internal, call no setter on the prototype chain */
assert(run(`
    var calls = 0;
    for (var i = 0; i < 3; i++)
        Object.defineProperty(Object.prototype, i, { set(v) { calls++; } });
    [
        JSON.stringify(Object.groupBy([1, 2, 3], () => "k").k),
        JSON.stringify(Map.groupBy([1, 2, 3], () => "k").get("k")),
        JSON.stringify([[[1]]]),
        JSON.stringify({ a: 1, b: 2, c: 3 }, ["a", "b", "c"]),
        JSON.stringify(Array(1, 2, 3)),
        JSON.stringify("aaa".match(/a/g)),
        calls,
    ].join(";");
`), '[1,2,3];[1,2,3];[[[1]]];{"a":1,"b":2,"c":3};[1,2,3];["a","a","a"];0');

/* JSON.stringify still detects a cycle when Object.prototype has a setter
   at the cycle's depth */
assert(run(`
    Object.defineProperty(Object.prototype, 1, { set(v) {} });
    var o = { p: {} };
    o.p.q = o;
    try {
        JSON.stringify(o);
        "no throw";
    } catch (e) {
        e.constructor.name;
    }
`), "TypeError");

/* Iterator.zip and Iterator.zipKeyed keep their lists in null-prototype
   objects and define the elements of zip's results, and Array.fromAsync
   passes null-prototype descriptors, so none of them observe Object.prototype
   or Array.prototype */
for (const holder of ["Object.prototype", "Array.prototype"]) {
    for (const prop of ["get() { return 'G'; }, set(v) { sets++; }", "value: 'R'"]) {
        assert(run(`
            var sets = 0;
            for (var i = 0; i < 3; i++)
                Object.defineProperty(${holder}, i, { ${prop}, configurable: true });
            [
                JSON.stringify(Iterator.zip([[1, 2], [3, 4]]).toArray()),
                JSON.stringify(Iterator.zip([[1, 2], [3]], { mode: "longest", padding: ["a", "b"] }).toArray()),
                JSON.stringify(Iterator.zipKeyed({ x: [1, 2], y: [3, 4] }, { mode: "strict" }).toArray()),
                sets,
            ].join(";");
        `), '[[1,3],[2,4]];[[1,3],[2,"b"]];[{"x":1,"y":3},{"x":2,"y":4}];0', `${holder} { ${prop} }`);
    }
}
{
    const r = $262.createRealm();
    assert(await r.evalScript(`
        Object.defineProperty(Object.prototype, "get", { value() { return "G"; }, writable: true, configurable: true });
        Array.fromAsync([1, 2]).then((a) => JSON.stringify(a), (e) => e.constructor.name);
    `), "[1,2]");
}

/* every realm's Object.prototype is an immutable prototype, so its
   Array.prototype's flag can't go stale through a change made from another
   realm */
{
    const r = $262.createRealm();
    let error;
    try {
        Object.setPrototypeOf(r.global.Object.prototype, { get 2() { return "G"; } });
    } catch (e) {
        error = e.constructor.name;
    }
    assert(error, "TypeError");
    assert(Reflect.setPrototypeOf(r.global.Object.prototype, {}), false);
    assert(r.evalScript("var a = [0, 1]; a.push('y'); a[2] + ',' + a.length"), "y,3");
}

/* defining an element at or past the length of a non-extensible array
   fails and leaves the length alone, for a fast array and for one that
   Object.seal() and Object.freeze() turned into a plain array */
for (const prevent of [Object.preventExtensions, Object.seal, Object.freeze]) {
    for (const n of [0, 1, 4]) {
        const grown = [];
        for (let i = 0; i < n; i++)
            grown[i] = i;
        for (const a of [range(n), grown]) {
            prevent(a);
            let error;
            try {
                Object.defineProperty(a, n, { value: "x", writable: true, enumerable: true, configurable: true });
            } catch (e) {
                error = e.constructor.name;
            }
            assert(error, "TypeError");
            assert(a.length, n);
            assert(Reflect.defineProperty(a, n + 1, { value: "x" }), false);
            assert(a.length, n);
            assert(Object.getOwnPropertyDescriptor(a, n), undefined);
        }
    }
}
