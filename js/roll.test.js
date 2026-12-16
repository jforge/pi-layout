// Self-test of js/roll.js step: node js/roll.test.js
const assert = require("assert");
const { step } = require("./roll.js");
const cfg = { speed: 40, hold: 6000, endHold: 3000 };

const s = { y: 0, holdUntil: 6000 };
step(s, 1000, 1, 100, cfg);
assert.strictEqual(s.y, 0, "holds on the featured items at the top");
step(s, 6000, 1, 100, cfg);
assert.strictEqual(s.y, 40, "40 px per second");
step(s, 7000, 2, 100, cfg);
assert.strictEqual(s.y, 100, "clamped at the end");
assert.strictEqual(s.holdUntil, 10000, "end hold starts");
step(s, 9000, 1, 100, cfg);
assert.strictEqual(s.y, 100, "still holding at the end");
step(s, 10000, 1, 100, cfg);
assert.strictEqual(s.y, 0, "back to the top");
assert.strictEqual(s.holdUntil, 16000, "top hold again");
console.log("roll self-test OK");
