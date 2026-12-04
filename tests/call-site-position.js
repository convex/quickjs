import { assert } from "./assert.js";

/* Stack traces place a call where V8 does, so that stacks match between the
   engines: at the name the callee ends in (an identifier, a contextual or
   strict mode reserved word, or 'super'), else at the call's '('; at 'new'
   for a constructor call; at the template of a tagged template; and a
   suspended async function at its 'await'. The expected positions are what
   node 22 reports for the same source, independent of how the arguments
   are laid out. */

const PRELUDE = 'function thrower() { throw new Error("x"); } ' +
      'const o = { p: { q: thrower } }; ' +
      'async function inner() { await null; throw new Error("y"); } ' +
      'const ao = { p: { inner } };\n';

// [description, body of f (starting on line 3), expected line:col, frame]
const syncCases = [
    ["identifier", "thrower();", "3:1"],
    ["multi-line arguments", "thrower(\n  1,\n  2\n);", "3:1"],
    ["method", "o.p.q(\n  1,\n  2\n);", "3:5"],
    ["method on its own line", "o.p\n  .q(1);", "4:4"],
    ["computed method", "o.p[\"q\"](\n  1);", "3:9"],
    ["keyword method name", "o.p.if = thrower; o.p.if(\n  1);", "3:25"],
    ["contextual keyword method name", "o.p.get = thrower; o.p.get(\n  1);", "3:24"],
    ["optional call", "o.p.q?.(\n  1);", "3:8"],
    ["optional member", "o?.p.q(\n  1);", "3:6"],
    ["parenthesized callee", "(0, o.p.q)(\n  1);", "3:11"],
    ["call of a call result", "(() => thrower)()(\n  1);", "3:18"],
    ["immediately invoked function", "(function () { throw new Error(\"x\"); })(\n  1);", "3:40"],
    ["spread arguments", "o.p.q(1,\n  ...[2]);", "3:5"],
    ["call in the arguments", "o.p.q(Math.abs(\n  -1));", "3:5"],
    ["chained", "[1].map((x) => x)\n  .filter(thrower);", "4:4"],
    ["new", "new thrower(\n  1);", "3:1"],
    ["new without arguments", "new o.p.q;", "3:1"],
    ["new of a member", "new o.p.q(\n  1);", "3:1"],
    ["tagged template", "thrower`a${\n  1}`;", "3:8"],
    ["tagged template on a method", "o.p.q`a`;", "3:6"],
    ["private method", "class C { #m() { throw new Error(\"x\"); } run() { this.#m(\n  1); } } new C().run();", "3:57", "run"],
    ["super method", "class B { m() { throw new Error(\"x\"); } } class D extends B { m() { super.m(\n  1); } } new D().m();", "3:23", "m"],
    ["super constructor", "class B { constructor() { throw new Error(\"x\"); } } class D extends B { constructor() { super(\n  1); } } new D();", "3:89", "D"],
];

const asyncCases = [
    ["await of a call", "const r = await inner(\n  1,\n  2);", "3:11"],
    ["await of a method call", "return await ao.p.inner(\n  1);", "3:8"],
    ["await of a parenthesized call", "await (\n  inner());", "3:1"],
    ["await of a variable", "const v = inner();\nawait v;", "4:1"],
    ["await in an expression", "const x = 1 + await inner();", "3:15"],
    ["await of an optional call", "await ao.p.inner?.(\n  1);", "3:1"],
];

function position(stack, name) {
    const re = new RegExp(`^\\s*at (async |new )?(\\S+\\.)?${name} .*:(\\d+):(\\d+)\\)?$`);
    for (const line of stack.split("\n")) {
        const m = re.exec(line);
        if (m)
            return `${m[3]}:${m[4]}`;
    }
    return stack;
}

for (const [desc, body, expected, frame = "f"] of syncCases) {
    const f = (0, eval)(PRELUDE + "(function f() {\n" + body + "\n})");
    let stack;
    try {
        f();
    } catch (e) {
        stack = e.stack;
    }
    assert(position(stack, frame), expected, desc);
}

for (const [desc, body, expected] of asyncCases) {
    const f = (0, eval)(PRELUDE + "(async function f() {\n" + body + "\n})");
    let stack;
    try {
        await f();
    } catch (e) {
        stack = e.stack;
    }
    assert(position(stack, "f"), expected, desc);
}
