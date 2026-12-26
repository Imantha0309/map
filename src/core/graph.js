import { ROWS, COLS, LEVELS, UNIT_M, ENTRANCE } from '../data/building.js';
import { astar } from './astar.js';

export const nodeId = (level, x, y) => `${level}:${x},${y}`;
export const STAIR_COST = 12, LIFT_COST = 25, WALK_SPEED = 1.3;

/** The navigation graph is generated from corridor centre lines + door positions. */
export function buildGraph(rooms) {
  const nodes = new Map(), adj = new Map(), edges = [];
  const addNode = (level, x, y) => {
    const id = nodeId(level, x, y);
    if (!nodes.has(id)) { nodes.set(id, { id, level, x, y }); adj.set(id, []); }
    return id;
  };
  const link = (a, b, extra) => {
    const e = { id: `${a}|${b}`, a, b, accessible: true, ...extra };
    edges.push(e);
    adj.get(a).push({ ...e, to: b });
    adj.get(b).push({ ...e, to: a });
  };
  for (const level of LEVELS) {
    const mine = rooms.filter(r => r.level === level);
    for (const [name, y] of Object.entries(ROWS)) {
      const xs = [...new Set([...Object.values(COLS), ...mine.filter(r => r.corridor === name).map(r => r.door.x)])].sort((a, b) => a - b);
      for (let i = 1; i < xs.length; i++) {
        const half = xs[i] <= COLS.M ? 1 : 2;
        const segment = `L${level}-${name}${half}`;
        link(addNode(level, xs[i - 1], y), addNode(level, xs[i], y), {
          segment, cost: (xs[i] - xs[i - 1]) * UNIT_M,
          accessible: !(level === 1 && name === 'C' && half === 2), // sample: 3 steps on Level 1 C-east
        });
      }
    }
    for (const [name, x] of Object.entries(COLS)) {
      const ys = [...new Set([...Object.values(ROWS), ...mine.filter(r => r.corridor === name).map(r => r.door.y)])].sort((a, b) => a - b);
      for (let i = 1; i < ys.length; i++) {
        const half = ys[i] <= ROWS.B ? 1 : 2;
        link(addNode(level, x, ys[i - 1]), addNode(level, x, ys[i]), { segment: `L${level}-${name}${half}`, cost: (ys[i] - ys[i - 1]) * UNIT_M });
      }
    }
  }
  link(addNode(1, ENTRANCE.x, ENTRANCE.y), nodeId(1, COLS.W, ROWS.B), { segment: 'L1-entry', cost: (COLS.W - ENTRANCE.x) * UNIT_M });
  for (const l of [1, 2]) {
    link(nodeId(l, 300, ROWS.A), nodeId(l + 1, 300, ROWS.A), { segment: `stairs-${l}`, cost: STAIR_COST, accessible: false, vertical: 'stairs' });
    link(nodeId(l, 500, ROWS.A), nodeId(l + 1, 500, ROWS.A), { segment: `lift-${l}`, cost: LIFT_COST, vertical: 'elevator' });
  }
  return { nodes, adj, edges };
}

export const roomNode = r => {
  const x = r.corridor in COLS ? COLS[r.corridor] : r.door.x;
  const y = r.corridor in ROWS ? ROWS[r.corridor] : r.door.y;
  return nodeId(r.level, x, y);
};

export function findRoute(graph, from, to, { blocked = new Set(), accessible = false } = {}) {
  const heuristic = (a, b) => {
    const p = graph.nodes.get(a), q = graph.nodes.get(b);
    return Math.hypot(p.x - q.x, p.y - q.y) * UNIT_M + Math.abs(p.level - q.level) * STAIR_COST;
  };
  const t0 = performance.now();
  const res = astar(graph, from, to, { heuristic, passable: e => !blocked.has(e.segment) && (!accessible || e.accessible) });
  const ms = performance.now() - t0;
  if (!res) return null;
  const points = res.path.map(id => graph.nodes.get(id));
  return { ...res, points, ms, distance: res.cost, seconds: res.cost / WALK_SPEED };
}

export const segmentLabel = s => {
  if (s.startsWith('stairs')) return 'Stairs';
  if (s.startsWith('lift')) return 'Elevator';
  if (s === 'L1-entry') return 'Entrance passage';
  const [, l, line, half] = s.match(/L(\d)-([A-Z])(\d)/);
  const side = 'ABC'.includes(line) ? (half === '1' ? 'west' : 'east') : (half === '1' ? 'north' : 'south');
  return `${'ABC'.includes(line) ? 'Corridor ' + line : { W: 'West hall', M: 'Central hall', E: 'East hall' }[line]} ${side}, L${l}`;
};

/** Turn-by-turn instructions from a route. */
export function directions(route, destName) {
  if (!route) return [];
  const p = route.points, out = [];
  let run = 0, heading = null, longest = 0;
  const names = { '1,0': 'east', '-1,0': 'west', '0,1': 'south', '0,-1': 'north' };
  const flush = () => { if (heading && run > 0) out.push({ icon: heading.turn, text: `${heading.verb} ${names[heading.key]} along ${heading.along}`, m: run }); run = 0; };
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1], b = p[i], e = route.edges[i - 1];
    if (e.vertical) { flush(); heading = null; const last = out.at(-1); const text = `Take the ${e.vertical} to Level ${b.level}`;
      if (last?.vertical === e.vertical) last.text = text; else out.push({ icon: e.vertical === 'stairs' ? 'footprints' : 'arrow-up-down', text, m: e.cost, vertical: e.vertical }); continue; }
    const d = [Math.sign(b.x - a.x), Math.sign(b.y - a.y)], key = d.join(',');
    if (!heading || heading.key !== key) {
      let turn = 'arrow-up', verb = 'Head';
      if (heading) { const cross = heading.d[0] * d[1] - heading.d[1] * d[0];
        if (cross > 0) { turn = 'corner-up-right'; verb = 'Turn right, go'; } else if (cross < 0) { turn = 'corner-up-left'; verb = 'Turn left, go'; } else { turn = 'undo-2'; verb = 'Turn around, go'; } }
      flush();
      heading = { key, d, turn, verb };
      longest = 0;
    }
    // Name each leg after its longest edge, so a short entry passage does not name a long corridor.
    if (e.cost > longest) { longest = e.cost; heading.along = segmentLabel(e.segment).split(',')[0].replace(/ (east|west|north|south)$/, ''); }
    run += e.cost;
  }
  flush();
  out.push({ icon: 'map-pin', text: `Arrive at ${destName}`, m: 0 });
  return out;
}
