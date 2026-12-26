import { $, $$, esc, icon, toast, setHTML, download } from '../ui/dom.js';
import { createMap } from '../ui/mapView.js';
import { sim } from '../core/sim.js';
import { segmentLabel, nodeId } from '../core/graph.js';

const TABS = [['overview', 'layout-dashboard', 'Overview'], ['map', 'map', 'Map management'], ['cctv', 'cctv', 'CCTV monitoring'], ['positioning', 'radio-tower', 'Positioning'], ['facilities', 'store', 'Facilities'], ['alerts', 'bell', 'Alerts and reports']];
const CATS = ['shopping', 'restaurant', 'cafe', 'restroom', 'service', 'health', 'entertainment'];
const table = (head, rows) => `<div class="table-wrap"><table><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('') || `<tr><td colspan="${head.length}">Nothing here yet.</td></tr>`}</tbody></table></div>`;
const tr = cells => `<tr>${cells.map(c => `<td>${c}</td>`).join('')}</tr>`;
const btn = (label, act, id = '') => `<button class="btn small" data-a="${act}" data-id="${id}">${label}</button>`;
const eventList = (items) => `<ul class="events">${items.map(e => `<li class="${e.type}"><time>${e.time}</time>${esc(e.text)}</li>`).join('') || '<li>No events yet. Place a box in a corridor to create one.</li>'}</ul>`;

export function initAdmin() {
  const root = $('#admin'), nav = $('.admin-nav', root), body = $('.admin-body', root);
  let tab = 'overview', level = 1, editing = null, visitors = 47;
  nav.innerHTML = TABS.map(([id, i, t]) => `<button data-tab="${id}">${icon(i)}<span>${t}</span></button>`).join('');

  const occupied = () => sim.state.obstacle.phase === 'blocked' ? 1 : 0;
  const views = {
    overview: () => {
      const s = sim.state;
      const kpi = (label, v, note = '') => `<div class="kpi"><span>${label}</span><b>${v}</b><small>${note}</small></div>`;
      return `<div class="kpis">${kpi('Facilities', s.rooms.filter(r => !['stairs', 'elevator'].includes(r.category)).length)}${kpi('Floors', 3)}${kpi('Cameras', s.cameras.length, `${s.cameras.filter(c => c.online && !c.covered).length} healthy`)}${kpi('Active visitors', visitors, 'simulated')}${kpi('Obstructions', occupied() + s.manualBlocks.size, 'open now')}${kpi('Map version', `v${s.versions[0].v}`, s.dirty ? `${s.dirty} unpublished edit(s)` : 'published')}</div>
        <h4>Live events</h4>${eventList(s.events.slice(0, 7))}`;
    },
    map: () => {
      const s = sim.state;
      return `<div class="toolbar">${btn('Upload floor plan', 'upload')}${btn('AI map reconstruction', 'reconstruct')}${btn('Publish map updates', 'publish')}${btn('Export map JSON', 'export')}</div>
      <h4>Floors</h4>${table(['Level', 'Floor name', ''], [1, 2, 3].map(l => tr([l, `<input data-floor="${l}" value="${esc(s.floorNames[l])}" aria-label="Name of level ${l}" maxlength="30">`, btn('Edit rooms', 'level', l)])))}
      <h4>Rooms and doors, Level ${level}</h4>${table(['Room', 'Type', 'Door', ''], s.rooms.filter(r => r.level === level).map(r => tr([esc(r.name), r.category, r.doorOpen ? 'Passable' : '<span class="bad">Closed</span>', btn(r.doorOpen ? 'Close door' : 'Open door', 'door', r.id) + btn('Edit', 'edit', r.id)])))}
      <h4>Corridors, Level ${level}</h4>${table(['Segment', 'State', ''], [...new Set(sim.graph.edges.filter(e => e.segment.startsWith(`L${level}-`) && e.segment !== 'L1-entry').map(e => e.segment))].map(seg => tr([segmentLabel(seg), sim.blocked().has(seg) ? '<span class="bad">Blocked</span>' : 'Open', btn(sim.blocked().has(seg) ? 'Restore' : 'Block', 'segment', seg)])))}
      <h4>Map version history</h4>${table(['Version', 'Change', 'Time', ''], s.versions.map((v, i) => tr([`v${v.v}`, esc(v.note), v.time, i ? btn('Restore', 'restore', v.v) : 'Current'])))}`;
    },
    cctv: () => `<div class="split"><div>${table(['Camera', 'Status', 'Covers', ''], sim.state.cameras.map(c => tr([`${c.id}<br>${c.name}`, !c.online ? '<span class="bad">Offline</span>' : c.covered ? '<span class="bad">Obstructed</span>' : '<span class="ok">Online</span>', c.covers, btn(c.online ? 'Take offline' : 'Bring online', 'camera', c.id)])))}
      <h4>Blocked pathway alerts</h4>${[...sim.blocked()].map(s => `<p class="alert-line">${segmentLabel(s)} is unavailable to routing.</p>`).join('') || '<p class="muted">No blocked pathways.</p>'}</div>
      <div><h4>Camera-to-map mapping, Level ${level}</h4><div class="levels">${[1, 2, 3].map(l => btn(`Level ${l}`, 'level', l)).join('')}</div><div class="admin-map"></div></div></div>
      <h4>Detection event history</h4>${eventList(sim.state.events.filter(e => ['detect', 'alert'].includes(e.type)))}`,
    positioning: () => `<div class="split"><div><div class="toolbar">${btn('Add beacon', 'addBeacon')}</div>${table(['Beacon', 'Level', 'Position (m)', 'Status', ''], sim.state.beacons.map(b => tr([b.id, b.level, `${b.x / 10}, ${b.y / 10}`, b.on ? '<span class="ok">Active</span>' : '<span class="bad">Off</span>', btn(b.on ? 'Disable' : 'Enable', 'beacon', b.id) + btn('Remove', 'removeBeacon', b.id)])))}
      <h4>Camera locations</h4>${table(['Camera', 'Level', 'Position (m)'], sim.state.cameras.map(c => tr([c.id, c.level, `${c.pos[0] / 10}, ${c.pos[1] / 10}`])))}
      <h4>QR check-in points</h4>${table(['Code', 'Level', 'Position (m)'], sim.state.qr.map(q => tr([q.id, q.level, `${q.x / 10}, ${q.y / 10}`])))}</div>
      <div><h4>Positioning status, Level ${level}</h4><div class="levels">${[1, 2, 3].map(l => btn(`Level ${l}`, 'level', l)).join('')}</div><div class="admin-map"></div><p class="muted">Disabled beacons lower confidence in the positioning demo.</p></div></div>`,
    facilities: () => {
      const free = sim.state.rooms.filter(r => r.category === 'vacant');
      const r = editing && sim.room(editing);
      const slots = sim.state.rooms.filter(x => !['stairs', 'elevator'].includes(x.category));
      return `<form class="facility" autocomplete="off"><h4>${r ? `Edit ${esc(r.name)}` : 'Add a shop, restaurant or facility'}</h4>
        <label>Name<input name="name" required maxlength="24" value="${r ? esc(r.name) : ''}"></label>
        <label>Category<select name="category">${CATS.map(c => `<option ${r?.category === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
        <label>Opening hours<input name="hours" value="${r ? esc(r.hours) : '10:00–21:00'}"></label>
        <label>Search keywords<input name="keywords" value="${r ? esc(r.keywords) : ''}" placeholder="shoes boots"></label>
        <label>${r ? 'Location (change to move)' : 'Unit (replaces its tenant)'}<select name="unit">${slots.map(x => `<option value="${x.id}" ${x.id === (r?.id ?? free[0]?.id) ? 'selected' : ''}>L${x.level} unit ${x.slot.toUpperCase()}: ${esc(x.name)}</option>`).join('')}</select></label>
        <div class="row"><button class="btn primary">${r ? 'Save facility' : 'Add facility'}</button>${r ? btn('Cancel', 'cancel') : ''}</div></form>
        ${table(['Facility', 'Level', 'Category', 'Hours', ''], slots.filter(x => x.category !== 'vacant').map(x => tr([esc(x.name), x.level, x.category, esc(x.hours), btn('Edit', 'edit', x.id)])))}`;
    },
    alerts: () => `<h4>Permanent change suggestions</h4>${sim.state.suggestions.map((s, i) => `<div class="suggestion"><p>${esc(s.text)}</p><span>${s.status === 'pending' ? btn('Accept and publish', 'accept', i) + btn('Dismiss', 'dismiss', i) : s.status}</span></div>`).join('') || '<p class="muted">None. Use “Simulate layout change” in the CCTV demo.</p>'}
      <h4>Route recalculation history</h4>${table(['Time', 'Destination', 'Before', 'After', 'A* time'], sim.state.reroutes.map(r => tr([r.time, esc(r.dest), r.before ? `${r.before.toFixed(0)} m` : '–', r.after ? `${r.after.toFixed(0)} m` : 'No route', r.ms != null ? `${r.ms.toFixed(2)} ms` : '–'])))}
      <h4>Temporary obstruction events and AI detection logs (simulated)</h4>${eventList(sim.state.events)}`,
  };

  function draw(force) {
    $$('button', nav).forEach(b => b.setAttribute('aria-current', b.dataset.tab === tab ? 'page' : 'false'));
    // Don't rebuild under the user's cursor while they are typing.
    if (!force && body.contains(document.activeElement) && /INPUT|SELECT/.test(document.activeElement.tagName)) return;
    body.innerHTML = views[tab]();
    const host = $('.admin-map', body);
    if (host) createMap(host, { label: 'Administration map' }).render({ level, cameras: tab === 'cctv' ? 'CAM-01' : null, beacons: tab === 'positioning' ? sim.state.beacons : null, labels: false });
  }
  nav.addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) { tab = b.dataset.tab; editing = null; body.scrollTop = 0; draw(true); } });
  body.addEventListener('change', e => { const f = e.target.dataset.floor; if (f) { sim.state.floorNames[f] = e.target.value.trim() || `Level ${f}`; sim.log('map', `Level ${f} renamed to ${sim.state.floorNames[f]}`); sim.emit('map'); } });
  body.addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    e.preventDefault();
    const { a, id } = b.dataset;
    if (a === 'upload' || a === 'reconstruct') window.dispatchEvent(new CustomEvent('floorplan', { detail: a }));
    if (a === 'publish') { if (!sim.state.dirty) toast('No unpublished edits. A new version was not created.'); else { sim.publish(`${sim.state.dirty} admin edit(s)`); toast('Published to all interfaces.'); } }
    if (a === 'export') download('meridian-map.json', JSON.stringify({ version: sim.state.versions[0].v, rooms: sim.state.rooms }, null, 2));
    if (a === 'level') { level = +id; }
    if (a === 'door') sim.edit(`${sim.room(id).name}: door ${sim.room(id).doorOpen ? 'closed' : 'opened'}`, () => sim.room(id).doorOpen = !sim.room(id).doorOpen);
    if (a === 'edit') { tab = 'facilities'; editing = id; body.scrollTop = 0; }
    if (a === 'cancel') editing = null;
    if (a === 'segment') { if (id === 'L1-B2' && sim.state.obstacle.phase === 'blocked') sim.removeObstacle(); else sim.toggleSegment(id); }
    if (a === 'restore') { sim.restoreVersion(+id); toast(`Version ${id} restored as a new version.`); }
    if (a === 'camera') sim.mutate('camera', () => { const c = sim.state.cameras.find(c => c.id === id); c.online = !c.online; sim.log(c.online ? 'info' : 'alert', `${id} ${c.online ? 'back online' : 'taken offline'}`); });
    if (a === 'beacon') sim.mutate('beacon', s => { const x = s.beacons.find(x => x.id === id); x.on = !x.on; sim.log('info', `${id} ${x.on ? 'enabled' : 'disabled'}`); });
    if (a === 'removeBeacon') sim.mutate('beacon', s => { s.beacons = s.beacons.filter(x => x.id !== id); sim.log('info', `${id} removed`); });
    if (a === 'addBeacon') sim.mutate('beacon', s => { const n = Math.max(0, ...s.beacons.map(x => +x.id.slice(4))) + 1; const newId = `BLE-${String(n).padStart(2, '0')}`; s.beacons.push({ id: newId, level, x: 500, y: 325, on: true }); sim.log('info', `${newId} added to Level ${level}`); });
    if (a === 'accept') sim.edit('Accepted layout change: kiosk added to Corridor B record', s => { s.suggestions[+id].status = 'Accepted'; queueMicrotask(() => sim.publish('Added kiosk seen by CAM-01')); });
    if (a === 'dismiss') sim.mutate('change', s => { s.suggestions[+id].status = 'Dismissed'; });
    draw(true);
  });
  body.addEventListener('submit', e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target)), name = f.name.trim(); if (!name) return;
    const target = f.unit, from = editing;
    sim.edit(`${from ? 'Updated' : 'Added'} facility ${name}`, () => {
      const data = { name, category: f.category, hours: f.hours, keywords: f.keywords };
      if (from && from !== target) { // swap tenants so nothing is lost
        const a = sim.room(from), t = sim.room(target);
        Object.assign(a, { name: t.name, category: t.category, hours: t.hours, keywords: t.keywords });
      }
      Object.assign(sim.room(target), data);
    });
    editing = null; document.activeElement.blur(); draw(true);
    toast(`${name} saved. Search and routing can use it now.`);
  });
  sim.subscribe(r => { if (r === 'tick') return; if (r === 'reset') editing = null; if (tab === 'facilities' && r !== 'map' && r !== 'reset') return; draw(false); });
  setInterval(() => { visitors = Math.max(30, Math.min(70, visitors + Math.round(Math.random() * 4 - 2))); const k = tab === 'overview' && $$('.kpi b', body)[3]; if (k) k.textContent = visitors; }, 3000);
}
