// Self-test of js/starmap.js (model and simulation, no DOM): node js/starmap.test.js
const assert = require("assert");
const S = require("./starmap.js");
const run = (id, scene, seed, n) => { const c = S.create(id, scene, seed); for (let i = 0; i < n; i++) S.step(c); return c; };
const strip = c => JSON.stringify({ nodes: c.nodes, links: c.links, clients: c.clients, events: c.events, retained: c.retained });

// 1. Same seed, same picture. Another seed, another picture.
assert.strictEqual(strip(run("c5", "churn", 7, 20)), strip(run("c5", "churn", 7, 20)), "deterministic");
assert.notStrictEqual(strip(run("c5", "churn", 7, 20)), strip(run("c5", "churn", 8, 20)), "seed matters");
assert.strictEqual(run("c5", "node-down", 1, 3).events.find(e => e.kind === "node-down").t, S.T0 + 3 * S.TICK_MS, "sample clock");

// 2. Steady clusters are READY. Unknown cluster ids fall back to the 5-node cluster.
["single", "c3", "c5"].forEach(id => assert.strictEqual(S.health(S.create(id, "steady", 1)), "READY", id));
assert.strictEqual(S.create("nope", "steady", 1).nodes.length, 5);
assert.strictEqual(S.create("single", "steady", 1).links.length, 0, "single node: no mesh");

// 3. Node down: links broken, its clients unknown, then they move; health DEGRADED (not SPLIT).
let c = run("c5", "node-down", 1, 3);
assert.strictEqual(c.nodes[4].state, "down");
assert.strictEqual(S.linkState(c, "n-0", "n-4"), "broken");
assert.ok(c.links.every(l => l.from !== "n-4"), "a down node gives no view");
assert.ok(c.clients.filter(x => x.node === "n-4").every(x => x.state === "unknown"), "clients of a missing node are unknown");
assert.strictEqual(S.health(c), "DEGRADED");
S.step(c); S.step(c); S.step(c);
assert.strictEqual(c.clients.filter(x => x.node === "n-4").length, 0, "all reconnected elsewhere");
assert.ok(c.events.some(e => e.kind === "move"));
assert.strictEqual(S.health(run("single", "node-down", 1, 4)), "DOWN", "single node down = DOWN");

// 4. Netsplit: one-sided first (DEGRADED), then SPLIT; both sides keep their clients online.
c = run("c5", "netsplit", 1, 2);
assert.strictEqual(S.linkState(c, "n-0", "n-3"), "one-sided");
assert.strictEqual(S.reaches(c, "n-3", "n-0"), true);
assert.strictEqual(S.health(c), "DEGRADED");
S.step(c);
assert.strictEqual(S.health(c), "SPLIT");
assert.strictEqual(S.linkState(c, "n-0", "n-1"), "both", "inside a side the mesh stays");
assert.ok(c.nodes.every(n => n.state === "not-ready"));
assert.ok(["n-0", "n-4"].every(n => c.clients.some(x => x.node === n && x.state === "online")), "both sides serve");
assert.strictEqual(S.health(run("single", "netsplit", 1, 5)), "READY", "no netsplit with one node");

// 5. Rejoin: SPLIT, one-sided, then READY.
c = S.create("c3", "rejoin", 1);
assert.strictEqual(S.health(c), "SPLIT");
S.step(c); S.step(c); S.step(c);
assert.strictEqual(S.linkState(c, "n-0", "n-2"), "one-sided");
S.step(c);
assert.strictEqual(S.health(c), "READY");

// 6. Leave: clients migrate, the node is "left" (not DEGRADED), then removed.
c = run("c3", "leave", 1, 5);
assert.strictEqual(c.nodes[2].state, "left");
assert.strictEqual(c.clients.filter(x => x.node === "n-2").length, 0);
assert.strictEqual(S.health(c), "READY", "a node that left on purpose is not a fault");
for (let i = 0; i < 10; i++) S.step(c);
assert.strictEqual(c.nodes.length, 2);

// 7. Churn: ghosts keep a queue and an offline time; publishers never become ghosts.
c = run("c5", "churn", 3, 30);
const kinds = new Set(c.events.map(e => e.kind));
["offline", "reconnect", "connect"].forEach(k => assert.ok(kinds.has(k) || kinds.has("move"), k));
c.clients.filter(x => x.state === "offline").forEach(x => { assert.ok(x.offlineSince > 0); assert.notStrictEqual(x.qos, null); });
const f = S.facts(c);
assert.strictEqual(f.online + f.offline + f.unknown, c.clients.length);

// 8. Live source: fallback rule. No source or no answer = the sample is shown, and the chip says why.
const G = require("./gone.js");
const fmt = t => "T" + t;
assert.deepStrictEqual(S.feed(false, null, null, fmt), { live: false, state: "up", word: "SAMPLE" }, "no source: sample");
assert.strictEqual(S.feed(true, null, null, fmt).live, false, "before the first answer: sample");
assert.strictEqual(S.feed(true, null, null, fmt).state, "wait");
const chip = (() => { const a = new Set(); return { dataset: {}, toggleAttribute(k, on) { on ? a.add(k) : a.delete(k); }, removeAttribute(k) { a.delete(k); } }; })();
assert.deepStrictEqual(S.feed(true, true, G.result(chip, true, 0), fmt), { live: true, state: "up", word: "LIVE" });
let lost = S.feed(true, false, G.result(chip, false, 1000), fmt);
assert.strictEqual(lost.live, false, "lost link: back to the sample");
assert.strictEqual(lost.word, "LIVE · LINK LOST since T1000 · SAMPLE");
assert.strictEqual(chip.dataset.state, lost.state, "gone.js and the chip agree");
lost = S.feed(true, false, G.result(chip, false, 1000 + 31 * 60000), fmt);
assert.ok(/LINK GONE since T1000/.test(lost.word), "after 30 min the link is gone, the first loss time stays");
assert.strictEqual(S.feed(true, true, G.result(chip, true, 2e6), fmt).live, true, "answers again: live again");

// 9. Live merge: defaults, light polls, client and node diffs, offlineSince kept.
const def = { id: "a", name: "A", env: "LAB" };
const nodes = s => [{ name: "x", state: "ready" }, { name: "y", state: s }];
let m = S.merge(null, { nodes: nodes("ready"), links: [{ from: "x", to: "y", reaches: true }, { from: "y", to: "x", reaches: true }],
  clients: [{ id: "c1", node: "x", qos: 1 }, { id: "c2", node: "y", state: "offline" }], groups: [{ name: "g", filter: "f/#", members: ["c1"] }], retained: 4 }, def, 100);
assert.strictEqual(m.events.length, 0, "first poll: no events");
assert.strictEqual(S.health(m), "READY");
assert.strictEqual(m.clients[1].offlineSince, 100, "offline since the first poll that saw it");
assert.strictEqual(m.clients[0].flash, null, "no flash on the first poll");
m = S.merge(m, { nodes: nodes("down"), links: [{ from: "x", to: "y", reaches: false }] }, def, 200);
assert.strictEqual(m.clients.length, 2, "light poll keeps the clients");
assert.strictEqual(m.retained, 4);
assert.ok(m.events.some(e => e.kind === "node-down") && m.events.some(e => e.kind === "link"));
assert.strictEqual(S.health(m), "DEGRADED");
m = S.merge(m, { nodes: nodes("ready"), links: [], clients: [{ id: "c1", node: "x", qos: 1 }, { id: "c2", node: "y", state: "offline" }, { id: "c3", node: "x" }] }, def, 300);
assert.ok(!m.events.some(e => e.kind === "connect"), "the poll after a light poll is a new base");
m = S.merge(m, { nodes: nodes("ready"), links: [], clients: [{ id: "c1", node: "y", qos: 1 }, { id: "c2", node: "y", state: "offline" }, { id: "c4", node: "x" }] }, def, 400);
const k = m.events.map(e => e.kind);
["move", "connect", "gone"].forEach(x => assert.ok(k.includes(x), x));
assert.strictEqual(m.clients[1].offlineSince, 100, "offlineSince kept across polls, light polls too");
assert.strictEqual(m.clients.find(x => x.id === "c4").flash, "connect");
console.log("starmap self-test OK");
