// Central simulation controller. Every panel reads from and writes to this one store.
import { makeRooms, ENTRANCE, CAMERAS } from '../data/building.js';
import { buildGraph, findRoute, roomNode, nodeId, segmentLabel } from './graph.js';

export const VERIFY_SECONDS = 5;
export const BOX_SEGMENT = 'L1-B2';
const listeners = new Set();
const clock = () => new Date().toLocaleTimeString([], { hour12: false });

function initial() {
  return {
    rooms: makeRooms(),
    obstacle: { phase: 'clear', t: 0 },          // clear | verifying | blocked
    manualBlocks: new Set(),
    change: false,                               // potential permanent layout change
    cameras: CAMERAS.map(c => ({ ...c, online: true, covered: false })),
    beacons: [[1, 155, 175], [1, 500, 325], [1, 845, 325], [1, 500, 475], [2, 155, 325], [2, 500, 325], [2, 845, 475], [3, 500, 175], [3, 845, 325]]
      .map(([level, x, y], i) => ({ id: `BLE-${String(i + 1).padStart(2, '0')}`, level, x, y, on: true })),
    qr: [{ id: 'QR-ENTRY', level: 1, x: 62, y: 325 }, { id: 'QR-LIFT-2', level: 2, x: 500, y: 175 }, { id: 'QR-LIFT-3', level: 3, x: 500, y: 175 }],
    accessible: false,
    destination: 'L1-e2',
    start: nodeId(1, ENTRANCE.x, ENTRANCE.y),
    floorNames: { 1: 'Ground floor', 2: 'Dining floor', 3: 'Entertainment floor' },
    versions: [{ v: 1, note: 'Initial reconstructed map approved', time: clock(), rooms: makeRooms() }],
    dirty: 0,
    events: [{ time: clock(), type: 'info', text: 'Simulation started. All sample cameras online.' }],
    reroutes: [],
    suggestions: [],
  };
}

export const sim = {
  state: initial(),
  graph: null,
  subscribe(fn) { listeners.add(fn); fn('init'); return () => listeners.delete(fn); },
  emit(reason) { listeners.forEach(fn => fn(reason)); },
  log(type, text) { this.state.events.unshift({ time: clock(), type, text }); this.state.events.length = Math.min(this.state.events.length, 60); },

  rebuild() { this.graph = buildGraph(this.state.rooms); },
  room(id) { return this.state.rooms.find(r => r.id === id); },
  blocked() {
    const s = new Set(this.state.manualBlocks);
    if (this.state.obstacle.phase === 'blocked') s.add(BOX_SEGMENT);
    return s;
  },
  route(from = this.state.start, destId = this.state.destination, opts = {}) {
    const room = this.room(destId);
    if (!room || !room.doorOpen) return null;
    return findRoute(this.graph, from, roomNode(room), { blocked: this.blocked(), accessible: this.state.accessible, ...opts });
  },
  /** Runs a change and records any change it causes to the current route. */
  mutate(reason, fn) {
    const before = this.route();
    fn(this.state);
    const after = this.route();
    const key = r => r ? r.path.join() : 'none';
    if (key(before) !== key(after) && ['obstacle', 'block'].includes(reason)) {
      const rec = { time: clock(), dest: this.room(this.state.destination)?.name, before: before?.distance, after: after?.distance, ms: after?.ms };
      this.state.reroutes.unshift(rec);
      this.log(after ? 'route' : 'alert', after ? `Route to ${rec.dest} recalculated: ${before?.distance.toFixed(0) ?? '–'} m → ${after.distance.toFixed(0)} m` : `No route to ${rec.dest} with current restrictions`);
    }
    this.emit(reason);
  },

  placeObstacle() {
    if (this.state.obstacle.phase !== 'clear') return;
    const cam = this.state.cameras[0];
    this.mutate('obstacle', s => {
      s.obstacle = { phase: 'verifying', t: 0 };
      if (cam.online && !cam.covered) this.log('detect', 'CAM-01: stationary object "box" in walkable area. Verifying persistence.');
      else this.log('alert', 'A box was placed, but CAM-01 cannot see it. No automatic detection.');
    });
  },
  removeObstacle() {
    if (this.state.obstacle.phase === 'clear') return;
    this.mutate('obstacle', s => {
      const was = s.obstacle.phase;
      s.obstacle = { phase: 'clear', t: 0 };
      this.log('info', was === 'blocked' ? 'Object cleared. Corridor B east restored to the graph.' : 'Object removed before verification finished. No graph change.');
    });
  },
  confirmObstacle() {
    this.mutate('obstacle', s => {
      s.obstacle = { phase: 'blocked', t: VERIFY_SECONDS };
      this.log('alert', 'Obstruction confirmed. Corridor B east marked temporarily unavailable.');
    });
  },
  /** Used by the guided walkthrough to set an exact phase (scrolls both ways). */
  forceObstacle(phase) {
    if (this.state.obstacle.phase === phase) return;
    if (phase === 'clear') return this.removeObstacle();
    if (phase === 'verifying') return this.mutate('obstacle', s => { s.obstacle = { phase, t: 0, held: true }; this.log('detect', 'CAM-01: stationary object detected. Verifying persistence.'); });
    this.confirmObstacle();
  },
  toggleSegment(seg, on) {
    this.mutate('block', s => {
      const block = on ?? !s.manualBlocks.has(seg);
      if (block === s.manualBlocks.has(seg)) return;
      block ? s.manualBlocks.add(seg) : s.manualBlocks.delete(seg);
      this.log(block ? 'alert' : 'info', `${segmentLabel(seg)} ${block ? 'blocked' : 'restored'} by administrator.`);
    });
  },
  tick(dt) {
    const o = this.state.obstacle, cam = this.state.cameras[0];
    if (o.phase !== 'verifying' || o.held || !cam.online || cam.covered) return;
    o.t += dt;
    if (o.t >= VERIFY_SECONDS) this.confirmObstacle(); else this.emit('tick');
  },
  publish(note) {
    const v = this.state.versions[0].v + 1;
    this.state.versions.unshift({ v, note, time: clock(), rooms: structuredClone(this.state.rooms) });
    this.state.dirty = 0;
    this.log('map', `Map version ${v} published: ${note}`);
    this.emit('map');
  },
  edit(note, fn) { this.mutate('map', s => { fn(s); s.dirty++; this.rebuild(); this.log('map', note); }); },
  restoreVersion(v) {
    const found = this.state.versions.find(x => x.v === v);
    if (!found) return;
    this.state.rooms = structuredClone(found.rooms); this.rebuild();
    this.publish(`Restored version ${v}`);
  },
  reset() { const f = this.state.floorNames; this.state = initial(); this.state.floorNames = f; this.rebuild(); this.emit('reset'); },
};
sim.rebuild();
