import { assert } from "./assert.js";

/* The parser's lookahead (js_parse_skip_parens_token) guesses whether a '/'
   starts a regexp from the previous token. A '/' after a reserved word used
   as a property name, after a template literal or after 'of' used as an
   identifier is a division. A wrong guess used to leave a pending
   "unexpected line terminator in regexp" exception behind, and to break
   arrow function and destructuring detection. */

const o = { default: 8, typeof: 8 };
let of = 8;

/* top level of a module: the stale exception made the module fail */
const property = (o.default / 2,
    3);
assert(property, 3);
const template = (`8` / 2,
    3);
assert(template, 3);
const identifier = (of / 2,
    3);
assert(identifier, 3);
const optional = (o?.typeof / 2,
    3);
assert(optional, 3);

function check(src, expected) {
    let v;
    try {
        v = (0, eval)(src);
    } catch (err) {
        throw new Error(`${JSON.stringify(src)}: ${err}`);
    }
    assert(v, expected, src);
}

check("var o = { default: 8 }; ((a = o.default / 2,\n b = 1) => a)()", 4);
check("var o = { new: 8 }, x; [x = o.new / 2,\n ] = []; x", 4);
check("var o = { class: 8 }, x; ({ x = o.class / 2,\n } = {}); x", 4);
check("var o = { default: 8 }, n = 0; for (var i = o.default / 2;\n i < 6; i++) n++; n", 2);
check("var o = { in: 8 }, n = 0; for (var x of [o.in / 2,\n 3]) n += x; n", 7);

/* regexps are still recognized in the lookahead */
check("var n = 0; for (var m of /;/g[Symbol.matchAll](';')) n++; n", 1);
check("var n = 0; for (var [m] of 'a)b'.matchAll(/\\)/g)) n++; n", 1);
check("((a = /[)]/.source, b = `${/}/.source}`) => a + b)()", "[)]}");
check("((a = x => /\\)/.source) => a())()", "\\)");
check("var f = x => x; ((a = f?.(/'/).source) => a)()", "'");
check("var o = { \"/'/\": 1 }; ((a = o?.[/'/]) => a)()", 1);
/* in sloppy mode, 'yield' in a nested generator is lexed as an identifier */
check("((a = function* () { yield /'/; }) => a().next().value.source)()", "'");
check("var x; [x = function* () { yield /'/; }] = []; x().next().value.source", "'");
