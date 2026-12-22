import { esc } from './data.js';
const el = document.querySelector('#tip');
export const tip = {
  show(e, ...lines) {
    el.innerHTML = lines.filter(Boolean).map((l, i) => (i ? esc(l) : `<b>${esc(l)}</b>`)).join('<br>');
    el.hidden = false;
    const r = el.getBoundingClientRect();
    el.style.left = `${Math.max(4, Math.min(e.clientX + 14, innerWidth - r.width - 8))}px`;
    el.style.top = `${e.clientY + 18 + r.height > innerHeight ? e.clientY - r.height - 10 : e.clientY + 18}px`;
  },
  hide() { el.hidden = true; },
};
