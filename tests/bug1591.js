import { assert, assertThrows } from "./assert.js";

function pat(plain) {
    return "(?<g>a)" + "|x".repeat(plain) + "|(?<g>c)";
}

// Duplicate names in different alternatives are allowed however many
// alternatives the pattern has.
for (const n of [254, 255, 1000]) {
    const re = new RegExp(pat(n));
    assert(re.exec("a").groups.g, "a");
    assert(re.exec("c").groups.g, "c");
}

// A named group does not limit the number of alternatives elsewhere.
const keywords = Array.from({ length: 1000 }, (_, i) => "k" + i).join("|");
assert(new RegExp("(?<w>\\w)|" + keywords).test("k999"), true);
assert(new RegExp("(?:" + keywords + ")(?<n>!)", "u").exec("k999!").groups.n, "!");

// Two groups may share a name only if they lie in different alternatives of
// a common disjunction.
const valid = [
    "(?<a>x)|(?<a>y)",
    "(?<a>x)|((?<a>y)|(?<a>z))",
    "(?:(?<a>x)|(?<a>y))\\k<a>",
    "(?<a>x)(?<b>y)|(?<b>z)(?<a>w)",
    "(?:a|b)(?<a>x)|(?<a>y)",
];
for (const src of valid)
    new RegExp(src);
const invalid = [
    "(?<g>a)(?<g>b)",
    "((?<a>x)|y)(?<a>z)",
    "(?<a>x)(?:y|(?<a>z))",
    "(?:(?<a>z)|y)(?<a>x)",
    "(?:(?<a>x)|y)(?:y|(?<a>z))",
    "(?<a>x)(?=y|(?<a>z))",
    "(?<a>x)|(?<a>y)(?<a>z)",
    "(?<a>(?<a>x)|y)",
];
for (const src of invalid)
    assertThrows(SyntaxError, () => new RegExp(src));
