import { $, $$, esc, icon, setHTML, reduced, onVisible } from '../ui/dom.js';
import { createMap, pointAlong } from '../ui/mapView.js';
import { sim } from '../core/sim.js';
import { directions, nodeId } from '../core/graph.js';

// [title, focus panels, obstacle phase, walker progress 0..1 (before reroute) or after]
const STEPS = [
  ['The admin has uploaded the building floor plan', ['admin'], 'clear'],
  ['AI reconstruction finds walls, rooms, doors and corridors (simulated)', ['admin', 'map'], 'clear'],
  ['The admin checks the result and publishes the map', ['admin', 'map'], 'clear'],
  ['A visitor enters and opens the mobile app', ['phone'], 'clear'],
  ['Indoor positioning finds their approximate location (simulated)', ['phone', 'map'], 'clear'],
  ['They ask: “Find the nearest restaurant.”', ['phone'], 'clear'],
  ['The language model reads the intent (simulated)', ['phone'], 'clear'],
  ['Search matches restaurants from the facility database', ['phone', 'map'], 'clear'],
  ['A* calculates the route', ['map', 'phone'], 'clear'],
  ['The visitor starts walking', ['map', 'phone'], 'clear'],
  ['A box blocks the corridor ahead', ['cctv', 'map'], 'verifying'],
  ['AI confirms the box has stayed put (simulated)', ['cctv'], 'verifying'],
  ['Camera calibration places it in Corridor B', ['cctv', 'map'], 'verifying'],
  ['The navigation graph closes that segment for now', ['admin', 'map'], 'blocked'],
  ['A* finds another way, through Corridor C', ['map'], 'blocked'],
  ['The phone receives the updated route', ['phone', 'map'], 'blocked'],
  ['The visitor reaches the restaurant', ['phone', 'map', 'admin', 'cctv'], 'blocked'],
];

export function initStory() {
  const root = $('#story'), map = createMap($('.s-map', root), { label: 'Walkthrough map' });
  let step = 0, playing = null, active = false;
  const split = nodeId(1, 500, 325);
  $('.s-ticks', root).innerHTML = STEPS.map((s, i) => `<button aria-label="Step ${i + 1}: ${esc(s[0])}" data-step="${i}"></button>`).join('');

  function draw() {
    const [title, focus, phase] = STEPS[step];
    const start = sim.state.start, goal = 'L1-e2';
    const original = sim.route(start, goal, { blocked: new Set(), accessible: false });
    const rerouted = sim.route(split, goal, { blocked: new Set(['L1-B2']), accessible: false });
    const route = step >= 14 ? rerouted : step >= 8 ? original : null;
    let at = sim.graph.nodes.get(start);
    if (step >= 9) at = pointAlong(original, step === 9 ? 18 : 43.8);       // stops at the centre junction
    if (step === 15) at = pointAlong(rerouted, 22);
    if (step === 16) at = pointAlong(rerouted, rerouted.distance);
    $('.s-count', root).textContent = `Step ${step + 1} of ${STEPS.length}`;
    $('.s-title', root).textContent = title;
    $$('.s-panel', root).forEach(p => p.classList.toggle('focus', focus.includes(p.dataset.panel)));
    $$('[data-step]', root).forEach((b, i) => b.className = i < step ? 'done' : i === step ? 'now' : '');

    map.render({ level: 1, route: step === 0 ? null : route, ghost: step >= 14 ? original : null, visitor: step >= 4 ? at : null,
      uncertainty: step === 4 ? 45 : 0, dest: step >= 7 ? sim.room(goal) : null, box: step >= 10, labels: step >= 1, cameras: step >= 10 && step <= 12 ? 'CAM-01' : null });
    $('.s-map', root).classList.toggle('blueprint', step === 0);

    // Admin panel
    const rows = [['Floor plan', step >= 0 ? 'Uploaded' : ''], ['Reconstruction', step >= 1 ? 'Complete' : 'Waiting'], ['Map', step >= 2 ? `Published v${sim.state.versions[0].v}` : 'Draft'],
      ['Corridor B east', step >= 13 ? '<span class="bad">Temporarily blocked</span>' : step >= 2 ? 'Open' : 'Not published'], ['Alerts', step >= 13 ? '<span class="bad">1 obstruction</span>' : '0']];
    setHTML($('.s-admin', root), rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join(''));

    // CCTV panel
    const seen = step >= 10;
    setHTML($('.s-cctv', root), `<svg viewBox="0 0 320 180" role="img" aria-label="Simulated camera view">
      <rect width="320" height="180" fill="#171d29"/><path d="M122,55H198L300,180H20Z" fill="#39414f"/><path d="M122,55L20,180M198,55L300,180M140,55L100,180M180,55L220,180M106,75H214M80,108H240M45,150H275" stroke="#4a5364" fill="none"/>
      ${seen ? `<g><rect x="139" y="108" width="38" height="30" fill="#a87c4f"/><path d="M139,108l9,-9h38l-9,9z" fill="#c99c68"/><path d="M177,108l9,-9v30l-9,9z" fill="#85603b"/>
        <rect class="det ${step >= 13 ? 'confirmed' : ''}" x="134" y="95" width="57" height="48"/><text x="134" y="90">box #88  ${step >= 11 ? 'persistent' : 'verifying'}</text></g>` : '<g class="ped"><circle cx="160" cy="78" r="6"/><path d="M160,86v24M160,110l-7,18M160,110l7,18"/></g><rect class="det person" x="146" y="68" width="28" height="64"/><text x="146" y="63">person #12</text>'}
      <text x="8" y="172" class="tag">Simulated footage, CAM-01</text></svg>
      ${step === 12 ? '<p>Image point → floor point (67.2, 32.5) m → Corridor B east</p>' : ''}`);

    // Phone panel
    const bubble = (t, cls) => `<p class="msg ${cls}">${t}</p>`;
    let phone = '';
    if (step < 3) phone = '<p class="muted center">App not opened yet</p>';
    else if (step === 3) phone = `<div class="searchbar">${icon('search')}Search Meridian Mall</div><p class="muted">Ground floor</p>`;
    else if (step === 4) phone = `<div class="instruction">${icon('locate-fixed', 26)}<span><b>You are near the entrance</b><small>Level 1, confidence 92% (simulated)</small></span></div>`;
    else if (step <= 7) phone = bubble('Find the nearest restaurant.', 'user') + (step >= 6 ? bubble('Intent: find a restaurant, nearest first', 'bot') : '') + (step >= 7 ? bubble(`${sim.room(goal).name}, Level 1. Also Noodle House, Level 2.`, 'bot') : '');
    else {
      const list = directions(route, sim.room(goal).name);
      const s = step === 16 ? { icon: 'flag', text: 'You have arrived' } : step === 9 ? { icon: 'arrow-up', text: 'Continue east along Corridor B' } : step >= 10 && step < 14 ? { icon: 'arrow-up', text: 'Continue east' } : list[0];
      phone = (step === 14 || step === 13 ? `<div class="rerouting">${icon('triangle-alert', 20)}<span><b>Path blocked ahead.</b> Finding another route…</span></div>` : '')
        + `<div class="instruction">${icon(s.icon, 26)}<span><b>${esc(s.text)}</b><small>${step === 16 ? sim.room(goal).name : `${route.distance.toFixed(0)} m route`}</small></span></div>`
        + `<ol>${list.slice(1, 4).map(x => `<li>${esc(x.text)}</li>`).join('')}</ol>`;
    }
    setHTML($('.s-phone', root), phone);
  }
  function go(i, fromScroll) {
    i = Math.max(0, Math.min(STEPS.length - 1, i));
    if (i === step && fromScroll) return;
    step = i;
    // The walkthrough drives the same controller as every other panel.
    if (active || !fromScroll) sim.forceObstacle(STEPS[i][2]);
    draw();
  }
  const stop = () => { clearInterval(playing); playing = null; setHTML($('[data-act=play]', root), `${icon('play')}Play walkthrough`); };
  root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    active = true;
    if (b.dataset.step) { stop(); go(+b.dataset.step); }
    if (b.dataset.act === 'prev') { stop(); go(step - 1); }
    if (b.dataset.act === 'next') { stop(); go(step + 1); }
    if (b.dataset.act === 'play') {
      if (playing) return stop();
      if (step === STEPS.length - 1) go(0);
      setHTML(b, `${icon('pause')}Pause`);
      playing = setInterval(() => step === STEPS.length - 1 ? stop() : go(step + 1), 2600);
    }
  });
  onVisible(root, v => { if (!v) stop(); });
  sim.subscribe(r => { if (r !== 'tick') draw(); });
  stop();
  return {
    scrub(p) { if (!playing) { active = true; go(Math.floor(p * STEPS.length * .999), true); sim.forceObstacle(STEPS[step][2]); } },
    leave(back) { stop(); if (back && active) sim.forceObstacle('clear'); active = false; },
  };
}
