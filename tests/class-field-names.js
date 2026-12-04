import { assert, assertThrows } from "./assert.js";

function assertSyntaxError(src) {
    assertThrows(SyntaxError, () => new Function(src));
}

new Function("class A { prototype = 1 }");
new Function("class A { prototype }");
new Function("class A { 'prototype' = 1 }");
new Function('class A { "prototype" }');
assertSyntaxError("class A { static prototype = 1 }");
assertSyntaxError("class A { static prototype }");
assertSyntaxError("class A { static 'prototype' = 1 }");

assertSyntaxError("class A { constructor = 1 }");
assertSyntaxError("class A { constructor }");
assertSyntaxError("class A { 'constructor' = 1 }");
assertSyntaxError('class A { "constructor" }');
assertSyntaxError("class A { static constructor = 1 }");
assertSyntaxError("class A { static 'constructor' }");

new Function("class A { ['constructor'] = 1 }");
new Function("class A { ['prototype'] = 1 }");
new Function("class A { static ['constructor'] = 1 }");

new Function("class A { #prototype = 1 }");
new Function("class A { static #prototype = 1 }");
assertSyntaxError("class A { #constructor = 1 }");
assertSyntaxError("class A { static #constructor = 1 }");

new Function("class A { prototype() {} }");
new Function("class A { get prototype() {} set prototype(v) {} }");
new Function("class A { static constructor() {} }");
new Function("class A { static get constructor() {} }");
assertSyntaxError("class A { static prototype() {} }");
assertSyntaxError("class A { static get prototype() {} }");
assertSyntaxError("class A { get constructor() {} }");
assertSyntaxError("class A { *constructor() {} }");
assertSyntaxError("class A { async constructor() {} }");
assertSyntaxError("class A { #constructor() {} }");

class Instance { prototype = 1; }
const instance = new Instance();
assert(instance.prototype, 1);
assert(Object.hasOwn(instance, "prototype"), true);
assert(typeof Instance.prototype, "object");

class Computed {
    ["constructor"] = 1;
    static ["constructor"] = 2;
}
const computed = new Computed();
assert(Object.hasOwn(computed, "constructor"), true);
assert(computed.constructor, 1);
assert(Computed.constructor, 2);

assertThrows(TypeError, () => {
    class StaticComputed { static ["prototype"] = 1; }
});
