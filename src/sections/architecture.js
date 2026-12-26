import { $, $$, icon } from '../ui/dom.js';
import { sim } from '../core/sim.js';

// [id, x, y, w, label, kind]
const NODES = [
  ['upload', 20, 30, 150, 'Floor plan upload', 'in'], ['recon', 220, 30, 170, '1  AI reconstruction', 'c'], ['mapdb', 450, 30, 160, 'Indoor map database', 's'], ['graph', 690, 30, 160, 'Navigation graph', 's'],
  ['stream', 20, 160, 150, 'CCTV stream', 'in'], ['detect', 220, 160, 170, '2  Object detection', 'c'], ['cammap', 450, 160, 160, '2  Camera-to-map', 'c'], ['event', 690, 160, 160, 'Real-time event service', 's'],
  ['sensors', 20, 290, 150, 'Phone and beacons', 'in'], ['position', 220, 290, 170, '3  Indoor positioning', 'c'], ['engine', 690, 300, 160, '5  Path calculation', 'c'],
  ['query', 20, 420, 150, 'User query', 'in'], ['llm', 220, 420, 170, '4  LLM + semantic search', 'c'], ['facility', 450, 420, 160, 'Facility database', 's'],
  ['mobile', 930, 300, 150, 'Visitor mobile app', 'app'], ['admin', 930, 30, 150, 'Admin web app', 'app'],
];
const FLOWS = {
  map: ['Floor plan to graph', ['upload', 'recon', 'mapdb', 'graph', 'engine'], 'A reviewed drawing becomes the structured map, and the map becomes a navigation graph.'],
  cctv: ['CCTV to rerouting', ['stream', 'detect', 'cammap', 'event', 'graph', 'engine', 'mobile'], 'A verified obstruction is placed on the map, published as an event, removed from the graph and routed around.'],
  pos: ['Positioning', ['sensors', 'position', 'engine', 'mobile'], 'Visitor coordinates give the engine its starting node.'],
  ask: ['Search', ['query', 'llm', 'facility', 'engine', 'mobile'], 'The LLM reads intent. Locations come only from the facility database.'],
  admin: ['Administration', ['admin', 'mapdb', 'graph'], 'Admins review, edit and publish. Events and suggestions return to the same dashboard.'],
};
const EXTRA = [['admin', 'facility'], ['event', 'admin'], ['mapdb', 'cammap']];

export function initArchitecture() {
  const root = $('#architecture'), host = $('.arch', root);
  const at = id => { const n = NODES.find(n => n[0] === id); return { x: n[1], y: n[2], w: n[3], h: 58, cx: n[1] + n[3] / 2, cy: n[2] + 29 }; };
  const path = (a, b) => {
    const p = at(a), q = at(b);
    if (Math.abs(p.cy - q.cy) < 30) { const right = q.cx > p.cx; return `M${right ? p.x + p.w : p.x},${p.cy}L${right ? q.x - 6 : q.x + q.w + 6},${q.cy}`; }
    if (a === 'admin' && b === 'mapdb') return `M${p.cx},${p.y}C${p.cx},-16 ${q.cx},-16 ${q.cx},${q.y - 6}`;
    if (Math.abs(p.cx - q.cx) < 40) { const down = q.cy > p.cy; return `M${p.cx},${down ? p.y + p.h : p.y}L${q.cx},${down ? q.y - 6 : q.y + q.h + 6}`; }
    const right = q.cx > p.cx, x1 = right ? p.x + p.w : p.x, x2 = right ? q.x - 6 : q.x + q.w + 6, m = (x1 + x2) / 2;
    return `M${x1},${p.cy}C${m},${p.cy} ${m},${q.cy} ${x2},${q.cy}`;
  };
  const edges = [];
  Object.entries(FLOWS).forEach(([k, [, ids]]) => ids.slice(1).forEach((to, i) => {
    const key = `${ids[i]}>${to}`, found = edges.find(e => e.key === key);
    found ? found.flows.push(k) : edges.push({ key, a: ids[i], b: to, flows: [k] });
  }));
  EXTRA.forEach(([a, b]) => edges.push({ key: `${a}>${b}`, a, b, flows: [a === 'mapdb' ? 'cctv' : 'admin'] }));
  host.innerHTML = `<svg viewBox="0 -20 1100 520" role="img" aria-label="System architecture: five components, shared databases, event service and two applications">
    <defs><marker id="arr" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0L8,4L0,8Z" fill="context-stroke"/></marker></defs>
    ${edges.map(e => `<path class="flow" data-flows="${e.flows.join(' ')}" d="${path(e.a, e.b)}" marker-end="url(#arr)"/>`).join('')}
    ${NODES.map(([id, x, y, w, label, kind]) => `<g class="anode ${kind}" data-node="${id}" transform="translate(${x} ${y})"><rect width="${w}" height="58" rx="${kind === 's' ? 29 : 8}"/><text x="${w / 2}" y="34">${label}</text></g>`).join('')}</svg>`;
  const chips = $('.flow-chips', root), note = $('.flow-note', root);
  chips.innerHTML = `<button class="chip" data-flow="">All data flows</button>${Object.entries(FLOWS).map(([k, [t]]) => `<button class="chip" data-flow="${k}">${t}</button>`).join('')}`;
  function show(k) {
    $$('.flow', host).forEach(p => p.classList.toggle('dim', !!k && !p.dataset.flows.split(' ').includes(k)));
    const ids = k ? [...FLOWS[k][1], ...(k === 'admin' ? ['facility', 'event'] : [])] : null;
    $$('.anode', host).forEach(n => n.classList.toggle('dim', !!ids && !ids.includes(n.dataset.node)));
    $$('button', chips).forEach(b => b.setAttribute('aria-pressed', b.dataset.flow === (k ?? '')));
    note.textContent = k ? FLOWS[k][2] : 'Select a flow, or a component, to trace how data moves.';
  }
  chips.addEventListener('click', e => { const b = e.target.closest('[data-flow]'); if (b) show(b.dataset.flow); });
  host.addEventListener('click', e => { const n = e.target.closest('[data-node]'); if (!n) return; const k = Object.keys(FLOWS).find(k => FLOWS[k][1].includes(n.dataset.node)); if (k) show(k); });
  show('');
  sim.subscribe(() => host.classList.toggle('alerting', sim.state.obstacle.phase !== 'clear'));
  return { reveal(p) { $$('.flow', host).forEach((el, i) => el.classList.toggle('hidden', i / edges.length > p)); } };
}
