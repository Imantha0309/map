import { $, $$, setHTML, onVisible, reduced, toast } from '../ui/dom.js';
import { createMap, pointAlong } from '../ui/mapView.js';
import { sim } from '../core/sim.js';
import { nodeId, findRoute, segmentLabel } from '../core/graph.js';

export const METHODS = {
  fused: { label: 'Combined', noise: 7, radius: 22, conf: 92, every: 1, note: 'Blends Bluetooth, Wi-Fi and motion data.' },
  ble: { label: 'BLE beacons', noise: 14, radius: 32, conf: 85, every: 1, note: 'Signal strength from nearby beacons.' },
  wifi: { label: 'Wi-Fi', noise: 34, radius: 66, conf: 68, every: 3, note: 'Coarser, using existing access points.' },
  qr: { label: 'QR check-in', noise: 0, radius: 9, conf: 99, every: 0, note: 'Exact at the moment of scanning, then goes stale.' },
  motion: { label: 'Motion sensors', noise: 4, radius: 14, conf: 90, every: 1, note: 'Step counting that drifts until corrected.' },
};

export function initPositioning() {
  const root = $('#positioning'), map = createMap($('.pos-map', root), { label: 'Simulated visitor position' });
  let method = 'fused', level = 1, follow = true, visible = false, paused = false;
  let metres = 0, tour = null, est = { x: 62, y: 325, level: 1 }, history = [], updated = Date.now(), age = 0, drift = 0, count = 0;

  // A loop that visits all three floors, built from real A* legs.
  const stops = [sim.state.start, nodeId(1, 845, 325), nodeId(2, 155, 325), nodeId(3, 845, 475), sim.state.start];
  const buildTour = () => {
    const legs = stops.slice(1).map((to, i) => findRoute(sim.graph, stops[i], to, { blocked: sim.blocked() })).filter(Boolean);
    const points = [], edges = [];
    legs.forEach((l, i) => { points.push(...(i ? l.points.slice(1) : l.points)); edges.push(...l.edges); });
    return { points, edges, length: edges.reduce((s, e) => s + e.cost, 0) };
  };
  tour = buildTour();

  function update() {
    const m = METHODS[method], truth = pointAlong(tour, metres);
    count++;
    if (method === 'motion') drift = Math.min(drift + 1.4, 45); else drift = 0;
    const fix = m.every ? count % m.every === 0 : false;
    const beacons = sim.state.beacons.filter(b => b.level === truth.level && b.on);
    const near = beacons.some(b => Math.hypot(b.x - truth.x, b.y - truth.y) < 210);
    if (fix) {
      const jitter = () => (Math.random() - .5) * 2 * (m.noise + (near || !['ble', 'fused'].includes(method) ? 0 : 20));
      est = { x: truth.x + jitter() + drift, y: truth.y + jitter() * .5, level: truth.level };
      history.push({ ...est }); if (history.length > 22) history.shift();
      updated = Date.now();
      if (follow && level !== est.level) { toast(`Floor change detected: now on Level ${est.level}`); level = est.level; }
    }
    age = (Date.now() - updated) / 1000;
  }

  function draw() {
    const m = METHODS[method], truth = pointAlong(tour, metres);
    let conf = m.conf, radius = m.radius;
    if (method === 'qr') { conf = Math.max(20, 99 - age * 4); radius = 9 + age * 10; }
    if (method === 'motion') { conf = Math.max(45, 90 - drift); radius = 14 + drift; }
    const near = sim.state.beacons.filter(b => b.level === est.level && b.on && Math.hypot(b.x - est.x, b.y - est.y) < 210);
    if (['ble', 'fused'].includes(method) && !near.length) { conf -= 30; radius += 40; }
    conf = Math.round(conf + (reduced ? 0 : Math.sin(metres) * 1.4));
    map.render({ level, visitor: est, uncertainty: radius, trail: history, labels: true,
      beacons: ['ble', 'fused'].includes(method) ? sim.state.beacons.map(b => ({ ...b, near: near.some(n => n.id === b.id) })) : null,
      extra: method === 'qr' ? sim.state.qr.filter(q => q.level === level).map(q => `<g class="qr" transform="translate(${q.x - 9} ${q.y - 9})"><rect width="18" height="18"/><path d="M3 3h5v5H3zM10 3h5v5h-5zM3 10h5v5H3zM11 11h3v3h-3z"/></g>`).join('') : '' });
    const e = tour.edges[Math.max(0, truth.index - 1)];
    $('.pos-where', root).textContent = `Level ${est.level}, ${segmentLabel(e.segment).split(',')[0]}`;
    $('.pos-conf', root).textContent = `${conf}%`;
    $('.pos-meter i', root).style.width = `${conf}%`;
    $('.pos-age', root).textContent = age < 1 ? 'just now' : `${age.toFixed(0)} s ago`;
    $('.pos-radius', root).textContent = `±${(radius / 10).toFixed(1)} m`;
    $('.pos-note', root).textContent = m.note + (near.length || !['ble', 'fused'].includes(method) ? '' : ' No beacon in range, so confidence drops.');
    setHTML($('.pos-history', root), history.slice(-4).reverse().map(p => `<li>Level ${p.level} at (${(p.x / 10).toFixed(1)}, ${(p.y / 10).toFixed(1)}) m</li>`).join(''));
    $$('[data-level]', root).forEach(b => b.setAttribute('aria-pressed', +b.dataset.level === level));
    $$('[data-method]', root).forEach(b => b.setAttribute('aria-pressed', b.dataset.method === method));
  }

  $('.methods', root).innerHTML = Object.entries(METHODS).map(([k, m]) => `<button class="chip" data-method="${k}">${m.label}</button>`).join('');
  root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.method) { method = b.dataset.method; drift = 0; const t = pointAlong(tour, metres); est = { x: t.x, y: t.y, level: t.level }; updated = Date.now(); age = 0; }
    if (b.dataset.level) { level = +b.dataset.level; follow = false; }
    if (b.dataset.act === 'follow') { follow = true; level = est.level; }
    if (b.dataset.act === 'pause') { paused = !paused; b.textContent = paused ? 'Resume walking' : 'Pause walking'; }
    if (b.dataset.act === 'scan') { const t = pointAlong(tour, metres); method = 'qr'; est = { x: t.x, y: t.y, level: t.level }; level = t.level; updated = Date.now(); age = 0; toast('Simulated QR scan: position reset exactly.'); }
    draw();
  });
  onVisible(root, v => visible = v);
  let scrollMetres = null;
  setInterval(() => {
    if (!visible) return;
    if (!paused && !reduced) metres = (metres + 2.2) % tour.length;
    update(); draw();
  }, 700);
  sim.subscribe(r => { if (r === 'obstacle' || r === 'block' || r === 'map' || r === 'reset') { tour = buildTour(); metres = Math.min(metres, tour.length); } if (r !== 'tick') draw(); });
  return { scrub(p) { if (scrollMetres !== null && Math.abs(p - scrollMetres) < .02) return; scrollMetres = p; metres = p * tour.length * .6; update(); draw(); } };
}
