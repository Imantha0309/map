import { createElement, icons } from 'lucide';
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const pascal = n => n.split('-').map(p => p[0].toUpperCase() + p.slice(1)).join('');
export const icon = (name, size = 16) => {
  const node = icons[pascal(name)] ?? icons.Circle;
  const el = createElement(node, { width: size, height: size, 'aria-hidden': 'true' });
  return el.outerHTML;
};
export const hydrateIcons = (root = document) => $$('[data-icon]', root).forEach(el => { el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon)); el.removeAttribute('data-icon'); });
export function toast(text) {
  const t = $('#toast'); t.textContent = text; t.classList.add('show');
  clearTimeout(toast.id); toast.id = setTimeout(() => t.classList.remove('show'), 2600);
}
/** Only replace markup when it changed, so focus and animations survive frequent updates. */
export const setHTML = (el, html) => { if (el._html !== html) { el._html = html; el.innerHTML = html; } };
export function onVisible(el, fn) { new IntersectionObserver(([e]) => fn(e.isIntersecting), { rootMargin: '80px' }).observe(el); }
/** Saves a file locally; inside an embedded preview (where downloads are blocked) shows the text to copy. */
export function download(name, data) {
  if (window.self === window.top) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' })); a.download = name; a.click();
    return;
  }
  const d = document.createElement('dialog');
  d.className = 'export';
  d.innerHTML = `<h4>${esc(name)}</h4><textarea readonly rows="16"></textarea><div class="row"><button class="btn primary" data-copy>Copy JSON</button><button class="btn" data-close>Close</button></div>`;
  const area = d.querySelector('textarea'); area.value = data;
  d.addEventListener('click', e => {
    if (e.target.matches('[data-copy]')) { area.select(); navigator.clipboard?.writeText(data).then(() => toast('Copied.'), () => toast('Press Ctrl or Cmd + C to copy.')); }
    if (e.target.matches('[data-close]')) d.close();
  });
  d.addEventListener('close', () => d.remove());
  document.body.appendChild(d); d.showModal();
}
