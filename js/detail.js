import { esc, lifeText, lifeShort } from './data.js';
import { showImages } from './images.js';

export function createDetail(db, { select, openMovement, go }) {
  const el = document.querySelector('#detail');
  let shown = null, shownView = null;

  el.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.artist) select(b.dataset.artist);
    else if (b.dataset.movement) openMovement(b.dataset.movement);
    else if (b.dataset.go) go({ view: b.dataset.go });
    else if (b.classList.contains('close')) select(null);
  });

  // 関係を、この人物から見た向きで分類する
  function relations(a) {
    const g = { 影響を受けた人: [], 師: [], 交流のあった人: [], 弟子: [], 影響を与えた人: [] };
    for (const r of a.rel) {
      const out = r.source === a.id, other = db.byId.get(out ? r.target : r.source);
      const key = r.type === 'exchange' ? '交流のあった人' : r.type === 'teacher' ? (out ? '弟子' : '師') : (out ? '影響を与えた人' : '影響を受けた人');
      g[key].push({ other, note: r.note });
    }
    return Object.entries(g).filter(([, v]) => v.length).map(([k, v]) => `
      <h3>${k}</h3><ul class="rels">${v.sort((x, y) => x.other.born - y.other.born).map(({ other, note }) => `
        <li><button type="button" class="link" data-artist="${esc(other.id)}">${esc(other.name)}</button><small>${esc(lifeShort(other))}</small><p>${esc(note)}</p></li>`).join('')}</ul>`).join('')
      || '<h3>つながり</h3><p>関係のデータはまだ登録されていません。</p>';
  }

  return {
    show(a, view) {
      const key = a?.id ?? null;
      if (key === shown && view === shownView) return;
      const changed = key !== shown;
      shown = key; shownView = view;
      el.hidden = !a;
      if (!a) return;
      const refs = a.links.filter((l) => /^https?:\/\//.test(l.url));
      el.innerHTML = `
        <button type="button" class="close">閉じる</button>
        <h2 tabindex="-1">${esc(a.name).replace(/([・＝])/g, '$1<wbr>')}</h2>
        <p class="en" lang="en">${esc(a.nameEn)}</p>
        <p class="life">${esc(lifeText(a))}</p>
        <p class="tags"><span>${esc(a.country)}</span>${a.disciplines.map((d) => db.disciplines.get(d)).filter(Boolean).map((d) => `<span style="--c:${esc(d.color)}"><i></i>${esc(d.name)}</span>`).join('')}</p>
        <p class="sum">${esc(a.summary)}</p>
        <div class="go">${view !== 'graph' ? '<button type="button" data-go="graph">つながりを図で見る</button>' : ''}${view !== 'timeline' ? '<button type="button" data-go="timeline">年表で見る</button>' : ''}</div>
        <h3>潮流</h3><p class="mvs">${a.movements.map((m) => db.movementById.get(m)).filter(Boolean).map((m) => `<button type="button" class="link" data-movement="${esc(m.id)}">${esc(m.name)}</button>`).join('')}</p>
        <h3>代表作</h3><ul class="list">${a.works.map((w) => `<li>${esc(w)}</li>`).join('')}</ul><div class="works"></div>
        <h3>参考サイト</h3><p class="refs">${refs.map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.label)}</a>`).join('')}</p>
        ${relations(a)}`;
      showImages(el.querySelector('.works'), a, el.querySelector('.list'));
      if (changed) { el.scrollTop = 0; el.querySelector('h2').focus({ preventScroll: true }); }
    },
  };
}
