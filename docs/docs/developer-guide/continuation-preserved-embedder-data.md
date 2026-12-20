# Continuation-preserved embedder data

`JS_SetContinuationPreservedEmbedderData(rt, value)` sets a runtime-wide
`JSValue` slot. `JS_GetContinuationPreservedEmbedderData(rt)` returns an owned
reference to its current value. The slot starts as `JS_UNDEFINED`; set it to
`JS_UNDEFINED` to clear it. The setter borrows its argument and retains a
reference. Values must belong to the same runtime.

Promise reactions capture the slot when registered, including continuations
created by `await`. Other jobs, including `queueMicrotask`, thenable assimilation,
and `JS_EnqueueJob`, capture it when enqueued. Each job executes with its captured
value and restores the caller's value afterward, even if it throws or executes
nested jobs. Resolving a promise under different data does not change the data
captured by its registered reactions. Objects retain identity, so subsequent
mutations to a captured object remain visible.

Ordinary synchronous calls do not restore the slot automatically. Embedders can
establish a scope explicitly:

```c
JSValue saved = JS_GetContinuationPreservedEmbedderData(rt);
JS_SetContinuationPreservedEmbedderData(rt, request_data);
JSValue result = JS_Call(ctx, callback, JS_UNDEFINED, 0, NULL);
JS_SetContinuationPreservedEmbedderData(rt, saved);
JS_FreeValueRT(rt, saved);
/* Handle result, including JS_EXCEPTION, and release it as usual. */
```

The slot is shared by all contexts in a runtime. Host timers and other work
scheduled outside the QuickJS job queue require explicit embedder propagation.
This API does not add any JavaScript globals.
