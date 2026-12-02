import { assert } from "./assert.js";
import cases from "./fixture_number_to_string_radix.js";

// Number.prototype.toString(radix) emits V8's digits: the shortest fraction
// that stays within half the gap to the neighboring doubles, rounded half to
// even. Math.random().toString(36) IDs are the common case.
const view = new DataView(new ArrayBuffer(8));
function fromBits(bits) {
    view.setBigUint64(0, BigInt("0x" + bits));
    return view.getFloat64(0);
}

assert(fromBits("3fe22546a293264e").toString(36), "0.kewaq7mccea");
assert((0.5).toString(36), "0.i");
assert((-255.5).toString(16), "-ff.8");
assert((0.1).toString(3), "0.0022002200220022002200220022002201");
assert((2 ** 60 + 2 ** 10).toString(36), "8rc4kbdvssw0");
assert((-0).toString(2), "0");

const failures = [];
for (const [bits, radix, expected] of cases) {
    const d = fromBits(bits);
    const actual = d.toString(radix);
    if (actual !== expected)
        failures.push(`${bits} (${d}) radix ${radix}: got ${actual}, expected ${expected}`);
}
assert(failures.length, 0, failures.slice(0, 10).join("\n"));
