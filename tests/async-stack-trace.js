import { assert } from "./assert.js";

/* Async stack traces: when an error is created while the deepest JS frame is
   the frame of a coroutine, the async functions awaiting it are recovered from
   the promise graph and reported as "async <name>" frames. */

function names(e) {
    /* "    at async foo (file.js:1:2)" -> "async foo" */
    return e.stack.trimEnd().split("\n").map(s =>
        s.trim().replace(/^at /, "").replace(/ \(.*:\d+:\d+\)$/, ""));
}

async function boom() { await 0; throw new Error("boom"); }

async function caught(f) {
    try {
        await f();
        throw new Error("did not throw");
    } catch (e) {
        return e;
    }
}

/* a chain of awaits, up to and including the module's top-level await */
{
    async function inner() { await boom(); }
    async function outer() { await inner(); }
    const e = await caught(outer);
    assert(names(e).join(),
           "boom,async inner,async outer,async caught,async <anonymous>");
}

/* the sync frames of the failing coroutine come first, unprefixed */
{
    function sync() { throw new Error("boom"); }
    async function withSync() { await 0; sync(); }
    async function outer() { await withSync(); }
    const e = await caught(outer);
    assert(names(e).join(),
           "sync,withSync,async outer,async caught,async <anonymous>");
}

/* an intermediate then() is skipped over: it is not an await site, but the
   promise it settles is awaited */
{
    async function outer() { await boom().then(x => x); }
    const e = await caught(outer);
    assert(names(e).join(), "boom,async outer,async caught,async <anonymous>");
}

/* Promise.all() and friends leave a breadcrumb: report which element failed */
{
    async function all() { await Promise.all([0, boom()]); }
    const e = await caught(all);
    assert(names(e).join(),
           "boom,async Promise.all (index 1),async all,async caught,async <anonymous>");

    async function settled() {
        const r = await Promise.allSettled([boom()]);
        throw r[0].reason;
    }
    const e2 = await caught(settled);
    assert(names(e2).join(),
           "boom,async Promise.allSettled (index 0),async settled,async caught,async <anonymous>");

    async function any() { await Promise.any([Promise.reject(0), boom()]); }
    const e3 = await caught(any);
    assert(e3 instanceof AggregateError);
    assert(names(e3.errors[1]).join(),
           "boom,async Promise.any (index 1),async any,async caught,async <anonymous>");
}

/* Promise.race() forwards the promise directly: no frame of its own, but the
   chain is not lost */
{
    async function race() { await Promise.race([boom()]); }
    const e = await caught(race);
    assert(names(e).join(), "boom,async race,async caught,async <anonymous>");
}

/* async generators, including the implicit awaits of for await */
{
    async function* gen() { await boom(); yield 1; }
    async function drive() { for await (const v of gen()) {} }
    const e = await caught(drive);
    assert(names(e).join(),
           "boom,async gen,async drive,async caught,async <anonymous>");
}

/* for await over a sync iterator goes through the async-from-sync iterator,
   whose then() is skipped over like any other */
{
    function* syncGen() { yield Promise.resolve(0); yield boom(); }
    async function drive() { for await (const v of syncGen()) {} }
    const e = await caught(drive);
    assert(names(e).join(), "boom,async drive,async caught,async <anonymous>");
}

/* a promise with several reactions has no single chain of events: give up
   rather than report an arbitrary branch */
{
    const p = boom();
    const first = p.then(() => {}, e => e);
    const second = p.then(() => {}, e => e);
    const e = await first;
    await second;
    assert(names(e).join(), "boom");
}

/* the frame of an ordinary then() handler is not a coroutine frame */
{
    const e = await Promise.resolve().then(() => {
        return new Error("here");
    });
    assert(names(e).join(), "<anonymous>");
}

/* async frames share the Error.stackTraceLimit budget */
{
    async function inner() { await boom(); }
    async function outer() { await inner(); }
    Error.stackTraceLimit = 2;
    const e = await caught(outer);
    Error.stackTraceLimit = 10;
    assert(names(e).join(), "boom,async inner");
}
