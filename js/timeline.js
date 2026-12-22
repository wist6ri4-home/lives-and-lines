import { esc, lifeShort, lifeText, THIS_YEAR } from './data.js';
import { tip } from './tip.js';

// 縦はブラウザ標準のスクロール、横（年代）は CSS変数 --ox による平行移動で動かす。
// 「潮流ごと」では縦に読み進めると、表示中の潮流の年代へ横位置が自動でついていく。
export function createTimeline(db, { select, openMovement }) {
  const el = document.querySelector('#tl'), axis = document.querySelector('#tl-axis'), map = document.querySelector('#tl-map');
  const groupSel = document.querySelector('#tl-group');
  const T0 = Math.floor((Math.min(...db.artists.map((a) => a.born), ...db.movements.map((m) => m.start)) - 10) / 10) * 10;
  const T1 = THIS_YEAR + 24;
  const narrow = matchMedia('(max-width:820px)');
  const MIN = 0.8, MAX = 14;
  let ppy = narrow.matches ? 1.7 : 2.7, ox = 0, lastTop = 0, target = 0;
  let list = [], artist = null, groups = [], anchors = [], layoutKey = '', centered = null, moved = false;

  const X = (y) => (y - T0) * ppy;
  const W = () => (T1 - T0) * ppy;
  const measure = document.createElement('canvas').getContext('2d');
  const textW = (s) => measure.measureText(s).width;

  function buildGroups() {
    if (groupSel.value === 'movement') {
      // 複数の潮流に属する人は、先頭に書かれた潮流の段に置く
      return db.movements.map((m) => ({ id: m.id, name: m.name, start: m.start, end: m.end, note: `${m.start}–${m.end}${m.region === 'jp' ? '　日本' : ''}`, items: list.filter((a) => a.movements[0] === m.id) }));
    }
    if (groupSel.value === 'discipline') return [...db.disciplines.values()].map((d) => ({ name: d.name, items: list.filter((a) => a.disciplines[0] === d.id) }));
    return [['jp', '日本'], ['intl', '海外']].map(([r, name]) => ({ name, items: list.filter((a) => a.region === r) }));
  }

  function layout() {
    const H = narrow.matches ? 31 : 27, HEAD = 32;
    measure.font = `500 14px ${getComputedStyle(document.body).fontFamily}`;
    groups = buildGroups().filter((g) => g.items.length);
    let html = `<div class="tl-in"><div class="grid" style="width:${W()}px">`;
    for (let y = Math.ceil(T0 / 50) * 50; y < T1; y += 50) html += `<i class="${y % 100 ? '' : 'c'}" style="left:${X(y)}px"></i>`;
    html += '</div>';
    for (const g of groups) {
      const items = [...g.items].sort((a, b) => a.born - b.born), rows = [];
      let bars = '';
      for (const a of items) {
        const l = X(a.born), w = Math.max((a.end - a.born) * ppy, 6), showYears = w > textW(a.name) + 100;
        const right = l + Math.max(w, textW(a.name) + 20) + 8;
        let r = rows.findIndex((x) => x <= l); if (r < 0) r = rows.length;
        rows[r] = right;
        const cls = `a${a.died == null ? ' live' : ''}${a.bornNote === 'estimated' || a.diedNote === 'estimated' ? ' est' : ''}`;
        bars += `<button type="button" class="${cls}" data-id="${esc(a.id)}" style="--c:${esc(a.color)};left:${l}px;width:${w}px;top:${HEAD + r * H}px">${esc(a.name)}${showYears ? `<small>${esc(lifeShort(a))}</small>` : ''}</button>`;
      }
      g.h = HEAD + rows.length * H + 14;
      const x0 = g.start ? X(g.start) : 0;
      const label = `${esc(g.name)}<small>${esc(g.note ?? `${items.length}人`)}</small>`;
      html += `<section class="grp" style="height:${g.h}px;--x0:${x0}px;--lw:${Math.ceil(textW(g.name) * 1.12 + 130)}px"><div class="lane" style="width:${W()}px">${g.start ? `<div class="period" style="left:${x0}px;width:${(g.end - g.start) * ppy}px"></div>` : ''}${bars}</div>${g.id ? `<button type="button" class="glabel" data-m="${esc(g.id)}">${label}</button>` : `<h3 class="glabel">${label}</h3>`}</section>`;
    }
    if (!groups.length) html += '<p class="message">この条件に当てはまる芸術家はいません。地域かジャンルを変えてください。</p>';
    el.innerHTML = html + '</div>';
    let y = 0; anchors = groups.map((g) => { const r = [y, g.start]; y += g.h; return r; });
    axis.innerHTML = '';
    drawAxis(); mark();
  }

  // 表示中の縦位置に対応する、望ましい横位置
  function followX() {
    if (groupSel.value !== 'movement' || !anchors.length) return null;
    const max = el.scrollHeight - el.clientHeight, p = max > 0 ? el.scrollTop / max : 0;
    const y = el.scrollTop + el.clientHeight * p * 0.9;
    let i = anchors.length - 1; while (i > 0 && anchors[i][0] > y) i--;
    const [y0, s0] = anchors[i], [y1, s1] = anchors[i + 1] ?? [y0 + 1, s0];
    const s = s0 + (s1 - s0) * Math.min((y - y0) / (y1 - y0), 1);
    return X(s) - el.clientWidth * (narrow.matches ? 0.42 : 0.38);
  }
  const clampX = (x) => Math.max(0, Math.min(x, Math.max(0, W() - el.clientWidth)));

  function setX(x) {
    ox = clampX(x);
    el.style.setProperty('--ox', `${ox}px`); el.style.setProperty('--vw', `${el.clientWidth}px`);
    drawAxis(); drawMap();
  }
  function drawAxis() {
    const step = [10, 20, 50, 100].find((s) => s * ppy >= 62) ?? 200;
    const from = Math.ceil((T0 + ox / ppy - step) / step) * step, to = T0 + (ox + el.clientWidth) / ppy;
    let h = ''; for (let y = from; y <= to; y += step) h += `<span style="left:${X(y) - ox}px">${y}</span>`;
    axis.innerHTML = h;
  }

  // 全期間の見取り図。1行に1つの潮流（または人物の密度）を描く
  function drawMap() {
    const w = map.clientWidth, h = map.clientHeight, d = devicePixelRatio || 1;
    if (!w) return;
    if (map.width !== Math.round(w * d)) { map.width = Math.round(w * d); map.height = Math.round(h * d); }
    const c = map.getContext('2d'), sx = w / (T1 - T0);
    c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, h);
    const top = 14, bh = h - top - 4, n = Math.max(list.length, 1);
    [...list].sort((a, b) => a.born - b.born).forEach((a, i) => {
      c.fillStyle = a.color; c.globalAlpha = artist && a !== artist ? 0.35 : 0.8;
      c.fillRect((a.born - T0) * sx, top + (i % 14) * (bh / 14), Math.max((a.end - a.born) * sx, 1), Math.max(bh / 14 - 0.6, 1));
    });
    c.globalAlpha = 1; c.fillStyle = '#526071'; c.font = `11px ${getComputedStyle(document.body).fontFamily}`;
    for (let y = Math.ceil(T0 / 100) * 100; y < T1; y += w < 600 ? 200 : 100) c.fillText(y, (y - T0) * sx + 2, 11);
    c.strokeStyle = '#16324f'; c.lineWidth = 2;
    c.strokeRect(ox / ppy * sx + 1, 1, Math.min(el.clientWidth / ppy * sx, w) - 2, h - 2);
  }

  function mark() {
    const rel = new Set(artist?.rel.flatMap((r) => [r.source, r.target]));
    el.classList.toggle('has-sel', !!artist);
    el.querySelectorAll('.a').forEach((b) => {
      b.classList.toggle('sel', b.dataset.id === artist?.id);
      b.classList.toggle('rel', rel.has(b.dataset.id));
    });
  }
  function reveal(a) {
    const b = el.querySelector(`.a[data-id="${CSS.escape(a.id)}"]`); if (!b) return;
    const er = el.getBoundingClientRect(), br = b.getBoundingClientRect();
    const inY = br.top > er.top + 30 && br.bottom < er.bottom - 10;
    if (!inY) el.scrollTop += br.top - er.top - er.height / 2;
    lastTop = el.scrollTop; target = followX() ?? ox;
    const l = X(a.born), r = l + Math.min((a.end - a.born) * ppy, el.clientWidth * 0.6);
    if (l < ox + 10 || r > ox + el.clientWidth - 10) setX(l - el.clientWidth * 0.25); else setX(ox);
  }
  function zoom(f, cx = el.clientWidth / 2) {
    const year = T0 + (ox + cx) / ppy, next = Math.max(MIN, Math.min(MAX, ppy * f));
    if (next === ppy) return;
    const probe = el.scrollTop / Math.max(el.scrollHeight, 1);
    ppy = next; layout();
    el.scrollTop = probe * el.scrollHeight; lastTop = el.scrollTop; target = followX() ?? 0;
    setX((year - T0) * ppy - cx);
  }

  el.addEventListener('scroll', () => {
    const dy = el.scrollTop - lastTop; lastTop = el.scrollTop;
    const t = followX(); if (t == null || !dy) return;
    // 手動でずらした分は、読み進めるにつれて少しずつ解消する
    const off = (ox - clampX(target)) * Math.exp(-Math.abs(dy) / 900);
    target = t; setX(clampX(t) + off);
  }, { passive: true });

  // ---- ドラッグ、ホイール、ピンチ、キーボード ----
  const pts = new Map(); let pinch = 0;
  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = false;
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); }
  });
  addEventListener('pointermove', (e) => {
    const p = pts.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (!moved && Math.hypot(dx, dy) < 6) return;
    if (!moved) { moved = true; el.classList.add('drag'); tip.hide(); }
    p.x = e.clientX; p.y = e.clientY;
    if (pts.size === 2) {
      const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (Math.abs(d / pinch - 1) > 0.08) { zoom(d / pinch, (a.x + b.x) / 2 - el.getBoundingClientRect().left); pinch = d; }
      return;
    }
    if (e.pointerType === 'mouse') { lastTop = el.scrollTop -= dy; target = followX() ?? 0; }
    setX(ox - dx);
  });
  const up = (e) => { pts.delete(e.pointerId); el.classList.remove('drag'); };
  addEventListener('pointerup', up); addEventListener('pointercancel', up);
  el.addEventListener('wheel', (e) => {
    if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoom(Math.exp(-e.deltaY * 0.004), e.clientX - el.getBoundingClientRect().left); return; }
    const dx = e.shiftKey ? e.deltaY || e.deltaX : e.deltaX;
    if (Math.abs(dx) > (e.shiftKey ? 0 : Math.abs(e.deltaY))) { e.preventDefault(); setX(ox + dx); }
  }, { passive: false });
  el.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!d) return;
    e.preventDefault(); setX(ox + d * el.clientWidth * 0.2);
  });
  el.addEventListener('focusin', (e) => {
    if (!e.target.classList?.contains('a') || !e.target.matches(':focus-visible')) return;
    const a = db.byId.get(e.target.dataset.id), l = X(a.born);
    el.querySelector('.tl-in').scrollLeft = 0; el.scrollLeft = 0;
    if (l < ox || l > ox + el.clientWidth - 80) setX(l - el.clientWidth * 0.25);
  });
  el.addEventListener('click', (e) => {
    if (moved) { moved = false; return; }
    const b = e.target.closest('button');
    if (b?.dataset.id) { centered = b.dataset.id; select(b.dataset.id); } else if (b?.dataset.m) openMovement(b.dataset.m);
  });
  el.addEventListener('pointerover', (e) => {
    const b = e.target.closest?.('.a'); if (!b || e.pointerType !== 'mouse' || pts.size) return tip.hide();
    const a = db.byId.get(b.dataset.id); tip.show(e, a.name, lifeText(a), a.movements.map((m) => db.movementById.get(m)?.name).join('、'));
  });
  el.addEventListener('pointerleave', () => tip.hide());

  const mapJump = (e) => {
    if (e.type === 'pointermove' && !e.buttons) return;
    const y = T0 + (e.offsetX / map.clientWidth) * (T1 - T0);
    if (groupSel.value === 'movement' && anchors.length) {
      let i = anchors.findIndex((a) => a[1] >= y); if (i < 0) i = anchors.length - 1;
      const max = el.scrollHeight - el.clientHeight, top = anchors[i][0], total = anchors.at(-1)[0] || 1;
      el.scrollTop = Math.min(max, top - el.clientHeight * 0.45 * (top / total)); lastTop = el.scrollTop; target = followX();
    }
    setX((y - T0) * ppy - el.clientWidth / 2);
  };
  map.addEventListener('pointerdown', (e) => { map.setPointerCapture(e.pointerId); mapJump(e); });
  map.addEventListener('pointermove', mapJump);

  document.querySelector('#tl-in').addEventListener('click', () => zoom(1.4));
  document.querySelector('#tl-out').addEventListener('click', () => zoom(1 / 1.4));
  groupSel.addEventListener('change', () => {
    const year = T0 + ox / ppy; layout(); el.scrollTop = 0; lastTop = 0; target = followX() ?? 0;
    setX(groupSel.value === 'movement' ? target : (year - T0) * ppy);
    if (artist) reveal(artist);
  });
  new ResizeObserver(() => { if (el.clientWidth && groups.length) setX(ox); }).observe(el);

  return {
    show(s) {
      const first = !layoutKey, key = s.list.map((a) => a.id).join();
      const changed = s.artist !== artist; artist = s.artist;
      if (key !== layoutKey) {
        list = s.list; layoutKey = key; layout();
        lastTop = el.scrollTop; target = followX() ?? 0;
        setX(first ? target : groupSel.value === 'movement' ? target : ox);
        if (artist) reveal(artist);
      } else mark();
      // 年表上で直接押したときは動かさず、検索などで選ばれたときだけその位置へ移動する
      if (artist && changed && centered !== artist.id) reveal(artist);
      else if (artist && changed) requestAnimationFrame(() => reveal(artist));
      centered = null; drawMap();
    },
  };
}
