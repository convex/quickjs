import { assert } from "./assert.js";

/* CallSite.prototype.isAsync() reports whether the frame was recovered from
   the promise graph rather than walked off the stack; the frames of the
   Promise combinators also report isPromiseAll() and getPromiseIndex(). */

let frames;
Error.prepareStackTrace = (_, f) => { frames = f; return f; };

async function boom() { await 0; throw new Error("boom"); }

async function outer() { await Promise.all([boom()]); }

try {
    await outer();
} catch (e) {
    /* e.stack is the array returned by prepareStackTrace */
    assert(e.stack, frames);
}
Error.prepareStackTrace = undefined;

// the throwing frame is an ordinary one
assert(frames[0].getFunctionName(), "boom");
assert(!frames[0].isAsync());
assert(!frames[0].isPromiseAll());
assert(frames[0].getPromiseIndex(), null);
assert(frames[0].getFileName().endsWith("async-stack-trace-callsite.js"));
assert(frames[0].getLineNumber(), 10);

// the Promise.all() the chain goes through has no source position
assert(frames[1].getFunctionName(), "Promise.all");
assert(frames[1].isAsync());
assert(frames[1].isPromiseAll());
assert(frames[1].getPromiseIndex(), 0);
assert(frames[1].isNative());
assert(frames[1].getLineNumber(), null);
assert(frames[1].getFileName(), null);

// the awaiting async function is reported at its await
assert(frames[2].getFunctionName(), "outer");
assert(frames[2].isAsync());
assert(!frames[2].isPromiseAll());
assert(frames[2].getPromiseIndex(), null);
assert(!frames[2].isNative());
assert(frames[2].getLineNumber(), 12);
assert(typeof frames[2].getFunction(), "function");

// the module's top-level await
assert(frames[3].isAsync());
assert(frames[3].getLineNumber(), 15);

// Promise.any() keeps the element index on its rejection handler.
Error.prepareStackTrace = (_, f) => f;
async function anyOuter() { await Promise.any([Promise.reject(0), boom()]); }
let anyError;
try {
    await anyOuter();
} catch (e) {
    anyError = e;
}
Error.prepareStackTrace = undefined;
assert(anyError instanceof AggregateError);
const anyFrames = anyError.errors[1].stack;
assert(anyFrames[1].getFunctionName(), "Promise.any");
assert(anyFrames[1].isAsync());
assert(!anyFrames[1].isPromiseAll());
assert(anyFrames[1].getPromiseIndex(), 1);
assert(anyFrames[1].getFileName(), null);
assert(anyFrames[1].getLineNumber(), null);
assert(anyFrames[2].getFunctionName(), "anyOuter");

// Filtering the resumed frame must still leave its async callers visible.
async function capture() {
    await 0;
    const o = {};
    Error.captureStackTrace(o, capture);
    return o.stack;
}
async function wrapper() { return await capture(); }

const stack = await wrapper();
assert(stack.trimStart().startsWith("at async wrapper ("));
Error.prepareStackTrace = (_, sites) => sites;
const sites = await wrapper();
Error.prepareStackTrace = undefined;
assert(sites[0].getFunctionName(), "wrapper");
assert(sites[0].isAsync());
