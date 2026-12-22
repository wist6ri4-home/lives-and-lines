import { esc } from './data.js';

export function createMovements(db, { select, openMovement }) {
  const el = document.querySelector('#view-movements');
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.artist) select(b.dataset.artist); else openMovement(b.dataset.movement);
  });
  const links = (ids) => ids.map((i) => db.movementById.get(i)).filter(Boolean)
    .map((m) => `<button type="button" class="link" data-movement="${esc(m.id)}">${esc(m.name)}</button>`).join('');
  let key = '';

  return {
    show({ list, region, movement }) {
      const ids = new Set(list.map((a) => a.id));
      const k = region + [...ids].join();
      if (k !== key) {
        key = k;
        let century = 0;
        el.innerHTML = db.movements.map((m) => {
          const people = m.artists.filter((a) => ids.has(a.id));
          // 他の潮流からリンクで飛べるよう、指定された潮流は絞り込みの対象外でも出す
          if (!people.length && m.id !== movement) return '';
          const c = Math.floor((m.start - 1) / 100) + 1;
          const head = c !== century ? `<h2>${c}世紀に始まる潮流</h2>` : '';
          century = c;
          return `${head}<article id="m-${esc(m.id)}" tabindex="-1">
            <div><h3>${esc(m.name)}</h3><p class="when">${m.start}–${m.end}年頃</p><p class="when">${{ jp: '日本', intl: '海外', both: '日本と海外' }[m.region]}</p></div>
            <div class="body"><p>${esc(m.summary)}</p>
            <dl class="flow">${m.from.length ? `<dt>もとになった潮流</dt><dd>${links(m.from)}</dd>` : ''}</dl>
            <dl class="flow">${m.to.length ? `<dt>次につながる潮流</dt><dd>${links(m.to)}</dd>` : ''}</dl>
            <div class="people">${people.map((a) => `<button type="button" data-artist="${esc(a.id)}" style="--c:${esc(a.color)}">${esc(a.name)}</button>`).join('')}</div></div>
          </article>`;
        }).join('');
      }
      if (movement) {
        const t = document.getElementById(`m-${movement}`);
        if (!t) { key = ''; return this.show({ list, region, movement }); }
        el.querySelector('.hit')?.classList.remove('hit');
        t.classList.add('hit'); t.scrollIntoView({ block: 'start' }); t.focus({ preventScroll: true });
      }
    },
  };
}
