// Self-test of js/gone.js: node js/gone.test.js
const assert = require("assert");
const g = require("./gone.js");
const MIN = 60000;
const card = () => { const attrs = new Set(); return { dataset: {}, has: a => attrs.has(a),
  toggleAttribute(a, on) { on ? attrs.add(a) : attrs.delete(a); }, removeAttribute(a) { attrs.delete(a); } }; };

const c = card(); let t = 0;
assert.deepStrictEqual(g.result(c, true, t).event, null, "up, no event");
assert.strictEqual(c.dataset.state, "up");

t = 1 * MIN; let r = g.result(c, false, t);
assert.strictEqual(r.event, "lost", "first failure alarms");
t = 2 * MIN; r = g.result(c, false, t);
assert.strictEqual(r.event, null, "second failure does not alarm again");
assert.ok(g.due(c, 3 * MIN), "within 5 min lost: every sweep");

t = 7 * MIN; g.result(c, false, t);                  // lost 6 min
assert.ok(!g.due(c, 8 * MIN), "after 5 min lost: skip until 5 min since last try");
assert.ok(g.due(c, 12 * MIN), "slow retry is due again");

t = 31 * MIN; r = g.result(c, false, t);             // lost 30 min exactly: not yet gone
assert.ok(!r.gone && !c.has("data-gone"));
t = 32 * MIN; r = g.result(c, false, t);
assert.ok(r.gone && c.has("data-gone"), "gone after the limit");

t = 40 * MIN; r = g.result(c, true, t);
assert.strictEqual(r.event, "back"); assert.strictEqual(r.lostMs, 39 * MIN);
assert.ok(!c.has("data-gone") && c.dataset.state === "up" && !c.dataset.lostSince, "unfolded and clean");

const q = card();                                     // short limits for demos and ?gone=
g.result(q, false, 0, { goneMs: 2000 }); r = g.result(q, false, 2500, { goneMs: 2000 });
assert.ok(r.gone, "custom gone limit");
console.log("gone self-test OK");
