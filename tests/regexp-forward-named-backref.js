import { assert, assertThrows } from "./assert.js";

// A \k<name> that precedes its group is resolved by scanning the rest of the
// pattern. The character right after each group name must still be scanned.

// A group opening right after a name.
for (const flags of ["", "u"]) {
    const m = new RegExp("\\k<b>(?<a>(?<b>x))", flags).exec("x");
    assert(m.groups.b, "x");
}

// The back reference must resolve to the right capture index. In a
// lookbehind the reference is matched after the group it names.
let re = /(?<=\k<c>(?<a>(x))(?<c>y))$/;
assert(re.exec("yxy")?.groups.c, "y");
assert(re.exec("xxy"), null);

// An escaped '(' right after a name is not a group.
for (const flags of ["", "u"]) {
    re = new RegExp("(?<=\\k<c>(?<a>\\()(?<c>x))$", flags);
    assert(re.exec("x(x")?.groups.a, "(");
    assert(re.exec("((x"), null);
}

// A '(' inside a class right after a name is not a group.
assertThrows(SyntaxError, () => new RegExp("\\k<b>(?<a>[(?<b>x)])"));
