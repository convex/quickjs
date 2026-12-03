import { assert } from "./assert.js";

// Expected strings come from Node.js 22.

const view = new DataView(new ArrayBuffer(8));
function fromBits(bits) {
    view.setBigUint64(0, BigInt("0x" + bits));
    return view.getFloat64(0);
}

function check(d, radix, expected) {
    assert(d.toString(radix), expected, `${d}.toString(${radix})`);
}

// Fractional values, including Math.random().toString(36) regressions.
check(fromBits("3fe22546a293264e"), 36, "0.kewaq7mccea");
check(fromBits("3feaa7d2043c3b2f"), 36, "0.tzjsf6ipshf");
check(fromBits("3fe83f0427afab4a"), 36, "0.r9ywaoakaq9");
check(fromBits("3c050b358a339581"), 36, "0.000000000000obor20hlm6a");
check(fromBits("3fc75d5fe9a1040c"), 16, "0.2ebabfd3420818");
check(fromBits("3f4132d2ade23edc"), 8, "0.000211455125570437334");
check(1.3, 7, "1.204620462046204621");
check(1.3, 35, "1.ahhhhhhhhhn");
check(0.1, 3, "0.0022002200220022002200220022002201");
check(0.5, 36, "0.i");

// Round up with a remainder above one half.
check(fromBits("4010000000000001"), 3, "11.00000000000000000000000000000002");
check(fromBits("3ff0000000000002"), 3, "1.00000000000000000000000000000001");

// Halfway cases with an odd last digit round up.
check(30624.5, 27, "1f06.ddddddde");
check(453525.5, 15, "8e5a0.777777778");

// Carry through the last fraction digit.
check(fromBits("3fe1c71c71c71c71"), 3, "0.12");
check(fromBits("3ff5555555555555"), 3, "1.1");

// Large integers have trailing zero digits beyond the double's precision.
check(2 ** 60 + 2 ** 10, 36, "8rc4kbdvssw0");
check(fromBits("4c9cdf38a2a7b2c8"), 36, "2c4gt9kbqoe80000000000000000000000000000");
check(fromBits("48bc77d4babdf85c"), 16, "1c77d4babdf85c0000000000000000000000");
check(fromBits("c4c6efe16c73fe01"), 13, "-b52528c81019121000000");
check(Number.MAX_VALUE, 36, "1a1e4vngaiqo" + "0".repeat(187));
check(Number.MAX_VALUE, 2, "1".repeat(53) + "0".repeat(971));

// The smallest subnormal exercises the fraction buffer limit.
check(Number.MIN_VALUE, 2, "0." + "0".repeat(1073) + "1");
check(Number.MIN_VALUE, 36, "0." + "0".repeat(207) + "3");

check(-0.1, 3, "-0.0022002200220022002200220022002201");
check(-255.5, 16, "-ff.8");

check(-0, 2, "0");
check(NaN, 36, "NaN");
check(-Infinity, 2, "-Infinity");
check(255, 16, "ff");
