import { $, $$, esc, icon, setHTML, onVisible, reduced } from '../ui/dom.js';
import { createMap, pointAlong } from '../ui/mapView.js';
import { sim } from '../core/sim.js';
import { directions, nodeId } from '../core/graph.js';
import { ask, searchFacilities, parseIntent } from '../core/assistant.js';
import { EXAMPLES } from './assistant.js';

const SCREENS = [['home', 'house', 'Home'], ['search', 'search', 'Search'], ['map', 'map', 'Map'], ['nav', 'navigation', 'Navigate']];

export function initPhone() {
  const root = $('#mobile'), screen = $('.screen', root), tabs = $('.tabbar', root);
  let view = 'home', level = 1, query = '', category = '', walking = false, metres = 0, plan = null, visible = false, notice = 0;
  let from = sim.state.start;           // nearest graph node to the walker
  let position = sim.graph.nodes.get(from);

  tabs.innerHTML = SCREENS.map(([id, i, t]) => `<button data-view="${id}">${icon(i, 18)}<span>${t}</span></button>`).join('');
  const dest = () => sim.room(sim.state.destination);
  const list = rooms => rooms.map(r => `<button class="place" data-dest="${r.id}"><span><b>${esc(r.name)}</b><small>Level ${r.level}, ${r.category}</small></span><em>${(d => d ? `${d.distance.toFixed(0)} m` : 'No route')(sim.route(from, r.id))}</em></button>`).join('') || '<p class="muted">No matching places. Try “shoes” or “coffee”.</p>';
  const results = () => {
    let rooms = sim.state.rooms.filter(r => !['stairs', 'vacant'].includes(r.category));
    if (category) rooms = rooms.filter(r => r.category === category);
    if (query) rooms = searchFacilities(parseIntent(query).terms, rooms).sort((a, b) => b.score - a.score).map(x => x.room);
    return list(rooms.slice(0, 6));
  };

  function replan() {
    const next = sim.route(from);
    if (plan && next && walking && next.path.join() !== plan.path.join()) { notice = Date.now(); }
    plan = next; metres = 0;
  }
  const shell = {
    home: () => `<header><small>Meridian Mall (sample)</small><h4>${esc(sim.state.floorNames[position.level])}, Level ${position.level}</h4></header>
      <button class="searchbar" data-view="search">${icon('search')}Search shops and facilities</button>
      <h5>Popular destinations</h5><div class="tiles">${[['L1-e2', 'utensils'], ['L3-e1', 'clapperboard'], ['L1-t1', 'footprints'], ['L1-wc', 'toilet']].map(([id, i]) => `<button data-dest="${id}">${icon(i, 20)}${esc(sim.room(id).name)}</button>`).join('')}</div>
      <h5>Nearby</h5>${list(sim.state.rooms.filter(r => r.level === position.level && !['stairs', 'elevator', 'vacant'].includes(r.category)).map(r => ({ r, d: sim.route(from, r.id)?.distance ?? 1e9 })).sort((a, b) => a.d - b.d).slice(0, 3).map(x => x.r))}`,
    search: () => `<form class="searchbar"><input name="q" value="${esc(query)}" placeholder="Ask: where can I buy shoes?" aria-label="Search destinations" autocomplete="off"><button aria-label="Search">${icon('arrow-right')}</button></form>
      <div class="chips">${['shopping', 'restaurant', 'cafe', 'restroom', 'entertainment', 'elevator'].map(c => `<button class="chip" data-cat="${c}" aria-pressed="${c === category}">${c}</button>`).join('')}</div>
      <div class="chips">${EXAMPLES.slice(0, 2).map(q => `<button class="chip" data-q="${q}">${q}</button>`).join('')}</div><div class="results">${results()}</div>`,
    map: () => `<header class="row"><h4>${esc(dest().name)}</h4>${levels()}</header><div class="phone-map"></div>
      <label class="check"><input type="checkbox" name="wheel" ${sim.state.accessible ? 'checked' : ''}> Step-free route</label>
      <p class="muted">${plan ? `${plan.distance.toFixed(0)} m, about ${Math.ceil(plan.seconds / 60)} min` : 'No route with current restrictions.'}</p>
      <button class="btn primary wide" data-act="start" ${plan ? '' : 'disabled'}>Start navigation</button>`,
    nav: () => `<div class="instruction"></div><div class="rerouting" hidden>${icon('triangle-alert', 20)}<span><b>Path blocked ahead.</b> Finding another route…</span></div>
      <div class="phone-map"></div><div class="nav-stats"><span>Remaining<b class="n-dist"></b></span><span>Time<b class="n-time"></b></span><span>Floor<b class="n-floor"></b></span></div>
      <div class="row"><button class="btn" data-act="walk"></button><button class="btn" data-act="obstacle"></button></div>`,
  };
  const levels = () => `<span class="levels">${[1, 2, 3].map(l => `<button data-level="${l}" aria-pressed="${l === level}">L${l}</button>`).join('')}</span>`;
  let map = null;
  function build() {
    screen.innerHTML = shell[view]();
    screen.dataset.screen = view;
    const host = $('.phone-map', screen);
    map = host ? createMap(host, { label: 'Phone indoor map', onRoom: id => select(id) }) : null;
    $$('button', tabs).forEach(b => b.setAttribute('aria-current', b.dataset.view === view ? 'page' : 'false'));
    paint();
  }
  function crop(focus) {
    // Keep the map readable on a narrow screen by cropping around the walker.
    const x = Math.max(0, Math.min(1000 - 560, focus.x - 280));
    map.svg.setAttribute('viewBox', view === 'nav' ? `${x} 20 560 600` : '0 0 1000 640');
  }
  function paint() {
    if (!map) return;
    const at = plan ? pointAlong(plan, metres) : position;
    const remaining = plan ? { ...plan, points: [at, ...plan.points.slice(at.index)] } : null;
    if (remaining) remaining.path = [...plan.path.slice(at.index), `${Math.round(metres)}`];
    crop(at);
    map.render({ level: view === 'nav' ? at.level : level, route: view === 'nav' ? remaining : plan, visitor: at, dest: dest(), labels: view === 'map' });
    if (view !== 'nav') return;
    const left = plan ? Math.max(0, plan.distance - metres) : 0;
    const steps = plan ? directions({ ...plan, points: plan.points.slice(at.index - 1 < 0 ? 0 : at.index - 1), edges: plan.edges.slice(at.index - 1 < 0 ? 0 : at.index - 1) }, dest().name) : [];
    const arrived = plan && left < .5;
    const s = arrived ? { icon: 'flag', text: `You have arrived at ${dest().name}` } : steps[0] ?? { icon: 'ban', text: 'No route available. Please ask staff.' };
    const toTurn = plan && !arrived ? (() => { let d = -metres; for (let i = 0; i < at.index; i++) d += plan.edges[i].cost; let k = at.index; while (k < plan.edges.length && !plan.edges[k].vertical && sameDir(plan, at.index - 1, k)) d += plan.edges[k++].cost; return d; })() : 0;
    setHTML($('.instruction', screen), `${icon(s.icon, 30)}<span><b>${esc(s.text)}</b>${steps[1] && !arrived ? `<small>In ${Math.max(0, toTurn).toFixed(0)} m: ${esc(steps[1].text)}</small>` : ''}</span>`);
    $('.rerouting', screen).hidden = Date.now() - notice > 3500;
    $('.n-dist', screen).textContent = plan ? `${left.toFixed(0)} m` : '–';
    $('.n-time', screen).textContent = plan ? `${Math.ceil(left / 1.3)} s` : '–';
    $('.n-floor', screen).textContent = `L${at.level}`;
    setHTML($('[data-act=walk]', screen), arrived ? 'Start over' : walking ? 'Pause' : 'Walk');
    setHTML($('[data-act=obstacle]', screen), sim.state.obstacle.phase === 'clear' ? 'Simulate obstacle' : 'Remove obstacle');
  }
  const sameDir = (r, i, k) => { const d = j => `${Math.sign(r.points[j + 1].x - r.points[j].x)},${Math.sign(r.points[j + 1].y - r.points[j].y)}`; return d(Math.max(0, i)) === d(k); };

  function select(id) { sim.mutate('destination', s => s.destination = id); level = sim.room(id).level; view = 'map'; walking = false; replan(); build(); }
  function start() { view = 'nav'; walking = !reduced; replan(); build(); }
  root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.view) { view = d.view; walking = false; level = position.level; if (view === 'map') level = dest().level; if (view === 'nav') replan(); build(); }
    if (d.dest) select(d.dest);
    if (d.level) { level = +d.level; build(); }
    if ('cat' in d) { category = category === d.cat ? '' : d.cat; query = ''; build(); }
    if (d.q) { const a = ask(d.q, from); if (a.top) select(a.top.room.id); }
    if (d.act === 'start') start();
    if (d.act === 'walk') { if (plan && plan.distance - metres < .5) { from = sim.state.start; position = sim.graph.nodes.get(from); replan(); walking = true; } else walking = !walking; if (reduced && plan) { metres = Math.min(plan.distance, metres + 10); walking = false; } paint(); }
    if (d.act === 'obstacle') { sim.state.obstacle.phase === 'clear' ? sim.placeObstacle() : sim.removeObstacle(); paint(); }
  });
  root.addEventListener('submit', e => { e.preventDefault(); query = e.target.q.value; category = ''; build(); });
  root.addEventListener('change', e => { if (e.target.name === 'wheel') sim.mutate('access', s => s.accessible = e.target.checked); });
  window.addEventListener('phone:navigate', () => { level = dest().level; view = 'map'; replan(); build(); });

  let lastT = 0;
  setInterval(() => {
    const now = performance.now(), dt = Math.min(.3, (now - lastT) / 1000); lastT = now;
    if (!visible || view !== 'nav') return;
    if (walking && plan) {
      metres = Math.min(plan.distance, metres + dt * 4);       // demo speed, faster than real walking
      if (metres >= plan.distance) walking = false;
    }
    paint();
  }, 100);
  onVisible(root, v => visible = v);
  sim.subscribe(r => {
    if (r === 'tick') return;
    if (r === 'reset') { from = sim.state.start; position = sim.graph.nodes.get(from); plan = null; walking = false; metres = 0; view = 'home'; query = category = ''; }
    if (['obstacle', 'block', 'map', 'access', 'destination'].includes(r) && plan) {
      // Re-plan from where the walker is now (the last node passed).
      const at = pointAlong(plan, metres);
      const prev = plan.points[Math.max(0, at.index - 1)], next = plan.points[at.index];
      const nearest = Math.hypot(at.x - prev.x, at.y - prev.y) <= Math.hypot(at.x - next.x, at.y - next.y) ? prev : next;
      const fresh = sim.route(nearest.id);
      if (r !== 'destination') { from = nearest.id; position = nearest; }
      const old = plan.path.slice(at.index).join();
      if (fresh && view === 'nav' && !fresh.path.join().endsWith(old) && ['obstacle', 'block'].includes(r)) notice = Date.now();
      if (!fresh || view !== 'nav' || !fresh.path.join().endsWith(old) || r === 'destination') { plan = r === 'destination' ? sim.route(from) : fresh; metres = 0; }
    } else replan();
    if (view === 'nav' && r !== 'destination') paint(); else build();
  });
}
