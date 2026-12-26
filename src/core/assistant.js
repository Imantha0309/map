// Rule-based stand-in for an LLM. It only extracts intent; every fact comes from the facility database and A*.
import { sim } from './sim.js';
import { directions, roomNode, findRoute } from './graph.js';

const STOP = new Set('a an the i to is are where can buy find me my nearest closest take how reach need get want some of for in on at and or with do you there please route way go show looking near wheelchair accessible'.split(' '));
const norm = w => w.replace(/(ies)$/, 'y').replace(/([^s])s$/, '$1');

export function parseIntent(text) {
  const q = text.toLowerCase();
  const accessible = /wheel ?chair|accessib|step[- ]free|no stairs/.test(q);
  const nearest = /nearest|closest|near me/.test(q);
  const terms = [...new Set((q.match(/[a-z]+/g) ?? []).filter(w => !STOP.has(w)).map(norm))];
  const action = /take me|how (can|do) i|route|directions|reach|navigate/.test(q) ? 'navigate' : 'find';
  return { action, terms, accessible, nearest };
}

export function searchFacilities(terms, rooms) {
  return rooms.map(r => {
    const name = r.name.toLowerCase().split(/\W+/).map(norm);
    const keys = `${r.keywords} ${r.category}`.toLowerCase().split(/\W+/).map(norm);
    const score = terms.reduce((s, t) => s + (name.includes(t) ? 3 : 0) + (keys.includes(t) ? 2 : 0), 0);
    return { room: r, score };
  }).filter(x => x.score > 0);
}

export function ask(text, from = sim.state.start) {
  const intent = parseIntent(text);
  const accessible = intent.accessible || sim.state.accessible;
  let matches = searchFacilities(intent.terms, sim.state.rooms);
  // "I need a wheelchair-accessible route" names no destination: apply to the current one.
  if (!matches.length && intent.accessible) matches = [{ room: sim.room(sim.state.destination), score: 1 }];
  const best = Math.max(0, ...matches.map(m => m.score));
  const candidates = matches.filter(m => m.score >= Math.min(best, 2)).map(m => ({
    ...m, route: m.room.doorOpen ? findRoute(sim.graph, from, roomNode(m.room), { blocked: sim.blocked(), accessible }) : null,
  }));
  candidates.sort((a, b) => (!a.route - !b.route) || (a.route && (intent.nearest ? a.route.distance - b.route.distance : b.score - a.score || a.route.distance - b.route.distance)));
  const top = candidates[0];
  const position = sim.graph.nodes.get(from);
  let reply;
  if (!top) reply = 'I couldn’t find that in this building’s facility database. Try a shop type, such as shoes, coffee or restroom.';
  else if (!top.route) reply = `${top.room.name} is listed on Level ${top.room.level}, but there is no ${accessible ? 'step-free ' : ''}route to it right now.`;
  else {
    const steps = directions(top.route, top.room.name);
    const others = candidates.slice(1, 3).filter(c => c.route).map(c => c.room.name);
    reply = `${top.room.name} is on Level ${top.room.level}, about ${top.route.distance.toFixed(0)} m away (${Math.ceil(top.route.seconds / 60)} min). `
      + `${accessible ? 'This route is step-free. ' : ''}${steps.slice(0, 3).map((s, i) => i ? s.text[0].toLowerCase() + s.text.slice(1) : s.text).join(', then ')}.`
      + (others.length ? ` Also nearby: ${others.join(' and ')}.` : '') + ` Listed hours: ${top.room.hours}.`;
  }
  return { intent: { ...intent, accessible }, candidates, top, position, reply };
}
