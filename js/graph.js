import { esc, lifeText } from './data.js';
import { tip } from './tip.js';

// 外部ライブラリを使わない力学モデルのグラフ
const DASH = { influence: [], teacher: [], exchange: [5, 4] };
const COLOR = { influence: '#7d8b99', teacher: '#16324f', exchange: '#7d8b99' };
const HOT = '#b3261e';

export function createGraph(db, { select }) {
  const cv = document.querySelector('#g'), ctx = cv.getContext('2d');
  const $ = (s) => document.querySelector(s);
  const typeOn = new Set(db.relationTypes.map((t) => t.id));
  const nodes = db.artists.map((a, i) => ({ a, id: a.id, x: (a.born - 1700) * 1.6 + Math.sin(i * 7.3) * 90, y: Math.cos(i * 12.9) * 420, vx: 0, vy: 0 }));
  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  let vis = [], links = [], near = null, artist = null, list = [];
  let k = 1, tx = 0, ty = 0, alpha = 0, raf = 0, hover = null, w = 0, h = 0, fitted = false, key = '', autoFit = true;

  $('#g-types').innerHTML = db.relationTypes.map((t) => `<label class="check" title="${esc(t.description)}"><input type="checkbox" value="${esc(t.id)}" checked>
    <svg viewBox="0 0 26 10" aria-hidden="true"><path d="M0 5h${t.id === 'exchange' ? 26 : 20}" stroke="${COLOR[t.id]}" stroke-width="${t.id === 'teacher' ? 3 : 1.6}" stroke-dasharray="${DASH[t.id]}"/>${t.id === 'exchange' ? '' : `<path d="M18 1l8 4-8 4z" fill="${COLOR[t.id]}"/>`}</svg>${esc(t.name)}</label>`).join('');

  // 画面が狭いときは、選んだ人の周辺だけを出すほうが読みやすい
  $('#g-only').checked = matchMedia('(max-width:820px)').matches;

  const timeX = (n) => (n.a.born - 1700) * 4.2;
  const radius = (n) => 4.5 + Math.sqrt(n.deg) * 1.9;

  function rebuild() {
    const only = $('#g-only').checked && artist;
    $('#g-only-wrap').hidden = !artist;
    const allow = new Set(list.map((a) => a.id));
    let ls = db.relations.filter((r) => typeOn.has(r.type) && allow.has(r.source) && allow.has(r.target));
    if (artist) near = new Set([artist.id, ...ls.filter((r) => r.source === artist.id || r.target === artist.id).flatMap((r) => [r.source, r.target])]);
    else near = null;
    if (only) ls = ls.filter((r) => near.has(r.source) && near.has(r.target));
    links = ls.map((r) => ({ s: nodeById.get(r.source), t: nodeById.get(r.target), type: r.type, note: r.note }));
    for (const n of nodes) n.deg = 0;
    for (const l of links) { l.s.deg++; l.t.deg++; }
    // 関係が登録されていない人は図に出さない（選択中の人は除く）
    vis = nodes.filter((n) => (only ? near.has(n.id) : allow.has(n.id)) && (n.deg || n.id === artist?.id));
  }

  function tick() {
    const time = $('#g-time').checked, only = $('#g-only').checked && artist;
    // 画面の縦横比に合わせて広がり方を変え、余白を使い切る
    const ratio = Math.sqrt((w || 1) / (h || 1)), gx = 0.026 / ratio ** 1.6, gy = 0.026 * ratio ** 1.6;
    const rep = only ? 5200 : 2100 + vis.length * 2.5, len = only ? 130 : 78;
    for (let i = 0; i < vis.length; i++) {
      const a = vis[i];
      for (let j = i + 1; j < vis.length; j++) {
        const b = vis[j]; let dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy;
        if (d2 > 360000) continue;
        if (d2 < 1) { dx = (i - j) * 0.1; dy = 0.5; d2 = 1; }
        const f = (rep * alpha) / Math.max(d2, 60);
        a.vx += dx * f * 0.05; a.vy += dy * f * 0.05; b.vx -= dx * f * 0.05; b.vy -= dy * f * 0.05;
      }
    }
    for (const { s, t } of links) {
      const dx = t.x - s.x, dy = t.y - s.y, d = Math.hypot(dx, dy) || 1;
      const f = ((d - len) / d) * alpha * 0.75 / Math.min(s.deg, t.deg);
      const bias = s.deg / (s.deg + t.deg);
      t.vx -= dx * f * bias; t.vy -= dy * f * bias; s.vx += dx * f * (1 - bias); s.vy += dy * f * (1 - bias);
    }
    for (const n of vis) {
      if (time) n.vx += (timeX(n) - n.x) * alpha * 0.5; else n.vx -= n.x * alpha * gx;
      n.vy -= n.y * alpha * (time ? 0.045 : gy);
      if (n.fixed) { n.vx = n.vy = 0; continue; }
      n.vx *= 0.6; n.vy *= 0.6; n.x += n.vx; n.y += n.vy;
    }
    alpha *= 0.978;
  }

  function fit(set = vis) {
    if (!set.length || !w) return;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const n of set) { x0 = Math.min(x0, n.x); x1 = Math.max(x1, n.x); y0 = Math.min(y0, n.y); y1 = Math.max(y1, n.y); }
    const p = w < 600 ? 34 : 60;
    k = Math.min((w - p * 2) / (x1 - x0 + 1), (h - p * 2) / (y1 - y0 + 1), 1.7);
    tx = w / 2 - ((x0 + x1) / 2) * k; ty = h / 2 - ((y0 + y1) / 2) * k;
  }

  function draw() {
    const d = devicePixelRatio || 1;
    ctx.setTransform(d, 0, 0, d, 0, 0); ctx.clearRect(0, 0, w, h);
    const P = (n) => [n.x * k + tx, n.y * k + ty];
    const focus = hover?.id ?? artist?.id, scale = Math.max(Math.min(k, 1.3), 0.45);
    if ($('#g-time').checked) {
      ctx.fillStyle = '#526071'; ctx.strokeStyle = '#d3dae1'; ctx.lineWidth = 1; ctx.font = `13px ${font}`; ctx.textAlign = 'left';
      const step = k * 4.2 * 50 > 60 ? 50 : 100;
      for (let y = 1150; y <= 2000; y += step) { const x = (y - 1700) * 4.2 * k + tx; if (x < -40 || x > w) continue; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); ctx.fillText(`${y}年生まれ`.slice(0, k * 4.2 * step > 90 ? 9 : 4), x + 4, 16); }
    }
    for (const pass of [0, 1]) for (const l of links) {
      const hot = focus && (l.s.id === focus || l.t.id === focus); if (+!!hot !== pass) continue;
      const [x1, y1] = P(l.s), [x2, y2] = P(l.t), dist = Math.hypot(x2 - x1, y2 - y1) || 1, r = radius(l.t) * scale + 2;
      const ux = (x2 - x1) / dist, uy = (y2 - y1) / dist, ex = x2 - ux * r, ey = y2 - uy * r;
      ctx.globalAlpha = focus ? (hot ? 1 : 0.1) : 0.42;
      ctx.strokeStyle = ctx.fillStyle = hot ? HOT : COLOR[l.type];
      ctx.lineWidth = (l.type === 'teacher' ? 2.2 : 1.1) * (hot ? 1.4 : 1); ctx.setLineDash(DASH[l.type]);
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(ex, ey); ctx.stroke(); ctx.setLineDash([]);
      if (l.type !== 'exchange' && (hot || k > 0.55)) {
        const s = hot ? 8 : 5;
        ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex - ux * s - uy * s * 0.5, ey - uy * s + ux * s * 0.5); ctx.lineTo(ex - ux * s + uy * s * 0.5, ey - uy * s - ux * s * 0.5); ctx.fill();
      }
    }
    const hn = hover ? new Set(links.flatMap((l) => (l.s === hover || l.t === hover ? [l.s.id, l.t.id] : []))) : near;
    const lit = (n) => !focus || n.id === focus || hn?.has(n.id);
    for (const n of vis) {
      const [x, y] = P(n); if (x < -30 || y < -30 || x > w + 30 || y > h + 30) continue;
      ctx.globalAlpha = lit(n) ? 1 : 0.2; ctx.fillStyle = n.a.color; ctx.strokeStyle = n.id === artist?.id ? HOT : '#fff'; ctx.lineWidth = n.id === artist?.id ? 3 : 1.5;
      // 日本は四角、海外は丸
      const r = radius(n) * scale; ctx.beginPath();
      if (n.a.region === 'jp') ctx.rect(x - r * 0.9, y - r * 0.9, r * 1.8, r * 1.8); else ctx.arc(x, y, r, 0, 7);
      ctx.fill(); ctx.stroke();
    }
    // 名前は重要な人から順に、重ならない範囲で描く
    ctx.textAlign = 'center'; ctx.lineJoin = 'round';
    const boxes = [];
    const order = [...vis].sort((a, b) => (b.id === focus) - (a.id === focus) || (focus ? lit(b) - lit(a) : 0) || b.deg - a.deg);
    for (const n of order) {
      const on = lit(n); if (focus && !on) break;
      const [x, y] = P(n); if (x < 0 || y < 0 || x > w || y > h) continue;
      const main = n.id === focus, size = main ? 15 : 13; ctx.font = `${main ? 700 : 500} ${size}px ${font}`;
      const name = n.a.name.replace(/（.*/, ''), short = n.a.short ?? (!name.includes('・') || name.length < 9 ? name : name.split('・').pop());
      const tw = ctx.measureText(short).width, by = y + radius(n) * scale + size + 1, b = [x - tw / 2 - 2, by - size, x + tw / 2 + 2, by + 3];
      if (!main && boxes.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])) continue;
      boxes.push(b); ctx.globalAlpha = 1; ctx.strokeStyle = '#eef2f5'; ctx.lineWidth = 4; ctx.strokeText(short, x, by); ctx.fillStyle = '#1a2530'; ctx.fillText(short, x, by);
    }
    ctx.globalAlpha = 1;
  }
  const font = getComputedStyle(document.body).fontFamily;

  function loop() {
    raf = 0;
    if (alpha > 0.02) { tick(); if (autoFit) fitView(); }
    draw();
    if (alpha > 0.02 && !$('#view-graph').hidden) raf = requestAnimationFrame(loop);
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(loop); };
  const fitView = () => fit(artist && near && !$('#g-only').checked ? vis.filter((n) => near.has(n.id)) : vis);
  function settle(a = 1) {
    alpha = a; autoFit = true;
    // 最初の大きな動きは見せず、落ち着いてきた状態から表示する
    const n = matchMedia('(prefers-reduced-motion:reduce)').matches ? 400 : a === 1 ? 110 : 25;
    for (let i = 0; i < n && alpha > 0.02; i++) tick();
    fitView(); kick();
  }
  function resize() {
    const r = cv.parentElement.getBoundingClientRect(); if (!r.width || (r.width === w && r.height === h)) return;
    const cx = w && (w / 2 - tx) / k, cy = w && (h / 2 - ty) / k, had = w;
    w = r.width; h = r.height; const d = devicePixelRatio || 1; cv.width = Math.round(w * d); cv.height = Math.round(h * d);
    if (had) { tx = w / 2 - cx * k; ty = h / 2 - cy * k; }
    if (autoFit) fitView();
    draw();
  }
  new ResizeObserver(resize).observe(cv.parentElement);

  const at = (x, y) => {
    let best = null, bd = 1e9; const s = Math.max(Math.min(k, 1.3), 0.45);
    for (const n of vis) { const d = Math.hypot(n.x * k + tx - x, n.y * k + ty - y) - radius(n) * s; if (d < bd) { bd = d; best = n; } }
    return bd < 10 ? best : null;
  };
  const zoomAt = (f, x = w / 2, y = h / 2) => { const n = Math.max(0.12, Math.min(5, k * f)); tx = x - ((x - tx) * n) / k; ty = y - ((y - ty) * n) / k; k = n; autoFit = false; kick(); };

  const pts = new Map(); let grab = null, moved = false, pinch = 0;
  const pos = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  cv.addEventListener('pointerdown', (e) => {
    cv.setPointerCapture(e.pointerId); const [x, y] = pos(e); pts.set(e.pointerId, [x, y]);
    if (pts.size === 1) { moved = false; grab = at(x, y); } else { grab = null; moved = true; const [a, b] = [...pts.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); }
  });
  cv.addEventListener('pointermove', (e) => {
    const [x, y] = pos(e), p = pts.get(e.pointerId);
    if (!p) {
      const n = at(x, y); cv.style.cursor = n ? 'pointer' : 'grab';
      if (n) tip.show(e, n.a.name, lifeText(n.a), relNote(n)); else tip.hide();
      if (n !== hover) { hover = n; kick(); }
      return;
    }
    const dx = x - p[0], dy = y - p[1];
    if (!moved && Math.hypot(dx, dy) < 6) return;
    moved = true; autoFit = false; tip.hide(); pts.set(e.pointerId, [x, y]);
    if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); zoomAt(d / pinch, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); pinch = d; return; }
    if (grab) { grab.fixed = true; grab.x = (x - tx) / k; grab.y = (y - ty) / k; alpha = Math.max(alpha, 0.12); } else { tx += dx; ty += dy; }
    kick();
  });
  const up = (e) => {
    pts.delete(e.pointerId);
    if (grab) grab.fixed = false;
    if (!moved && e.type === 'pointerup' && grab) { hover = null; tip.hide(); select(grab.id); }
    if (!pts.size) grab = null;
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('pointerleave', () => { tip.hide(); if (hover) { hover = null; kick(); } });
  cv.addEventListener('wheel', (e) => { e.preventDefault(); zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)), ...pos(e)); }, { passive: false });
  const relNote = (n) => artist && n.id !== artist.id && links.find((l) => (l.s.id === artist.id && l.t === n) || (l.t.id === artist.id && l.s === n))?.note;

  $('#g-in').addEventListener('click', () => zoomAt(1.4));
  $('#g-out').addEventListener('click', () => zoomAt(1 / 1.4));
  $('#g-fit').addEventListener('click', () => { fit(vis); autoFit = false; kick(); });
  $('#g-time').addEventListener('change', () => settle(1));
  $('#g-only').addEventListener('change', () => { rebuild(); settle(0.9); });
  $('#g-types').addEventListener('change', (e) => { e.target.checked ? typeOn.add(e.target.value) : typeOn.delete(e.target.value); rebuild(); settle(0.6); });

  return {
    show(s) {
      const nk = s.list.map((a) => a.id).join(), listChanged = nk !== key, sel = s.artist !== artist;
      list = s.list; artist = s.artist; key = nk; hover = null; resize(); rebuild();
      if (!fitted) { fitted = true; settle(1); } else if (listChanged || (sel && $('#g-only').checked)) settle(0.7);
      else { if (sel && artist) { fitView(); autoFit = alpha > 0.02; } kick(); }
    },
  };
}
