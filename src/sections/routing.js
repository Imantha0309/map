import { $, $$, esc, toast, setHTML, icon } from '../ui/dom.js';
import { createMap } from '../ui/mapView.js';
import { sim, BOX_SEGMENT } from '../core/sim.js';
import { segmentLabel, directions } from '../core/graph.js';

export function destinationOptions() {
  return [1, 2, 3].map(l => `<optgroup label="Level ${l}">${sim.state.rooms.filter(r => r.level === l && !['stairs'].includes(r.category)).map(r => `<option value="${r.id}" ${r.id === sim.state.destination ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</optgroup>`).join('');
}

export function initRouting() {
  const root = $('#routing'), select = $('select[name=dest]', root), segSelect = $('select[name=seg]', root);
  let level = 1, ghost = null, previous = null;
  const map = createMap($('.route-map', root), { label: 'Navigation graph with A* route', onSegment: s => sim.toggleSegment(s) });

  function fillSegments() {
    const segs = [...new Set(sim.graph.edges.filter(e => !e.vertical && e.segment.startsWith(`L${level}-`) && e.segment !== 'L1-entry').map(e => e.segment))];
    const keep = segSelect.value;
    setHTML(segSelect, segs.map(s => `<option value="${s}">${segmentLabel(s)}</option>`).join(''));
    segSelect.value = segs.includes(keep) ? keep : segs.includes(BOX_SEGMENT) ? BOX_SEGMENT : segs[0];
  }
  function draw(reason) {
    if (reason === 'tick') return;
    const route = sim.route();
    // The route that would apply with nothing blocked, for comparison.
    const base = sim.route(sim.state.start, sim.state.destination, { blocked: new Set() });
    const changed = base && route?.path.join() !== base.path.join();
    ghost = changed ? base : null;
    setHTML(select, destinationOptions()); select.value = sim.state.destination;
    fillSegments();
    map.render({ level, route, ghost, nodes: true, explored: route?.explored, dest: sim.room(sim.state.destination), visitor: sim.graph.nodes.get(sim.state.start) });
    const stat = (s, v) => $(s, root).textContent = v;
    stat('.r-base', base ? `${base.distance.toFixed(0)} m` : '–');
    stat('.r-new', changed && route ? `${route.distance.toFixed(0)} m` : route ? 'No change' : 'No route');
    stat('.r-time', route ? `${Math.floor(route.seconds / 60)} min ${Math.round(route.seconds % 60)} s` : '–');
    stat('.r-ms', route ? `${route.ms < .05 ? '< 0.05' : route.ms.toFixed(2)} ms` : '–');
    stat('.r-explored', route ? `${route.explored.length} of ${sim.graph.nodes.size}` : '–');
    const blocked = [...sim.blocked()];
    stat('.r-blocked', blocked.length ? blocked.map(segmentLabel).join('; ') : 'None');
    const via = route ? [...new Set(route.edges.map(e => segmentLabel(e.segment).split(/,| (east|west|north|south)/)[0]))].join(', ') : 'No route satisfies the current restrictions. Restore a corridor or turn off step-free routing.';
    stat('.r-via', via);
    setHTML($('.r-steps', root), directions(route, sim.room(sim.state.destination).name).map(s => `<li>${icon(s.icon)}<span>${esc(s.text)}</span>${s.m ? `<em>${s.m.toFixed(0)} m</em>` : ''}</li>`).join(''));
    $('[name=wheel]', root).checked = sim.state.accessible;
    $$('[data-level]', root).forEach(b => b.setAttribute('aria-pressed', +b.dataset.level === level));
  }
  select.addEventListener('change', () => { level = sim.room(select.value).level; sim.mutate('destination', s => s.destination = select.value); });
  $('[name=wheel]', root).addEventListener('change', e => sim.mutate('access', s => s.accessible = e.target.checked));
  root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.level) { level = +b.dataset.level; draw(); }
    const act = b.dataset.act;
    if (act === 'obstacle') { level = 1; if (sim.state.obstacle.phase !== 'clear') return toast('A box is already in Corridor B.'); sim.placeObstacle(); toast('Box placed. The route changes after verification.'); }
    if (act === 'clear') { if (sim.state.obstacle.phase === 'clear') return toast('There is no obstacle to remove.'); sim.removeObstacle(); }
    if (act === 'block') { sim.state.manualBlocks.has(segSelect.value) ? toast('That corridor is already blocked.') : sim.toggleSegment(segSelect.value, true); }
    if (act === 'restore') { if (segSelect.value === BOX_SEGMENT && sim.state.obstacle.phase !== 'clear') sim.removeObstacle(); else if (sim.state.manualBlocks.has(segSelect.value)) sim.toggleSegment(segSelect.value, false); else toast('That corridor is already open.'); }
    if (act === 'replay') { const r = $('.route-map .m-route', root); r.innerHTML = r.innerHTML; $$('.node.seen', root).forEach(n => { n.style.animation = 'none'; n.getBoundingClientRect(); n.style.animation = ''; }); }
  });
  sim.subscribe(draw);
}
