import { loadData, esc, lifeShort } from './data.js';
import { createTimeline } from './timeline.js';
import { createMovements } from './movements.js';
import { createGraph } from './graph.js';
import { createDetail } from './detail.js';

const $ = (s) => document.querySelector(s);
const VIEWS = ['timeline', 'movements', 'graph'];
const state = { view: 'timeline', artist: null, movement: null, region: 'all', off: new Set() };
let db, views, detail;

// ---- URL（#view=graph&artist=monet）と画面の同期 ----
function readHash() {
  const p = new URLSearchParams(location.hash.slice(1));
  state.view = VIEWS.includes(p.get('view')) ? p.get('view') : 'timeline';
  state.artist = db.byId.has(p.get('artist')) ? p.get('artist') : null;
  state.movement = db.movementById.has(p.get('movement')) ? p.get('movement') : null;
}
function go(patch) {
  const n = { view: state.view, artist: state.artist, movement: null, ...patch };
  const p = new URLSearchParams({ view: n.view });
  if (n.artist) p.set('artist', n.artist);
  if (n.movement) p.set('movement', n.movement);
  const h = `#${p}`;
  if (h === location.hash) render(); else location.hash = h;
}

const visible = (a) =>
  (state.region === 'all' || a.region === state.region) && a.disciplines.some((d) => !state.off.has(d));

function render() {
  for (const v of VIEWS) $(`#view-${v}`).hidden = v !== state.view;
  document.querySelectorAll('[data-view]').forEach((b) =>
    b.dataset.view === state.view ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  document.querySelectorAll('[data-region]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.region === state.region));
  document.querySelectorAll('[data-cat]').forEach((b) => b.setAttribute('aria-pressed', !state.off.has(b.dataset.cat)));
  const list = db.artists.filter(visible);
  $('#count').textContent = `${list.length}人を表示`;
  const a = state.artist ? db.byId.get(state.artist) : null;
  document.title = a ? `${a.name} | Lives & Lines` : 'Lives & Lines 芸術家の年表と系譜';
  detail.show(a, state.view);
  // 検索や関係から選ばれた人は、絞り込みの対象外でも表示する
  if (a && !list.includes(a)) list.push(a);
  views[state.view].show({ list, artist: a, region: state.region, movement: state.movement });
}

function setupFilters() {
  $('#cats').innerHTML = [...db.disciplines.values()].map((d) =>
    `<button type="button" data-cat="${esc(d.id)}" style="--c:${esc(d.color)}"><i></i>${esc(d.name)}</button>`).join('');
  $('#cats').addEventListener('click', (e) => {
    const b = e.target.closest('[data-cat]'); if (!b) return;
    const id = b.dataset.cat, all = [...db.disciplines.keys()];
    // 全選択の状態で押すとそのジャンルだけに絞り、以降は個別に切り替える
    if (!state.off.size) state.off = new Set(all.filter((x) => x !== id));
    else state.off.has(id) ? state.off.delete(id) : state.off.add(id);
    if (state.off.size === all.length) state.off.clear();
    render();
  });
  document.querySelectorAll('[data-region]').forEach((b) =>
    b.addEventListener('click', () => { state.region = b.dataset.region; render(); }));
  document.querySelectorAll('[data-view]').forEach((b) =>
    b.addEventListener('click', () => go({ view: b.dataset.view })));
}

function setupSearch() {
  const q = $('#q'), ul = $('#q-list');
  let hits = [], cur = -1;
  // 全角半角・大文字小文字・長音つきローマ字・中黒の違いを吸収する
  const norm = (s) => s.normalize('NFKD').replace(/[\u0300-\u0304\u0306-\u0308\u030a-\u036f]/g, '').normalize('NFC').toLowerCase().replace(/[\s・＝=\-‐'’]/g, '');
  const idx = [
    ...db.artists.map((a) => ({ artist: a.id, t: a.name, s: `${a.nameEn}　${lifeShort(a)}`, k: norm(a.name + '\n' + a.nameEn) })),
    ...db.movements.map((m) => ({ movement: m.id, t: m.name, s: `潮流　${m.start}–${m.end}`, k: norm(m.name + '\n' + m.nameEn) })),
  ];
  const close = () => { ul.hidden = true; q.setAttribute('aria-expanded', 'false'); q.removeAttribute('aria-activedescendant'); cur = -1; };
  const mark = () => [...ul.children].forEach((li, i) => {
    li.setAttribute('aria-selected', i === cur);
    if (i === cur) { li.scrollIntoView({ block: 'nearest' }); q.setAttribute('aria-activedescendant', li.id); }
  });
  const pick = (h) => {
    if (!h) return;
    q.value = ''; close(); q.blur();
    h.artist ? go({ artist: h.artist, view: state.view === 'movements' ? 'timeline' : state.view }) : go({ view: 'movements', movement: h.movement });
  };
  q.addEventListener('input', () => {
    const k = norm(q.value);
    if (!k) return close();
    hits = idx.filter((x) => x.k.includes(k)).sort((a, b) => b.k.startsWith(k) - a.k.startsWith(k)).slice(0, 12);
    cur = hits.length ? 0 : -1;
    ul.innerHTML = hits.map((h, i) => `<li role="option" id="q-${i}" data-i="${i}">${esc(h.t)}<small>${esc(h.s)}</small></li>`).join('')
      || '<li class="none">見つかりません。姓だけ、または英語表記でも探せます。</li>';
    ul.hidden = false; q.setAttribute('aria-expanded', 'true'); mark();
  });
  q.addEventListener('keydown', (e) => {
    if (e.isComposing || ul.hidden) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); if (!hits.length) return;
      cur = (cur + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length; mark();
    } else if (e.key === 'Enter') { e.preventDefault(); pick(hits[cur]); } else if (e.key === 'Escape') close();
  });
  ul.addEventListener('pointerdown', (e) => e.preventDefault());
  ul.addEventListener('click', (e) => { const li = e.target.closest('[data-i]'); if (li) pick(hits[+li.dataset.i]); });
  q.addEventListener('blur', close);
}

async function main() {
  try { db = await loadData(); } catch (e) {
    const m = $('#message'); m.classList.add('error');
    m.textContent = `データを読み込めませんでした。${e.message}`;
    return;
  }
  $('#message').hidden = true;
  const select = (id) => go({ artist: id });
  const openMovement = (id) => go({ view: 'movements', movement: id, artist: null });
  views = {
    timeline: createTimeline(db, { select, openMovement }),
    movements: createMovements(db, { select, openMovement }),
    graph: createGraph(db, { select }),
  };
  detail = createDetail(db, { select, openMovement, go });
  setupFilters(); setupSearch();
  addEventListener('hashchange', () => { readHash(); render(); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && state.artist && e.target.id !== 'q') select(null); });
  // ラベル幅の計測がずれないよう、書体の読み込みを少しだけ待つ
  await Promise.race([document.fonts?.ready, new Promise((r) => setTimeout(r, 1200))]);
  readHash(); render();
}
main();
