import { assert } from "./assert.js";

/* ClassElement early errors: a field named "constructor" is a SyntaxError,
   and so is a static field or method named "prototype". An instance field
   named "prototype" is allowed, as are computed keys that evaluate to either
   name. Expectations match Node.js 22. */

function parses(src) {
    try {
        new Function(src);
        return true;
    } catch (e) {
        if (!(e instanceof SyntaxError))
            throw e;
        return false;
    }
}

function valid(src) {
    assert(parses(src), true, src);
}

function invalid(src) {
    assert(parses(src), false, src);
}

valid("class A { prototype = 1 }");
valid("class A { prototype }");
valid("class A { 'prototype' = 1 }");
valid('class A { "prototype" }');
invalid("class A { static prototype = 1 }");
invalid("class A { static prototype }");
invalid("class A { static 'prototype' = 1 }");

invalid("class A { constructor = 1 }");
invalid("class A { constructor }");
invalid("class A { 'constructor' = 1 }");
invalid('class A { "constructor" }');
invalid("class A { static constructor = 1 }");
invalid("class A { static 'constructor' }");

valid("class A { ['constructor'] = 1 }");
valid("class A { ['prototype'] = 1 }");
valid("class A { static ['constructor'] = 1 }");

valid("class A { #prototype = 1 }");
valid("class A { static #prototype = 1 }");
invalid("class A { #constructor = 1 }");
invalid("class A { static #constructor = 1 }");

valid("class A { prototype() {} }");
valid("class A { get prototype() {} set prototype(v) {} }");
valid("class A { static constructor() {} }");
valid("class A { static get constructor() {} }");
invalid("class A { static prototype() {} }");
invalid("class A { static get prototype() {} }");
invalid("class A { get constructor() {} }");
invalid("class A { *constructor() {} }");
invalid("class A { async constructor() {} }");
invalid("class A { #constructor() {} }");

class Instance { prototype = 1; 'x' = 2; }
assert(new Instance().prototype, 1);
assert(Object.hasOwn(new Instance(), "prototype"), true);
assert(typeof Instance.prototype, "object");

class Computed {
    ["constructor"] = 1;
    static ["constructor"] = 2;
}
assert(Object.hasOwn(new Computed(), "constructor"), true);
assert(new Computed().constructor, 1);
assert(Computed.constructor, 2);

let threw = false;
try {
    class StaticComputed { static ["prototype"] = 1; }
} catch (e) {
    threw = e instanceof TypeError;
}
assert(threw, true, "static ['prototype'] field throws a TypeError");
