import { assert } from "./assert.js";

async function failedNext(next) {
    let closed = false;
    let threw = false;
    const iterator = {
        [Symbol.asyncIterator]() { return this; },
        next,
        return() { closed = true; return {}; },
    };
    try {
        for await (const value of iterator) break;
    } catch (_) {
        threw = true;
    }
    return { closed, threw };
}

for (const next of [
    () => { throw 1; },
    () => Promise.reject(1),
    () => 1,
    () => ({ get done() { throw 1; } }),
    () => ({ done: false, get value() { throw 1; } }),
]) {
    const { closed, threw } = await failedNext(next);
    assert(closed, false);
    assert(threw, true);
}

{
    let valueRead = false;
    const { closed, threw } = await failedNext(() => ({
        done: true,
        get value() { valueRead = true; throw 1; },
    }));
    assert(valueRead, false);
    assert(closed, false);
    assert(threw, false);
}

{
    const order = [];
    const iterator = {
        [Symbol.asyncIterator]() { return this; },
        next() { return { value: 1, done: false }; },
        async return() {
            await null;
            order.push("return settled");
            return {};
        },
    };
    try {
        for await (const value of iterator) throw 1;
    } catch (error) {
        assert(error, 1);
        order.push("caught");
    }
    assert(order.join(","), "return settled,caught");
}

/* The body error wins even when closing fails, after awaiting return(). */
for (const close of [
    () => { throw 2; },
    () => Promise.reject(2),
    () => 1,
]) {
    const iterator = {
        [Symbol.asyncIterator]() { return this; },
        next() { return { value: 1, done: false }; },
        return: close,
    };
    try {
        for await (const value of iterator) throw 1;
        assert(false);
    } catch (error) {
        assert(error, 1);
    }
}

{
    let closed = false;
    const iterator = {
        [Symbol.asyncIterator]() { return this; },
        next() { return { value: 1, done: false }; },
        get return() { closed = true; throw 2; },
    };
    try {
        for await (const value of iterator) throw 1;
        assert(false);
    } catch (error) {
        assert(error, 1);
    }
    assert(closed, true);
}

{
    const order = [];
    const iterator = {
        [Symbol.asyncIterator]() { return this; },
        next() { return { value: [], done: false }; },
        async return() { await null; order.push("closed"); return {}; },
    };
    try {
        for await (const [value = (() => { throw 1; })()] of iterator);
        assert(false);
    } catch (error) {
        assert(error, 1);
        order.push("caught");
    }
    assert(order.join(","), "closed,caught");
}

{
    let closed = false;
    const iterator = {
        [Symbol.asyncIterator]() { return this; },
        next() { return { value: [], done: false }; },
        return() { closed = true; return {}; },
    };
    async function* gen() {
        for await (const [value = yield] of iterator);
    }
    const it = gen();
    await it.next();
    await it.return();
    assert(closed, true);
}

{
    let created = false;
    async function* gen() {
        for await (const value of (yield, {
            [Symbol.asyncIterator]() { created = true; return this; },
            next() { return { done: true }; },
        }));
    }
    const it = gen();
    await it.next();
    await it.return();
    assert(created, false);
}
