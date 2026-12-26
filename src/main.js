import '@fontsource-variable/archivo/wdth.css';
import './styles/base.css';
import './styles/sections.css';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { $, $$, hydrateIcons, icon, reduced, setHTML, toast } from './ui/dom.js';
import { sim } from './core/sim.js';
import { initHero } from './sections/hero.js';
import { initFloorplan } from './sections/floorplan.js';
import { initCCTV } from './sections/cctv.js';
import { initPositioning } from './sections/positioning.js';
import { initAssistant } from './sections/assistant.js';
import { initRouting } from './sections/routing.js';
import { initAdmin } from './sections/admin.js';
import { initPhone } from './sections/phone.js';
import { initArchitecture } from './sections/architecture.js';
import { initStory } from './sections/story.js';

gsap.registerPlugin(ScrollTrigger);
hydrateIcons();
initHero();
const floorplan = initFloorplan();
initCCTV();
const positioning = initPositioning();
initAssistant();
initRouting();
initAdmin();
initPhone();
const architecture = initArchitecture();
const story = initStory();

setInterval(() => sim.tick(.1), 100);

const globalBtn = $('#g-obstacle');
globalBtn.addEventListener('click', () => sim.state.obstacle.phase === 'clear' ? (sim.placeObstacle(), toast('Box placed in Corridor B. Verifying for 5 seconds.')) : sim.removeObstacle());
$('#g-reset').addEventListener('click', () => { sim.reset(); toast('Simulation reset.'); });
sim.subscribe(() => {
  const p = sim.state.obstacle.phase;
  setHTML(globalBtn, `${icon(p === 'clear' ? 'package' : 'package-x')}<span>${p === 'clear' ? 'Simulate obstacle' : p === 'verifying' ? 'Verifying… remove' : 'Remove obstacle'}</span>`);
  globalBtn.dataset.phase = p;
});
window.addEventListener('floorplan', e => {
  $('#floorplan').scrollIntoView();
  e.detail === 'upload' ? floorplan.upload() : $('#floorplan [data-act=run]').click();
});

// In-page links scroll without changing the URL, so hosted previews behave.
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#"]'); if (!a) return;
  e.preventDefault();
  $(a.getAttribute('href'))?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
});

ScrollTrigger.create({ start: 0, end: 'max', onUpdate: s => $('.progress i').style.transform = `scaleX(${s.progress})` });
$$('main > section').forEach(sec => ScrollTrigger.create({ trigger: sec, start: 'top 45%', end: 'bottom 45%',
  onToggle: s => s.isActive && $$('header nav a').forEach(a => a.setAttribute('aria-current', a.getAttribute('href') === `#${sec.id}`)) }));

// Sticky storytelling only where the whole scene fits on screen.
const mm = gsap.matchMedia();
mm.add('(min-width: 1100px) and (min-height: 700px) and (prefers-reduced-motion: no-preference)', () => {
  const sticky = $$('.scrolly');
  sticky.forEach(s => { s.classList.add('pinned'); s.style.height = `calc(100vh + ${s.dataset.len}vh)`; });
  const track = (id, fn, extra = {}) => ScrollTrigger.create({ trigger: id, start: 'top top', end: 'bottom bottom', onUpdate: s => fn(s.progress), ...extra });
  track('#floorplan', p => floorplan.scrub(Math.min(1, p * 1.15)));
  track('#architecture', p => architecture.reveal(Math.min(1, p * 1.3)));
  track('#story', p => story.scrub(p), { onLeaveBack: () => story.leave(true), onLeave: () => story.leave(false) });
  return () => { sticky.forEach(s => { s.classList.remove('pinned'); s.style.height = ''; }); architecture.reveal(1); };
});
if (!reduced) ScrollTrigger.create({ trigger: '#positioning', start: 'top bottom', end: 'bottom top', onUpdate: s => positioning.scrub(s.progress) });
document.fonts?.ready.then(() => ScrollTrigger.refresh());
