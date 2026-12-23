// Self-test of js/pipelines.js (model, sample, fallback rule, frame merge; no DOM): node js/pipelines.test.js
const assert = require("assert");
const P = require("./pipelines.js");
const G = require("./gone.js");

// 1. The sample is valid, neutral, and the same on every load.
const s = P.sample();
assert.ok(s.specs.length >= 60, "the deck sample has many pipelines");
s.specs.forEach(x => assert.deepStrictEqual(P.validate(x), [], x.id));
s.specs.forEach(x => x.nodes.forEach(n => assert.ok(P.KINDS.includes(n.kind), x.id + " " + n.kind)));
assert.strictEqual(JSON.stringify(P.sample().specs), JSON.stringify(s.specs), "deterministic");
["orders", "burst", "climate", "valves", "results", "samples"].forEach(id => assert.ok(s.specs.some(x => x.id === id), "old ?flow= id " + id));

// 2. Validation finds the usual mistakes.
const bad = { id: "x", title: "X", group: "g", lanes: { top: "a" }, nodes: [{ id: "a", kind: "pump", col: 0 }, { id: "a", kind: "sink", col: 1.5, lane: "side" }],
  edges: [{ id: "e", lane: "middle", path: ["a", "zz"] }] };
const err = P.validate(bad).join(" | ");
["kind pump", "id twice", "col", "lane side", "lane middle", "unknown node zz"].forEach(w => assert.ok(err.includes(w), w));
assert.deepStrictEqual(P.validate(null), ["not an object"]);

// 3. Word mapping: old kinds and keys become the neutral ones; product-only keys are dropped.
assert.strictEqual(P.kind("producer"), "source");
assert.strictEqual(P.kind("receiver"), "sink");
assert.strictEqual(P.kind("broker"), "hub");
assert.strictEqual(P.kind("queue"), "queue");
const old = P.neutral({ service: "s1", cluster: "edge", proto: "TCP", scheme: "x", image: "y", title: "S1 · Line", lanes: { top: "a" },
  nodes: [{ id: "d", kind: "producer", col: 0 }, { id: "h", kind: "broker", col: 1 }], edges: [{ id: "e", lane: "top", path: ["d", "h"] }] });
assert.strictEqual(old.id, "s1"); assert.strictEqual(old.group, "edge"); assert.strictEqual(old.tag, "TCP");
assert.ok(!("scheme" in old) && !("image" in old) && !("cluster" in old));
assert.deepStrictEqual(old.nodes.map(n => n.kind), ["source", "hub"]);
assert.deepStrictEqual(P.validate(old), [], "an old spec is valid after the mapping");
assert.strictEqual(P.neutral({ id: "keep", service: "other" }).id, "keep", "a neutral key wins over an old one");

// 4. Views from one spec: tile, stage, deck groups, catalog in use.
const t = P.tileOf(s.specs.find(x => x.id === "orders"));
assert.strictEqual(t.title, "P1"); assert.strictEqual(t.sub, "Line orders");
assert.strictEqual(t.href, "flow.html?pipeline=orders", "a tile opens the flow of its pipeline");
assert.deepStrictEqual(t.chain.map(c => c.kind), ["source", "connector", "hub", "sink"]);
assert.deepStrictEqual(t.edges.map(e => e.back), [false, true]);
assert.strictEqual(P.topoOf(old).nodes[0].lane, "top", "lane default");
const model = { groups: [{ id: "plant", label: "Plant" }, { id: "empty" }], pipelines: s.specs.filter(x => x.group === "plant"),
  catalog: [{ code: "mes-100" }, { code: "mes-101" }, { code: "zzz" }] };
assert.deepStrictEqual(P.deckGroups(model).map(g => g.id), ["plant"], "an empty group is left out");
const use = P.inUse(model);
assert.deepStrictEqual(use.used.map(c => c.code + ":" + c.by), ["mes-100:P1", "mes-101:P2"]);
assert.deepStrictEqual(use.rest.map(c => c.code), ["zzz"]);

// 5. Frame merge: every pipeline gets an entry; missing = idle; bad values are cleaned; unknown ids are dropped.
const m = P.merge(model.pipelines, { orders: { r: 2.5, e: { et0: 2 } }, burst: { st: "down", r: -1 }, ghost: { r: 9 } });
assert.deepStrictEqual(m.orders, { st: "live", r: 2.5, e: { et0: 2 }, last: "" }, "a rate without a state is live");
assert.deepStrictEqual(m.burst, { st: "down", r: 0, e: {}, last: "" });
assert.ok(!("ghost" in m));
assert.deepStrictEqual(P.merge(model.pipelines, null).orders.st, "idle");

// 6. Sample frames: events only for the focus; the burst pipeline goes over the 30 particle limit.
const f = s.tick("burst", 1000);
assert.ok(f.burst.events.length > 30, "burst sends more than 30 ev/s");
assert.ok(f.burst.events.every(e => ["et0", "eb0"].includes(e.edge)));
assert.ok(!f.orders.events, "no events for other pipelines");
assert.strictEqual(f.g8i0.st, "idle"); assert.strictEqual(f.g8i0.r, 0);

// 7. Fallback rule and chip (shared with the star map through gone.js).
const fmt = x => "T" + x;
const chip = (() => { const a = new Set(); return { dataset: {}, toggleAttribute(k, on) { on ? a.add(k) : a.delete(k); }, removeAttribute(k) { a.delete(k); } }; })();
assert.strictEqual(G.feed(false, null, null, fmt).word, "SAMPLE");
assert.strictEqual(G.feed(true, null, null, fmt).word, "CONNECTING · SAMPLE");
assert.deepStrictEqual(G.feed(true, true, G.result(chip, true, 0), fmt), { live: true, state: "up", word: "LIVE" });
assert.strictEqual(G.feed(true, false, G.result(chip, false, 5), fmt).word, "LIVE · LINK LOST since T5 · SAMPLE");
assert.ok(/LINK GONE since T5/.test(G.feed(true, false, G.result(chip, false, 5 + 31 * 60000), fmt).word));
assert.strictEqual(G.feed(true, true, G.result(chip, true, 4e6), fmt).live, true, "answers again: live again");

// 8. The sample source keeps the hook contract.
Promise.all([s.groups(), s.pipelines("lab"), s.frame(null), s.catalog()]).then(([g, l, fr, c]) => {
  assert.strictEqual(g.length, 15); assert.strictEqual(l.length, 2);
  assert.ok(fr.orders && typeof fr.orders.r === "number");
  assert.ok(c.length > 150 && c.every(x => x.code && x.name && x.family && x.level));
  console.log("pipelines self-test OK");
});
