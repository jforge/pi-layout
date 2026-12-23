// Self-test of js/dropdown.js key moves: node js/dropdown.test.js
const assert = require("assert");
const { move } = require("./dropdown.js");

assert.strictEqual(move(0, "ArrowDown", 3), 1);
assert.strictEqual(move(2, "ArrowDown", 3), 2, "stops at the end (no wrap on a remote)");
assert.strictEqual(move(0, "ArrowUp", 3), 0, "stops at the top");
assert.strictEqual(move(1, "Home", 9), 0);
assert.strictEqual(move(1, "End", 9), 8);
assert.strictEqual(move(1, "PageDown", 9), 6);
assert.strictEqual(move(7, "PageDown", 9), 8);
assert.strictEqual(move(3, "PageUp", 9), 0);
assert.strictEqual(move(1, "Enter", 3), -1, "Enter is not a move");
assert.strictEqual(move(1, "ArrowLeft", 3), -1, "Left is not a move");
console.log("dropdown self-test OK");
