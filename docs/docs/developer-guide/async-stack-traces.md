# Async stack traces

An error thrown by a resumed async function used to get a stack trace that
stopped at the most recent `await`, because the async functions awaiting it are
no longer on the stack: they were suspended and the coroutine was resumed from
the job queue. QuickJS reconstructs those frames from the promise graph when the
stack trace is built, so nothing is recorded ahead of time and `await` itself
stays as cheap as before.

```js
async function bar() { await 0; throw new Error("boom"); }
async function foo() { await bar(); }
foo().catch(e => console.log(e.stack));
// at bar (example.js:1:39)
// at async foo (example.js:2:30)
```

Recovered frames are prefixed with `async ` in `Error.prototype.stack` and
report `true` from `CallSite.prototype.isAsync()` when `Error.prepareStackTrace`
is used. A `Promise.all()`, `Promise.allSettled()` or `Promise.any()` call that
the chain goes through is reported as a frame of its own, which also answers
`CallSite.prototype.isPromiseAll()` and `CallSite.prototype.getPromiseIndex()`
(the index of the element the chain came from). Async frames count towards
`Error.stackTraceLimit` like ordinary ones.

The chain is followed through awaits in async functions and async generators,
including top-level await, and through promises that are settled directly by
another one (`Promise.race()`, `then()` links). It stops wherever the promise
graph becomes ambiguous: a promise with no reaction or with several of them (the
same promise awaited twice, say) ends the trace, and a promise chain built with
handlers that are not `await` continuations is skipped over rather than
reported. Errors thrown from a `then()` handler therefore get no async frames.

`JS_SetAsyncStackTraces(rt, false)` disables the feature; it is enabled by
default. Disabling it only affects what stack traces contain, not the cost of
running async code.
