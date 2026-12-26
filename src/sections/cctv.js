import { $, $$, setHTML, onVisible, reduced, toast, icon } from '../ui/dom.js';
import { createMap } from '../ui/mapView.js';
import { sim, VERIFY_SECONDS } from '../core/sim.js';
import { homography, project } from '../core/homography.js';
import { BOX_POS } from '../data/building.js';

const W = 640, H = 360;
// Image corners matching each camera's map quad: far-left, far-right, near-right, near-left.
const IMG = [[232, 96], [408, 96], [600, 350], [40, 350]];
// quad order in data: [far?, ...]; each entry maps to IMG order below.
const ORDER = { 'CAM-01': [3, 2, 1, 0], 'CAM-02': [3, 2, 1, 0], 'CAM-03': [3, 2, 1, 0], 'CAM-04': [3, 2, 1, 0] };
const WALKERS = { 'CAM-01': [[12, .3, 0]], 'CAM-02': [[21, .55, .2], [34, .25, .7]], 'CAM-03': [[41, .65, .4]], 'CAM-04': [[57, .4, .8]] };

export function calibration(cam) {
  const map = ORDER[cam.id].map(i => cam.quad[i]);
  return { toMap: homography(IMG, map), toImg: homography(map, IMG), map };
}

/** Floor point at fraction u along the view (0 far, 1 near) and v across. */
const floor = (cal, u, v) => {
  const [fl, fr, nr, nl] = cal.map, mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  return mix(mix(fl, fr, v), mix(nl, nr, v), u);
};

function detections(cam, cal, time) {
  const list = WALKERS[cam.id].map(([id, lane, offset]) => {
    const u = (Math.sin((time / 9 + offset) * Math.PI * 2 - Math.PI / 2) + 1) / 2 * .85 + .08;
    return { id, label: 'person', foot: floor(cal, u, lane), conf: .91 + Math.sin(time * 3 + id) * .03, moving: true };
  });
  if (cam.id === 'CAM-01' && sim.state.obstacle.phase !== 'clear') list.push({ id: 88, label: 'box', foot: [BOX_POS.x, BOX_POS.y], conf: .87 + Math.sin(time * 5) * .015 });
  if (cam.id === 'CAM-01' && sim.state.change) list.push({ id: 90, label: 'kiosk', foot: floor(cal, .25, .12), conf: .82, permanent: true });
  return list;
}

function paint(ctx, cam, time, overlays) {
  const cal = calibration(cam), P = p => project(cal.toImg, p);
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#171d29'); g.addColorStop(1, '#252c39');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const poly = (pts, fill, stroke) => { ctx.beginPath(); pts.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](...p)); ctx.closePath(); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.stroke(); } };
  ctx.lineWidth = 1;
  // floor tiles and side walls
  const quad = [[0, 0], [0, 1], [1, 1], [1, 0]].map(([u, v]) => P(floor(cal, u, v)));
  poly(quad, '#39414f');
  for (let i = 0; i <= 14; i++) poly([P(floor(cal, i / 14, 0)), P(floor(cal, i / 14, 1))], null, '#4a5364');
  for (let i = 0; i <= 4; i++) poly([P(floor(cal, 0, i / 4)), P(floor(cal, 1, i / 4))], null, '#4a5364');
  for (const [v, side] of [[0, 0], [1, W]]) {
    const far = P(floor(cal, 0, v)), near = P(floor(cal, 1, v));
    poly([far, near, [side, 40], [far[0], 30]], '#1d2431', '#333c4d');
    for (let i = 1; i < 4; i++) { const a = P(floor(cal, i / 4, v)), b = P(floor(cal, i / 4 + .12, v)), h = 40 + i * 32; poly([a, b, [b[0], b[1] - h], [a[0], a[1] - h * .9]], '#2a3a55'); }
  }
  if (cam.covered) {
    ctx.fillStyle = 'rgba(6,8,12,.96)'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#ff5c6c'; ctx.font = '600 20px "Archivo Variable",sans-serif'; ctx.textAlign = 'center'; ctx.fillText('Camera view obstructed (simulated)', W / 2, H / 2);
    ctx.font = '14px "Archivo Variable",sans-serif'; ctx.fillStyle = '#93a1bc'; ctx.fillText('Last known corridor state is kept until the view returns', W / 2, H / 2 + 26); ctx.textAlign = 'left'; return [];
  }
  if (overlays.walkable) { ctx.setLineDash([7, 5]); poly(quad, 'rgba(69,224,160,.10)', '#45e0a0'); ctx.setLineDash([]); }
  const dets = detections(cam, cal, time).map(d => {
    const [x, y] = P(d.foot), scale = .25 + Math.max(0, y - 96) / 254 * .85;
    let box;
    if (d.label === 'person') {
      const h = 165 * scale, w = 56 * scale, step = Math.sin(time * 6 + d.id) * 9 * scale;
      ctx.strokeStyle = '#c3cbda'; ctx.lineCap = 'round'; ctx.lineWidth = 9 * scale;
      ctx.beginPath(); ctx.moveTo(x, y - h * .45); ctx.lineTo(x - step - 5 * scale, y); ctx.moveTo(x, y - h * .45); ctx.lineTo(x + step + 5 * scale, y); ctx.stroke();
      ctx.lineWidth = 24 * scale; ctx.beginPath(); ctx.moveTo(x, y - h * .72); ctx.lineTo(x, y - h * .48); ctx.stroke();
      ctx.fillStyle = '#c3cbda'; ctx.beginPath(); ctx.arc(x, y - h * .9, 11 * scale, 0, 7); ctx.fill(); ctx.lineWidth = 1;
      box = [x - w / 2, y - h - 2, w, h + 6];
    } else {
      const s = (d.label === 'kiosk' ? 90 : 74) * scale, tall = d.label === 'kiosk' ? 1.5 : .8, dp = s * .3, top = y - s * tall;
      const colors = d.label === 'kiosk' ? ['#4b5f8f', '#6a80b5', '#3a4a70'] : ['#a87c4f', '#c99c68', '#85603b'];
      poly([[x - s / 2, y], [x + s / 2, y], [x + s / 2, top], [x - s / 2, top]], colors[0]);
      poly([[x - s / 2, top], [x + s / 2, top], [x + s / 2 + dp, top - dp], [x - s / 2 + dp, top - dp]], colors[1]);
      poly([[x + s / 2, y], [x + s / 2 + dp, y - dp], [x + s / 2 + dp, top - dp], [x + s / 2, top]], colors[2]);
      box = [x - s / 2 - 4, top - dp - 4, s + dp + 8, s * tall + dp + 8];
    }
    return { ...d, box, image: [x, y], mapped: project(cal.toMap, [x, y]) };
  });
  if (overlays.boxes) for (const d of dets) {
    const phase = sim.state.obstacle.phase, color = d.label === 'person' ? '#35d6f5' : d.permanent ? '#9b87f5' : phase === 'blocked' ? '#ff5c6c' : '#ff9f43';
    ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.strokeRect(...d.box);
    const text = `${d.label} #${d.id}  ${(d.conf * 100).toFixed(0)}%`;
    ctx.font = '600 13px "Archivo Variable",sans-serif'; const tw = ctx.measureText(text).width + 10;
    ctx.fillStyle = color; ctx.fillRect(d.box[0] - 1, d.box[1] - 19, tw, 19); ctx.fillStyle = '#080b12'; ctx.fillText(text, d.box[0] + 4, d.box[1] - 5);
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(d.image[0], d.image[1], 4, 0, 7); ctx.fill();
  }
  ctx.fillStyle = 'rgba(4,6,10,.75)'; ctx.fillRect(0, H - 26, W, 26);
  ctx.fillStyle = '#dbe3f2'; ctx.font = '12px "Archivo Variable",sans-serif';
  ctx.fillText(`${cam.id} ${cam.name}   Simulated footage, not a live stream   Confidence values are illustrative`, 10, H - 9);
  return dets;
}

export function initCCTV() {
  const root = $('#cctv'), canvas = $('canvas', root), ctx = canvas.getContext('2d'), thumbs = $('.cam-list', root), mapHost = $('.cctv-map', root);
  const link = $('.link-layer', root), stageEl = $('.cctv-stage', root);
  const map = createMap(mapHost, { label: 'Floor plan showing camera coverage and mapped detections' });
  const overlays = { boxes: true, walkable: true, coverage: true };
  let selected = 'CAM-01', visible = false, time = 0, last = 0;
  const cam = () => sim.state.cameras.find(c => c.id === selected);

  thumbs.innerHTML = sim.state.cameras.map(c => `<button data-cam="${c.id}"><canvas width="160" height="90"></canvas><span>${c.id.replace('CAM-', 'Camera ')}<b>${c.name}</b></span></button>`).join('');
  const thumbCtx = $$('canvas', thumbs).map(c => c.getContext('2d'));

  function frame(now) {
    requestAnimationFrame(frame);
    if (!visible || now - last < 50) return;
    last = now; if (!reduced) time = now / 1000;
    const c = cam(), dets = paint(ctx, c, time, overlays);
    sim.state.cameras.forEach((k, i) => { const t = thumbCtx[i]; t.save(); t.scale(.25, .25); paint(t, k, time, { boxes: true }); t.restore(); });
    const marks = dets.map(d => `<circle class="mapped ${d.label}" cx="${d.mapped[0]}" cy="${d.mapped[1]}" r="7"/><text class="coord" x="${d.mapped[0]}" y="${d.mapped[1] + (d.label === 'box' ? 30 : -12)}">${d.label} #${d.id}${d.label === 'person' ? '' : ` (${(d.mapped[0] / 10).toFixed(1)}, ${(d.mapped[1] / 10).toFixed(1)}) m`}</text>`).join('');
    map.render({ level: c.level, cameras: overlays.coverage ? c.id : null, labels: false, box: false, extra: marks });
    drawLinks(c);
  }
  function drawLinks(c) {
    if (!overlays.coverage) return setHTML(link, '');
    const host = stageEl.getBoundingClientRect(), v = canvas.getBoundingClientRect(), m = map.svg.getScreenCTM();
    if (!m || getComputedStyle(link).display === 'none') return;
    const cal = calibration(c);
    const paths = [0, 1, 2, 3].map(i => {
      const a = [v.left - host.left + IMG[i][0] / W * v.width, v.top - host.top + IMG[i][1] / H * v.height];
      const [mx, my] = cal.map[i], b = [mx * m.a + m.e - host.left, my * m.d + m.f - host.top];
      return `<path d="M${a[0]},${a[1]}C${(a[0] + b[0]) / 2},${a[1]} ${(a[0] + b[0]) / 2},${b[1]} ${b[0]},${b[1]}"/><circle cx="${a[0]}" cy="${a[1]}" r="3"/><circle cx="${b[0]}" cy="${b[1]}" r="3"/>`;
    }).join('');
    setHTML(link, paths);
  }

  function status() {
    const o = sim.state.obstacle, c = cam(), sees = sim.state.cameras[0].online && !sim.state.cameras[0].covered;
    const step = o.phase === 'blocked' ? 3 : o.phase === 'verifying' && sees ? 1 : 0;
    $$('.verify li', root).forEach((li, i) => li.className = o.phase === 'blocked' ? 'done' : i < step ? 'done' : i === step && o.phase !== 'clear' && sees ? 'now' : '');
    $('.verify-bar i', root).style.width = `${o.phase === 'blocked' ? 100 : o.t / VERIFY_SECONDS * 100}%`;
    $('.verify-text', root).textContent = o.phase === 'blocked' ? 'Persistent obstruction: Corridor B east is removed from the route graph.'
      : o.phase === 'verifying' ? (sees ? `Object is stationary. Verifying: ${o.t.toFixed(1)} of ${VERIFY_SECONDS} s` : 'A box is in the corridor, but Camera 01 cannot see it.')
      : 'Path open. Moving people never close a corridor.';
    $$('.kind', root).forEach(el => el.classList.toggle('active', el.dataset.kind === 'movement' ? o.phase === 'clear' && !sim.state.change : el.dataset.kind === 'temp' ? o.phase !== 'clear' : sim.state.change));
    $('[data-act=box]', root).innerHTML = icon(o.phase === 'clear' ? 'package' : 'package-x') + (o.phase === 'clear' ? 'Place box in corridor' : 'Remove box');
    $('[data-act=cover]', root).innerHTML = icon(c.covered ? 'eye' : 'eye-off') + (c.covered ? 'Uncover camera' : 'Cover this camera');
    $('[data-act=change]', root).setAttribute('aria-pressed', sim.state.change);
    $('.cam-meta', root).innerHTML = `<dt>Position</dt><dd>${(c.pos[0] / 10).toFixed(1)}, ${(c.pos[1] / 10).toFixed(1)} m, Level ${c.level}</dd><dt>Mapped corridor</dt><dd>${c.covers}</dd><dt>Status</dt><dd class="${c.online && !c.covered ? 'ok' : 'bad'}">${!c.online ? 'Offline' : c.covered ? 'View obstructed' : 'Online (simulated)'}</dd>`;
    $$('button', thumbs).forEach(b => b.setAttribute('aria-pressed', b.dataset.cam === selected));
  }

  thumbs.addEventListener('click', e => { const b = e.target.closest('[data-cam]'); if (b) { selected = b.dataset.cam; status(); last = 0; } });
  root.addEventListener('change', e => { if (e.target.dataset.overlay) overlays[e.target.dataset.overlay] = e.target.checked; });
  root.addEventListener('click', e => {
    const act = e.target.closest('[data-act]')?.dataset.act; if (!act) return;
    if (act === 'box') { if (sim.state.obstacle.phase === 'clear') { selected = 'CAM-01'; sim.placeObstacle(); } else sim.removeObstacle(); }
    if (act === 'cover') sim.mutate('camera', () => { const c = cam(); c.covered = !c.covered; sim.log(c.covered ? 'alert' : 'info', `${c.id}: ${c.covered ? 'lens obstruction detected (simulated). Maintenance alert raised.' : 'view restored.'}`); });
    if (act === 'change') sim.mutate('change', s => {
      s.change = !s.change; selected = 'CAM-01';
      s.suggestions = s.change ? [{ text: 'New fixed structure (kiosk) seen by CAM-01 in Corridor B across several simulated days', status: 'pending' }] : [];
      sim.log('map', s.change ? 'Possible permanent layout change suggested for admin review. Map not changed automatically.' : 'Simulated layout change removed.');
      if (s.change) toast('Sent to the admin dashboard for review. The map is not changed automatically.');
    });
  });
  onVisible(stageEl, v => visible = v);
  requestAnimationFrame(frame);
  sim.subscribe(status);
}
