import { $, $$, esc, reduced, toast, setHTML, download } from '../ui/dom.js';
import { roomsMarkup, corridorsMarkup, polyline, levelRuns } from '../ui/mapView.js';
import { sim } from '../core/sim.js';

export const STAGES = ['Upload drawing', 'Show original', 'Analyse drawing', 'Identify walls', 'Detect doors', 'Identify corridors', 'Classify rooms', 'Find stairs and lifts', 'Build structured map', 'Admin review', 'Approve and publish'];

function drawingSVG() {
  const rooms = sim.state.rooms.filter(r => r.level === 1);
  const walls = rooms.map(r => {
    const horiz = [150, 200, 450, 500].includes(r.door.y);
    const gap = horiz ? `<path class="d-gap" d="M${r.door.x - 13},${r.door.y}h26"/><path class="d-arc" d="M${r.door.x - 13},${r.door.y}v-26a26,26 0 0 1 26,26"/>`
      : `<path class="d-gap" d="M${r.door.x},${r.door.y - 13}v26"/><path class="d-arc" d="M${r.door.x},${r.door.y - 13}h-26a26,26 0 0 0 26,26"/>`;
    let symbol = '';
    if (r.category === 'stairs') symbol = Array.from({ length: 8 }, (_, i) => `<path class="d-thin" d="M${r.x + 10},${r.y + 18 + i * 11}h${r.w - 20}"/>`).join('');
    if (r.category === 'elevator') symbol = `<path class="d-thin" d="M${r.x + 14},${r.y + 20}h52v60h-52zM${r.x + 14},${r.y + 20}l52,60M${r.x + 66},${r.y + 20}l-52,60"/>`;
    return `<rect class="d-wall" x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}"/><rect class="d-inner" x="${r.x + 4}" y="${r.y + 4}" width="${r.w - 8}" height="${r.h - 8}"/>${gap}${symbol}
      ${['stairs', 'elevator'].includes(r.category) ? '' : `<text class="d-code" x="${r.x + r.w / 2}" y="${r.y + r.h / 2}">U-${r.slot.toUpperCase()}</text><text class="d-area" x="${r.x + r.w / 2}" y="${r.y + r.h / 2 + 15}">${(r.w * r.h / 100).toFixed(0)} m²</text>`}`;
  }).join('');
  return `<svg viewBox="0 0 1000 680" class="drawing" role="img" aria-label="Sample architectural floor plan, level 1">
    <rect width="1000" height="680" fill="#e9edf2"/><rect class="d-wall" x="36" y="36" width="928" height="568"/><rect class="d-inner" x="40" y="40" width="920" height="560"/>${walls}
    <path class="d-thin" d="M40,20H960M40,12v16M960,12v16M20,40V600M12,40h16M12,600h16"/><text class="d-dim" x="500" y="16">92 000</text><text class="d-dim" x="16" y="320" transform="rotate(-90 16 320)">56 000</text>
    <path class="d-thin" d="M36,620H964V668H36zM640,620v48M820,620v48"/><text class="d-title" x="52" y="650">Meridian Mall (sample) — Level 1 general arrangement</text><text class="d-title" x="656" y="650">Scale 1:200</text><text class="d-title" x="836" y="650">Sheet A-101</text></svg>`;
}

export function initFloorplan() {
  const root = $('#floorplan');
  const original = $('.fp-original', root), generated = $('.fp-generated', root), list = $('.fp-steps', root), inspector = $('.fp-inspector', root);
  let stage = 1, timer = null, userDriven = false, selected = null, upload = null;
  const layers = { walls: true, doors: true, labels: true, paths: true };

  list.innerHTML = STAGES.map((s, i) => `<li><button data-stage="${i}">${s}</button></li>`).join('');
  const boxes = () => {
    const r1 = sim.state.rooms.filter(r => r.level === 1);
    const bb = (cls, x, y, w, h, label, i) => `<g class="bbox ${cls}" style="--i:${i}"><rect x="${x}" y="${y}" width="${w}" height="${h}"/>${label ? `<text x="${x + 3}" y="${y - 4}">${label}</text>` : ''}</g>`;
    if (stage === 3) return r1.map((r, i) => bb('wall', r.x, r.y, r.w, r.h, '', i)).join('') + bb('wall', 34, 34, 932, 572, 'exterior wall (simulated)', 0);
    if (stage === 4) return r1.map((r, i) => bb('door', r.door.x - 18, r.door.y - 18, 36, 36, i % 4 ? '' : 'door', i)).join('');
    if (stage === 5) return bb('corr', 130, 150, 740, 50, 'corridor A', 0) + bb('corr', 130, 300, 740, 50, 'corridor B', 3) + bb('corr', 130, 450, 740, 50, 'corridor C', 6);
    if (stage === 6) return r1.filter(r => !['stairs', 'elevator'].includes(r.category)).map((r, i) => bb('roombox', r.x + 6, r.y + 16, r.w - 12, r.h - 22, r.category, i)).join('');
    if (stage === 7) return r1.filter(r => ['stairs', 'elevator'].includes(r.category)).map((r, i) => bb(r.category, r.x, r.y + 14, r.w, r.h - 14, r.category, i * 4)).join('');
    return '';
  };

  function draw() {
    const show = { walls: stage >= 3 && layers.walls, doors: stage >= 4 && layers.doors, corr: stage >= 5, rooms: stage >= 6, vert: stage >= 7, labels: stage >= 6 && layers.labels, paths: stage >= 8 && layers.paths };
    const paths = sim.graph.edges.filter(e => !e.vertical && e.a.startsWith('1:')).map(e => { const a = sim.graph.nodes.get(e.a), b = sim.graph.nodes.get(e.b); return `<line class="navpath" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/>`; }).join('');
    generated.classList.toggle('nowalls', !show.walls); generated.classList.toggle('norooms', !show.rooms); generated.classList.toggle('novert', !show.vert);
    setHTML(generated, `<svg viewBox="0 0 1000 680" class="map" role="img" aria-label="Generated structured indoor map">
      ${stage < 3 ? `<text class="wait" x="500" y="330">${stage === 2 ? 'Analysing drawing…' : 'The structured map appears here'}</text>` : ''}
      ${show.walls ? '<rect class="shell" x="40" y="40" width="920" height="560"/>' : ''}
      ${show.corr ? corridorsMarkup() : ''}
      ${stage >= 3 ? roomsMarkup(1, sim.state.rooms, { labels: show.labels, doors: show.doors, selected }) : ''}
      ${show.paths ? paths : ''}
      ${stage === 10 ? '<g class="stamp"><rect x="380" y="618" width="240" height="44" rx="6"/><text x="500" y="646">Published, v' + sim.state.versions[0].v + '</text></g>' : ''}</svg>`);
    const src = upload?.url ? `<img src="${upload.url}" alt="Your uploaded drawing">` : drawingSVG();
    setHTML(original, `${stage < 1 ? '<div class="drop">Drop a PDF, PNG, JPG, DXF or CAD drawing here, or use the included sample.</div>' : src}
      ${stage >= 2 && stage <= 7 ? '<div class="scan"></div>' : ''}
      <svg class="detections" viewBox="0 0 1000 680" preserveAspectRatio="xMidYMid meet">${upload?.url ? '' : boxes()}</svg>`);
    $$('button', list).forEach((b, i) => { b.className = i < stage ? 'done' : i === stage ? 'now' : ''; b.setAttribute('aria-current', i === stage ? 'step' : 'false'); });
    $('.fp-status', root).textContent = `${STAGES[stage]}${upload ? ` · ${upload.name}` : ''}`;
    $('[data-act=approve]', root).disabled = stage < 9;
    drawInspector();
  }

  function drawInspector() {
    const r = selected && sim.room(selected);
    inspector.hidden = !r;
    if (!r) { inspector._id = null; return; }
    if (inspector._id === r.id) return;
    inspector._id = r.id;
    inspector.innerHTML = `<form><h4>Edit detected element</h4>
      <label>Name<input name="name" value="${esc(r.name)}" required maxlength="24"></label>
      <label>Type<select name="category">${['shopping', 'restaurant', 'cafe', 'restroom', 'service', 'health', 'entertainment', 'stairs', 'elevator'].map(c => `<option ${c === r.category ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
      <label class="check"><input type="checkbox" name="door" ${r.doorOpen ? 'checked' : ''}> Door is passable</label>
      <div class="row"><button class="btn primary">Save edit</button><button type="button" class="btn" data-close>Close</button></div></form>`;
  }
  inspector.addEventListener('submit', e => {
    e.preventDefault(); const f = new FormData(e.target), name = f.get('name').trim(); if (!name) return;
    sim.edit(`Edited ${name} on Level 1`, () => Object.assign(sim.room(selected), { name, category: f.get('category'), doorOpen: f.has('door') }));
    selected = null; draw(); toast('Edit saved as a draft. Approve to publish it.');
  });
  inspector.addEventListener('click', e => { if (e.target.matches('[data-close]')) { selected = null; draw(); } });
  generated.addEventListener('click', e => {
    const hit = e.target.closest('[data-room]'); if (!hit) return;
    if (stage < 9) return toast('Run the reconstruction first, then edit during review.');
    userDriven = true; selected = hit.dataset.room; draw();
  });

  const stop = () => { clearInterval(timer); timer = null; };
  const go = s => { stage = Math.max(0, Math.min(10, s)); draw(); };
  const run = () => { stop(); userDriven = true; selected = null; go(2); if (reduced) return go(9);
    timer = setInterval(() => { go(stage + 1); if (stage >= 9) { stop(); toast('Reconstruction ready for review. Click any room to edit it.'); } }, 1100); };
  const load = () => { stop(); userDriven = true; go(1); };

  $('.fp-file', root).addEventListener('change', e => {
    const file = e.target.files[0]; if (!file) return;
    if (upload?.url) URL.revokeObjectURL(upload.url);
    upload = { name: file.name, url: /^image\/(png|jpe?g)$/.test(file.type) ? URL.createObjectURL(file) : null };
    toast('File loaded locally. This demo does not analyse it: results come from the sample building.');
    load();
  });
  list.addEventListener('click', e => { const b = e.target.closest('[data-stage]'); if (b) { stop(); userDriven = true; go(+b.dataset.stage); } });
  root.addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const act = b.dataset.act;
    if (act === 'sample') { upload = null; load(); }
    if (act === 'run') run();
    if (act in layers) { layers[act] = !layers[act]; b.setAttribute('aria-pressed', layers[act]); userDriven = true; if (stage < 8) { stop(); go(9); } else draw(); }
    if (act === 'view') { const views = ['both', 'original', 'generated'], stageEl = $('.fp-compare', root); const next = views[(views.indexOf(stageEl.dataset.view) + 1) % 3]; stageEl.dataset.view = next; b.lastChild.textContent = { both: 'Showing both', original: 'Showing original', generated: 'Showing generated' }[next]; }
    if (act === 'edit') { stop(); userDriven = true; if (stage < 9) stage = 9; selected = selected ?? 'L1-t1'; draw(); }
    if (act === 'approve') { sim.publish('Reviewed Level 1 reconstruction approved'); go(10); toast(`Map version ${sim.state.versions[0].v} published to all interfaces.`); }
    if (act === 'export') download('meridian-level1.json', JSON.stringify({ level: 1, rooms: sim.state.rooms.filter(r => r.level === 1), graph: sim.graph.edges.filter(x => x.a.startsWith('1:')) }, null, 2));
  });
  sim.subscribe(r => { if (['init', 'map', 'reset'].includes(r)) { inspector._id = null; draw(); } });

  return { scrub(p) { if (!userDriven) go(1 + Math.round(p * 8)); }, upload: () => { $('.fp-file', root).click(); } };
}
