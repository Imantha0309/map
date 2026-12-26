import { CORRIDOR_RECTS, ENTRANCE, WIDTH, HEIGHT } from '../data/building.js';
import { sim, BOX_SEGMENT } from '../core/sim.js';
import { esc, setHTML } from './dom.js';
import { BOX_POS } from '../data/building.js';

export const TYPE_COLORS = { stairs: '#9b87f5', elevator: '#f5d547' };
export const polyline = pts => pts.map(p => `${p.x},${p.y}`).join(' ');
/** Split a route into the runs that lie on one level. */
export function levelRuns(route, level) {
  const runs = []; let run = [];
  for (const p of route?.points ?? []) {
    if (p.level === level) run.push(p); else if (run.length) { runs.push(run); run = []; }
  }
  if (run.length) runs.push(run);
  return runs.filter(r => r.length > 1);
}

export function roomsMarkup(level, rooms, { labels = true, doors = true, selected } = {}) {
  return rooms.filter(r => r.level === level).map(r => {
    const vertical = r.door.y === 150 || r.door.y === 200 || r.door.y === 450 || r.door.y === 500;
    const door = vertical ? `M${r.door.x - 13},${r.door.y}h26` : `M${r.door.x},${r.door.y - 13}v26`;
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2, rotate = r.w < 100 ? ` transform="rotate(-90 ${cx} ${cy})"` : '';
    return `<g class="room ${r.category} ${selected === r.id ? 'selected' : ''}" data-room="${r.id}">
      <rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}"/>
      ${doors ? `<path class="door ${r.doorOpen ? '' : 'closed'}" data-door="${r.id}" d="${door}"/>` : ''}
      ${labels ? `<text x="${cx}" y="${cy + 4}"${rotate}>${esc(r.name)}</text>` : ''}</g>`;
  }).join('');
}
export const corridorsMarkup = () => CORRIDOR_RECTS.map(c => `<rect class="corridor" x="${c.x}" y="${c.y}" width="${c.w}" height="${c.h}"/>`).join('');

export function createMap(host, { label = 'Indoor map', onSegment, onRoom } = {}) {
  host.innerHTML = `<svg class="map" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-label="${label}">
    <rect class="shell" x="40" y="40" width="920" height="560"/><g>${corridorsMarkup()}</g><g class="m-rooms"></g>
    <g class="m-under"></g><g class="m-route"></g><g class="m-over"></g></svg>`;
  const svg = host.firstChild, [rooms, under, routeG, over] = ['.m-rooms', '.m-under', '.m-route', '.m-over'].map(s => svg.querySelector(s));
  let routeKey = '';
  svg.addEventListener('click', e => {
    const seg = e.target.closest('[data-segment]'); if (seg && onSegment) return onSegment(seg.dataset.segment);
    const room = e.target.closest('[data-room]'); if (room && onRoom) onRoom(room.dataset.room);
  });
  return {
    svg,
    render({ level = 1, route, ghost, visitor, dest, nodes, explored, cameras, beacons, trail, uncertainty, labels = true, box, extra = '' }) {
      setHTML(rooms, roomsMarkup(level, sim.state.rooms, { labels }));
      const blocked = sim.blocked();
      let u = '';
      const edges = sim.graph.edges.filter(e => sim.graph.nodes.get(e.a).level === level && !e.vertical);
      for (const e of edges) {
        const a = sim.graph.nodes.get(e.a), b = sim.graph.nodes.get(e.b), isB = blocked.has(e.segment);
        const line = `x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"`;
        if (nodes) u += `<line class="edge ${e.accessible ? '' : 'stepped'}" ${line}/>`;
        if (isB) u += `<line class="edge-blocked" ${line}/>`;
        if (onSegment) u += `<line class="edge-hit" data-segment="${e.segment}" ${line}><title>Block or restore this corridor segment</title></line>`;
      }
      if (nodes) {
        const seen = new Map((explored ?? []).map((id, i) => [id, i]));
        for (const n of sim.graph.nodes.values()) if (n.level === level)
          u += `<circle class="node ${seen.has(n.id) ? 'seen' : ''}" style="--i:${seen.get(n.id) ?? 0}" cx="${n.x}" cy="${n.y}" r="4.5"/>`;
        for (const e of edges.filter(e => e.segment !== 'L1-entry')) {
          const a = sim.graph.nodes.get(e.a), b = sim.graph.nodes.get(e.b), len = Math.hypot(b.x - a.x, b.y - a.y);
          if (len >= 95) u += `<text class="dist" x="${(a.x + b.x) / 2}" y="${(a.y + b.y) / 2 - 8}">${(len / 10).toFixed(0)} m</text>`;
        }
        if (level === 1) u += `<text class="steps-label" x="672" y="495">3 steps (not step-free)</text>`;
      }
      setHTML(under, u);

      const key = `${level}|${route?.path.join()}`;
      const runs = levelRuns(route, level).map(r => polyline(r));
      if (key !== routeKey) {
        routeKey = key;
        routeG.innerHTML = runs.map(p => `<polyline class="route-glow" points="${p}"/><polyline class="route" pathLength="1" points="${p}"/>`).join('');
      }
      let o = '';
      o += levelRuns(ghost, level).map(r => `<polyline class="ghost" points="${polyline(r)}"/>`).join('');
      if (cameras) for (const c of sim.state.cameras.filter(c => c.level === level)) {
        const active = cameras === c.id;
        o += `<g class="cam ${active ? 'active' : ''} ${c.online && !c.covered ? '' : 'off'}"><polygon points="${c.pos.join(',')} ${c.quad[1].join(',')} ${c.quad[2].join(',')}"/>
          <circle cx="${c.pos[0]}" cy="${c.pos[1]}" r="8"/><text x="${c.pos[0]}" y="${c.pos[1] - 13}">${c.id}</text></g>`;
      }
      for (const b of beacons ?? []) if (b.level === level) o += `<g class="beacon ${b.on ? '' : 'off'} ${b.near ? 'near' : ''}"><circle cx="${b.x}" cy="${b.y}" r="6"/><circle class="ring" cx="${b.x}" cy="${b.y}" r="16"/></g>`;
      const showBox = box ?? sim.state.obstacle.phase !== 'clear';
      if (showBox && level === 1) o += `<g class="box-mark ${sim.blocked().has(BOX_SEGMENT) ? 'confirmed' : ''}" transform="translate(${BOX_POS.x} ${BOX_POS.y})"><rect x="-11" y="-11" width="22" height="22"/><path d="M-11,-11L11,11M11,-11L-11,11"/></g>`;
      if (level === 1) o += `<text class="entry" x="${ENTRANCE.x + 20}" y="293">Entrance</text>`;
      if (dest && dest.level === level) {
        const p = route?.points.at(-1) ?? dest.door;
        o += `<g transform="translate(${p.x} ${p.y})"><g class="dest"><path d="M0,0C-4,-9 -13,-14 -13,-24a13,13 0 0 1 26,0C13,-14 4,-9 0,0Z"/><circle cy="-24" r="5"/></g></g>`;
      }
      if (trail) o += trail.filter(p => p.level === level).map((p, i, a) => `<circle class="trail" cx="${p.x}" cy="${p.y}" r="3.5" opacity="${(i + 1) / a.length}"/>`).join('');
      if (visitor && visitor.level === level) {
        if (uncertainty) o += `<circle class="uncertainty" cx="${visitor.x}" cy="${visitor.y}" r="${uncertainty}"/>`;
        o += `<g class="visitor" transform="translate(${visitor.x} ${visitor.y})"><circle class="pulse" r="16"/><circle r="9"/></g>`;
      }
      setHTML(over, o + extra);
    },
  };
}

/** Position at a given distance (metres) along a route. */
export function pointAlong(route, metres) {
  const p = route.points; let left = metres;
  for (let i = 1; i < p.length; i++) {
    const cost = route.edges[i - 1].cost;
    if (left <= cost) { const t = cost ? left / cost : 0; return { x: p[i - 1].x + (p[i].x - p[i - 1].x) * t, y: p[i - 1].y + (p[i].y - p[i - 1].y) * t, level: t < .5 ? p[i - 1].level : p[i].level, index: i }; }
    left -= cost;
  }
  return { ...p.at(-1), index: p.length - 1 };
}
