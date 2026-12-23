# Star map

A star map shows one MQTT broker cluster on one canvas. Nodes are stations. The cluster mesh joins them. Clients circle their node. Shared subscription groups are small stars with lines to their members.

The same model shows a single node. One node means one station and no mesh. It is not a separate design.

The sample is `pages/starmap.html` with `js/starmap.js` and `css/starmap.css`. It is a static demo. It runs a seeded simulation. It does not talk to a broker.

A page can register a live source (section 9). Then the page shows live data, and falls back to the simulation when the source does not answer.

The model does not name a broker product. Section 6 lists what a live source must provide.

Colors, type and the short rule table are in `DESIGN.md` (section "Star map").

## 1. Purpose

- See at a glance whether a cluster is whole.
- See which node misses which peer, from that node's own point of view.
- See where the clients are, and which ones are offline or unknown.
- See shared subscription groups that span several nodes.
- See message flow and queues without reading numbers first.
- Switch between several clusters without reading raw addresses.

## 2. Layout

```
┌ STAR MAP ● SAMPLE  BROKER …  CLUSTERS 3  REFRESH 0.5 Hz      [System][Night][Day] ┐  header
│ LOCAL [Bench 1 node READY docker·127.0.0.1]  LAB [Lab 3 nodes READY]  STAGING [Plant 5 nodes DEGRADED] │  switcher
│ SCENE [steady][node down][netsplit][rejoin][churn][leave]                         │  sample only
│ NODE DOWN n-4 · no answer · its clients are unknown until they reconnect        │  alerts
│ ┌────────────────────── canvas ───────────────────────┐ ┌ PLANT      DEGRADED ┐  │
│ │        stations, mesh, orbits, groups, particles    │ │ ENDPOINT https://…  │  │  facts of the selected cluster
│ │                                                     │ └─────────────────────┘  │
│ └─────────────────────────────────────────────────────┘ ┌ DETAIL ─────────────┐  │  node, group or client
│ ┌ EVENTS ─────────────────────────────────────────────┐ └─────────────────────┘  │
│ │ 12:00:06 NODE-DOWN n-4 stops answering …          │ ┌ LEGEND ─────────────┐  │
│ └─────────────────────────────────────────────────────┘ └─────────────────────┘  │
└────────────────────────────────────────────────────────────────────────────────────┘
```

### The cluster switcher

The older prototype used the raw address as the tab label. Several addresses looked alike, so the tabs were hard to tell apart. The switcher now follows these rules:

1. Each cluster is one button with four parts:
   - a human name (`Plant`),
   - a node count chip (`1 node`, `5 nodes`),
   - a health word (`READY`, `DEGRADED`, `SPLIT`, `DOWN`),
   - a short host hint, at most a few words (`EKS · staging`).
2. The health word is always printed. Color only repeats it.
3. Buttons are grouped by environment (`LOCAL`, `LAB`, `STAGING`). The group name is a small label in front.
4. The full endpoint appears only in the facts card of the selected cluster, in the sidebar.
5. A raw URL is never a button label.

### Health word

The page derives it from the model. `js/starmap.js` owns the rule (`piStarmap.health`).

| Word | Rule |
|---|---|
| DOWN | No node is ready or not-ready. Nothing answers. |
| SPLIT | The live nodes form more than one group. Two nodes are in one group when at least one of them reaches the other. |
| DEGRADED | Not split, but a node is down or not ready, or a link between live nodes is one-sided or broken. |
| READY | Every node is ready and every pair reaches each other. |

A node that left on purpose does not count as a fault.

## 3. Data model

The model is a set of plain objects. A real adapter fills the same objects. The demo fills them from the simulation.

```js
cluster = {
  id, name, env,          // "c5", "Plant", "STAGING"
  endpoint,               // full address: only in the sidebar facts
  hint,                   // short host hint for the switcher
  tick,                   // poll number
  nodes:   [{ name, state, msgIn, msgOut }],      // state: ready | not-ready | down | left
  links:   [{ from, to, reaches }],               // one row per node view
  clients: [{ id, node, state, qos, queue, offlineSince, flash, flashTick }],
  groups:  [{ name, filter, members: [clientId] }],  // $share/<name>/<filter>
  retained,               // number of retained messages
  events:  [{ t, kind, text }]                    // the diff between two polls
}
```

Rules for the fields:

- `links` is a **per-node view**. Node A says whether it reaches B. Node B says whether it reaches A. The two answers can differ.
- A down node gives no `links` rows. Nobody can ask it. A missing row counts as "does not reach".
- `client.state` is `online`, `offline` or `unknown`.
  - `offline` means the broker keeps the session and its queue. The client is a ghost.
  - `unknown` means the client's node does not answer. Its last known place is kept. The page does not guess.
- `client.qos` is the highest QoS of its subscriptions. `null` means no subscription, usually a publisher.
- `client.offlineSince` is set by the adapter. It is the time of the first poll that saw the client offline, unless the source knows it.
- `msgIn` and `msgOut` are rates per second. Brokers usually give counters. The source divides the change by the poll time.
- `flash` is `connect` or `reconnect`. It lasts one poll.
- `events` are diffs between two polls. The page does not keep a history beyond the last 60.

## 4. Single node and cluster are the same model

- The node count decides the layout.
  - One node: the station sits in the centre. Clients circle it. Shared groups sit on an outer ring. There is no mesh.
  - Two or more nodes: stations sit on a ring. The mesh joins them. Each node has its own client orbit. Shared groups sit in the centre, with lines to members on several nodes.
- Docker, Kubernetes on kind, EKS or OpenShift are only different endpoints. The model does not change. The host hint and the environment group say where the cluster runs.
- A cluster that shrinks to one node keeps its name and its switcher button. Only the layout changes.

## 5. Structures and states

### Canvas parts

| Part | Drawing | Why |
|---|---|---|
| Station (node) | Hexagon. Size grows with the message rate. | One shape for one broker process. |
| Mesh link | Line between two stations. | Shows which nodes see each other. |
| Client | Small mark on its node's orbit. Shape is the QoS. | Clients belong to one node. |
| Shared group | Eight-point star. Lines to each member. | A group spans nodes; the lines show where its members are. |
| Particles | Dots from publishers to the node, from the node to subscribers, and along links. | Rate at a glance. Off with reduced motion. |
| Halo | Glow behind a node or a client. Grows with the queue. | Queued messages are a warning before they are a fault. |
| Retained | A fact on the node label (single) and in the facts card. | Retained messages are shared by the whole cluster. |

### QoS

| QoS | Shape | Color (night) | Meaning |
|---|---|---|---|
| 0 | circle | light blue | at most once |
| 1 | diamond | green | at least once |
| 2 | triangle | orange | exactly once |
| none | square | dim | no subscription, usually a publisher |

The shape is always there. Color is never the only signal. Day uses darker inks of the same hues.

### Node states

| State | Drawing | Word | When |
|---|---|---|---|
| ready | solid green hexagon | READY | It answers and reaches all members. |
| not-ready | yellow hexagon | NOT READY | It answers, but a member is not reachable from it. The broker then reports the cluster as not ready. |
| down | red dashed hexagon with a cross | DOWN | It does not answer. Its clients become unknown. |
| left | dim dotted hexagon, no links | LEFT | It was removed from the cluster on purpose. It is no longer a member. The map keeps it for a short time, then drops it. |

### Link states

| State | Drawing | Meaning |
|---|---|---|
| both | solid cyan | A reaches B and B reaches A. |
| one-sided | dashed yellow, arrow at the middle | Only one side reaches the other. The arrow points from the side that still reaches. |
| broken | dotted red, cross at the middle | Neither side reaches the other, or one side gave no view. |

### Client states

| State | Drawing | Meaning |
|---|---|---|
| online | solid mark | Connected now. |
| offline | dashed ghost | Disconnected. The session and its queue are kept. The detail shows "offline since". |
| unknown | yellow ring with "?" | Its node does not answer. |
| connect | green ring, once | First seen in this poll. |
| reconnect | dashed cyan ring, once | Was offline or unknown, is online again. Maybe on another node (a move). |

### Transitions

**Node down** (`?scene=node-down`)

1. The node stops answering. It becomes DOWN.
2. The other nodes stop reaching it. Their links to it break.
3. Its clients become unknown. The page does not mark them offline, because it cannot ask.
4. Clients reconnect to other nodes. Each one is a move with a reconnect flash.
5. The cluster is DEGRADED, not SPLIT: the live nodes still reach each other.
6. A single node that goes down makes the cluster DOWN.

**Left** (`?scene=leave`)

1. An operator removes the node from the cluster. Its listeners stop. Its clients reconnect elsewhere.
2. The node becomes LEFT. It has no links. It is not a fault.
3. After a while the map drops it.

**Netsplit** (`?scene=netsplit`)

1. One node notices first. Its view of the other side is gone. The other side still reaches it. The link is one-sided. The cluster is DEGRADED.
2. Then no view crosses the two sides. Links across are broken. Links inside each side stay solid. The cluster is SPLIT.
3. All nodes are NOT READY.
4. Both sides keep their connected clients. Whether new connects, publishes and subscribes are accepted during a netsplit depends on the broker settings.

**Rejoin** (`?scene=rejoin`)

1. The map starts split.
2. One side reaches the other again. The links are one-sided. The cluster is DEGRADED.
3. Both sides reach each other. All nodes are ready. The cluster is READY.

**Churn** (`?scene=churn`)

1. Publishers with a clean session disconnect and are gone.
2. Subscribers with a kept session go offline. They become ghosts. QoS 1 and 2 ghosts collect a queue.
3. Ghosts reconnect, sometimes on another node. The queue drops to zero.
4. Ghosts that stay offline too long expire. The broker sets the time limit.

## 6. What a live source must provide

The page does not know the broker product. A live source reads the broker and returns the model of section 3. This list says what the broker, or the code in front of it, must give.

Per node:

1. Its name.
2. Whether it runs and whether it is ready.
3. The peers it reaches, from its own view. One answer per node and peer.
4. Counts: clients online and offline, subscriptions.
5. Message counters or rates, in and out. Counters need two polls for a rate.

Per client:

1. Its id.
2. The node it is on.
3. Online or offline.
4. Its queue size (messages kept for it).
5. "Offline since", if the broker knows it. If not, the source or the page sets the time of the first poll that saw it offline.

Per subscription:

1. The client and the topic filter.
2. The QoS. The model keeps the highest QoS per client.

Per shared group:

1. The group name and the topic filter.
2. Its members (client ids).

Per cluster:

1. The number of retained messages.
2. A way to tell a missing node. A node that is a member but does not answer is `down`. Its clients are `unknown`. A node that is no longer a member is `left`.

Not needed:

- Message payloads. Never ask for them.
- Credentials of clients.

## 7. Polling and rates

- Poll gently. The demo polls every 2 s (`?refreshRate=0.5`). A live source should start at 5 s or more.
- Never point a live star map at a production broker without the owner's consent. Listing every session is real work on a large broker.
- Limit client lists. Walk them in pages with a cap. Raise the cap on purpose, not by accident.
- Poll the selected cluster in detail. Poll the other clusters only for nodes and links, so the switcher can show the health word.
- Ask every node for its own view, or use an answer that holds each node's view. One node's view is not the cluster's truth. During a netsplit the two sides give different answers.
- A node that does not answer is not "down" after one miss. Use a short grace (for example two polls). The page link rules in `MATRIX.md` (gone logic) apply to the whole source.
- Rates need two polls. The first poll shows no rate.
- Keep keys and tokens out of the page when you can. A page that needs one keeps it in a local config file that is not committed.

## 8. Accessibility and TV

The page works with a TV remote (D-pad: arrows and Enter).

- Every control is a button or a link with a visible 2px cyan focus ring.
- Arrow keys move focus to the nearest control in that direction. A narrow cone comes first, like a TV remote.
- Enter is the normal button press.
- The canvas has focusable hotspots over each node and each shared group. Clients are reached from the detail panel, so there are not 50 stops on the map.
- Enter on a hotspot opens the detail and moves focus to its first client button. Enter on a client opens the client. "BACK TO <node>" returns.
- A poll re-renders the switcher and the detail. Focus stays on the same item.
- Nothing is hover-only. Hover labels on the canvas repeat what the detail shows.
- Every state has a word: health words, node words, the "?" for unknown, the cross for broken and down.
- The canvas has a text label with the cluster name, health and client counts.
- Alerts and the event list are `aria-live="polite"`.
- Reduced motion: no particles, no spin, no flash animation. Polls still run, the picture is redrawn still.
- Size: the page is checked at 1600 × 1560 and at 960 × 540 CSS px (a 1080p TV WebView). At 960 × 540 the map and the sidebar stay side by side; the page scrolls under focus.

## 9. Live source

The page shows the simulation unless a live source is registered. A source is a plain object on `window`. Register it in a script that loads before `js/starmap.js`.

```js
window.piStarmapSource = {
  intervalMs: 5000,                    // optional; default 5000
  clusters: function () {              // -> Promise<[def]>
    return Promise.resolve([
      { id: "a", name: "Lab", env: "LAB", hint: "kind · lab", endpoint: "http://broker.lab.example" },
      { id: "b", name: "Old", env: "LAB", hint: "no API", error: "no API" }   // shown, not selectable, not polled
    ]);
  },
  poll: function (id, detail) {        // -> Promise<model>
    // detail true: the selected cluster. Return nodes, links, clients, groups, retained.
    // detail false: another cluster. Return nodes and links only. The page keeps the rest.
    return Promise.resolve({ nodes: [], links: [], clients: [], groups: [], retained: 0 });
  }
};
```

The model is section 3 without `tick` and `events`. Fields that may be left out:

- `node.msgIn`, `node.msgOut`: 0.
- `node.state`: `ready`.
- `client.state`: `online`. `client.qos`: `null`. `client.queue`: 0.
- `client.offlineSince`: the page keeps the time of the first poll that saw the client offline.

What the page does with it (`piStarmap.merge` in `js/starmap.js`):

1. It fills the defaults.
2. It diffs two polls and writes the events: connect, offline, reconnect, move, gone, node changes, link changes.
3. It sets the connect and reconnect flashes.
4. Client events need two detail polls in a row. A light poll in between starts a new base. So a switch of cluster does not flood the event list.

The poll loop:

1. It asks `clusters()` on the first poll and then every 12th poll.
2. It polls each cluster without `error` once per `intervalMs`. Only the selected one gets `detail = true`.
3. A cluster switch polls the new cluster at once.

### Fallback and the link chip

The chip in the header says which picture you see. `piStarmap.feed` owns the rule. `js/gone.js` owns the timing.

| Case | Picture | Chip |
|---|---|---|
| No source | sample | `SAMPLE` |
| Source, first poll not done | sample | `CONNECTING · SAMPLE` |
| Source answers | live | `LIVE` |
| `clusters()` fails, no cluster without `error`, or the selected cluster's `poll()` fails | sample | `LIVE · LINK LOST since hh:mm · SAMPLE`, red, blinking |
| Lost for more than 30 minutes | sample | `LIVE · LINK GONE since hh:mm · SAMPLE` |
| The light poll of another cluster fails | live | `LIVE`; that cluster's button says `NO ANSWER` |

- After 5 minutes lost, the page retries only every 5 minutes (gone logic).
- When the source answers again, the page goes back to live by itself.
- In live mode the scene buttons are hidden. Live times are local times. Sample times are on the fixed sample clock (UTC).

## 10. Test

| What | How |
|---|---|
| Seed and state rules, live merge, fallback rule | `node js/starmap.test.js` |
| One scene, one poll | `pages/starmap.html?cluster=c5&scene=node-down&tick=4` |
| Same picture | Same `?seed=` and `?tick=` give the same picture. |
| Screenshots | `scripts/shoot.sh` (star map shots at the end; `?tick=` holds the poll). |

Query parameters:

| Parameter | Value | What it does |
|---|---|---|
| `cluster` | `single`, `c3`, `c5` | Selected cluster. Default `c5`. |
| `scene` | `steady`, `node-down`, `netsplit`, `rejoin`, `churn`, `leave` | Scene of the selected cluster. The others run `steady`. |
| `seed` | integer | Seed of the simulation. Default 1. |
| `tick` | integer, up to 200 | Jump to that poll and hold it. For screenshots and tests. |
| `refreshRate` | hertz | Poll rate. Default 0.5, ceiling 2. Shared rule from `DESIGN.md`. |
| `theme` | `dark`, `light`, `system` | One view. Not saved. |
