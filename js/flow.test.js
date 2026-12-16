// Self-test of js/flow.js pure parts: node js/flow.test.js
const assert = require("assert");
const f = require("./flow.js");

const t = [0, 1000, 9000, 12000];
assert.strictEqual(f.rate(t, 12000, 10000), 0.2, "2 events in the last 10 s");
assert.ok(!t.includes(0) && !t.includes(1000), "old entries are dropped");
assert.strictEqual(f.rate([], 0, 10000), 0);

assert.strictEqual(f.p50([]), null);
assert.strictEqual(f.p50([30, 10, 20]), 20);
assert.strictEqual(f.p50([4, 1, 3, 2]), 3, "upper middle for an even count");

const b = f.bucket(30); let shown = 0;
for (let i = 0; i < 80; i++) if (b.take()) shown++;
assert.strictEqual(shown, 30, "at most 30 particles per second");
assert.deepStrictEqual(b.tick(), { seen: 80, shown: 30 }, "tick reports seen and shown");
assert.ok(b.take(), "a new second has new tokens");
console.log("flow self-test OK");
