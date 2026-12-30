import { assert } from "./assert.js";
import * as std from "qjs:std";

globalThis.barrierBoom = async function boom() {
    await 0;
    throw new Error("boom");
};

async function outer(barrier) {
    await std.evalScript("await barrierBoom()", {
        async: true,
        backtrace_barrier: barrier,
    });
}

// A recovered eval frame must stop the trace just like a synchronous barrier.
// Check both stack representations, with a control that permits outer frames.
for (const structured of [false, true]) {
    Error.prepareStackTrace = structured ? (_, frames) => frames : undefined;
    for (const barrier of [false, true]) {
        let error;
        try {
            await outer(barrier);
        } catch (e) {
            error = e;
        }
        assert(error instanceof Error);
        const names = structured
            ? error.stack.map(frame => frame.getFunctionName() || "<anonymous>")
            : error.stack.trimEnd().split("\n").map(line =>
                line.trim().replace(/^at (async )?/, "").replace(/ \(.*\)$/, ""));
        assert(names.join(), barrier ? "boom,<eval>" : "boom,<eval>,outer,<anonymous>");
        if (structured) {
            assert(!error.stack[0].isAsync());
            assert(error.stack[1].isAsync());
        }
    }
}
Error.prepareStackTrace = undefined;
delete globalThis.barrierBoom;
