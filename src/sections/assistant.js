import { $, $$, esc, reduced, icon, setHTML } from '../ui/dom.js';
import { createMap } from '../ui/mapView.js';
import { sim } from '../core/sim.js';
import { ask } from '../core/assistant.js';

export const EXAMPLES = ['Where can I buy shoes?', 'Find the nearest restaurant.', 'Where is the nearest elevator?', 'I need a wheelchair-accessible route.', 'Take me to the nearest restroom.', 'How can I reach the cinema?'];
const PIPE = [['message-square', 'User query'], ['brain', 'LLM intent (simulated)'], ['search', 'Semantic search (keyword demo)'], ['database', 'Facility database'], ['locate-fixed', 'Positioning'], ['route', 'A* routing'], ['smartphone', 'Mobile app']];

export function initAssistant() {
  const root = $('#assistant'), chat = $('.chat-log', root), pipe = $('.pipeline', root), trace = $('.trace', root), map = createMap($('.ask-map', root), { label: 'Route suggested by the assistant' });
  let timers = [], answer = null, level = 1;
  pipe.innerHTML = PIPE.map(([i, t]) => `<li>${icon(i, 20)}<span>${t}</span></li>`).join('');
  $('.suggest', root).innerHTML = EXAMPLES.map(q => `<button class="chip">${q}</button>`).join('');
  const steps = $$('li', pipe);
  const drawMap = () => {
    const top = answer?.top;
    map.render({ level, route: top?.route, dest: top?.room, visitor: sim.graph.nodes.get(sim.state.start) });
    setHTML($('.ask-levels', root), sim.state.floorNames && [1, 2, 3].map(l => `<button class="chip" data-level="${l}" aria-pressed="${l === level}">Level ${l}</button>`).join(''));
  };
  function submit(text) {
    text = text.trim(); if (!text) return;
    timers.forEach(clearTimeout); timers = [];
    answer = null; drawMap();
    chat.insertAdjacentHTML('beforeend', `<p class="msg user">${esc(text)}</p>`);
    $$('.msg.typing', chat).forEach(n => n.remove());
    chat.insertAdjacentHTML('beforeend', '<p class="msg bot typing">Working through the pipeline…</p>');
    chat.scrollTop = chat.scrollHeight;
    const result = ask(text);
    const top = result.top;
    const data = [
      ['Text received', { text }],
      ['Intent extracted', result.intent],
      ['Matching terms', { matches: result.candidates.slice(0, 4).map(c => ({ id: c.room.id, score: c.score })) }],
      ['Records returned', { records: result.candidates.slice(0, 3).map(c => ({ name: c.room.name, level: c.room.level, hours: c.room.hours })) }],
      ['Visitor position (simulated)', { level: result.position.level, x_m: result.position.x / 10, y_m: result.position.y / 10 }],
      ['Route calculated', top?.route ? { distance_m: +top.route.distance.toFixed(1), nodes: top.route.path.length, explored: top.route.explored.length } : { route: null }],
      ['Sent to app', { destination: top?.route ? top.room.id : null }],
    ];
    steps.forEach(s => s.className = ''); trace.innerHTML = '';
    const gap = reduced ? 0 : 420;
    data.forEach(([title, json], i) => timers.push(setTimeout(() => {
      steps.forEach((s, k) => s.className = k < i ? 'done' : k === i ? 'now' : '');
      trace.innerHTML = `<b>${title}</b><pre>${esc(JSON.stringify(json, null, 1))}</pre>`;
      if (i === data.length - 1) {
        steps[i].className = 'done'; answer = result; level = top?.route ? top.room.level : 1;
        $('.typing', chat)?.remove();
        chat.insertAdjacentHTML('beforeend', `<div class="msg bot"><p>${esc(result.reply)}</p>${top?.route ? '<button class="btn small" data-go>Send to phone</button>' : ''}</div>`);
        $$('[data-go]', chat).forEach(b => b.dataset.dest ||= top.room.id);
        chat.scrollTop = chat.scrollHeight; drawMap();
      }
    }, i * gap)));
  }
  $('form', root).addEventListener('submit', e => { e.preventDefault(); const i = $('input', e.target); submit(i.value); i.value = ''; });
  root.addEventListener('click', e => {
    const chip = e.target.closest('.suggest .chip'); if (chip) submit(chip.textContent);
    const lv = e.target.closest('[data-level]'); if (lv) { level = +lv.dataset.level; drawMap(); }
    const go = e.target.closest('[data-go]');
    if (go) { sim.mutate('destination', s => s.destination = go.dataset.dest); window.dispatchEvent(new CustomEvent('phone:navigate')); $('#mobile').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' }); }
  });
  sim.subscribe(r => { if (r === 'tick') return; if (answer?.top) { answer = { ...answer, top: { ...answer.top, room: sim.room(answer.top.room.id), route: sim.route(sim.state.start, answer.top.room.id) } }; } drawMap(); });
}
