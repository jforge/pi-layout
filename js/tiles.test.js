// Self-test of js/tiles.js helpers: node js/tiles.test.js
const assert = require("assert");
const { sizeOf, groupState, spark } = require("./tiles.js");

assert.strictEqual(sizeOf("", "mini"), "mini", "Auto follows the size for all groups");
assert.strictEqual(sizeOf("minimal", "normal"), "minimal", "a group size wins over the size for all groups");
assert.strictEqual(sizeOf("bogus", "normal"), "normal", "an unknown saved size falls back");
assert.strictEqual(groupState(["live", "down", "idle"]), "down", "one down tile makes the group down");
assert.strictEqual(groupState(["idle", "live", "wait"]), "live", "one live tile makes the group live");
assert.strictEqual(groupState(["idle", "wait"]), "wait");
assert.strictEqual(groupState([]), "idle", "an empty group is idle");
assert.strictEqual(spark([0, 2]), "58,20.0 59,1.0", "newest value on the right, max at the top");
assert.strictEqual(spark([0.5]), "59,10.5", "rates under 1 scale against 1, so noise stays low");
console.log("tiles self-test OK");
