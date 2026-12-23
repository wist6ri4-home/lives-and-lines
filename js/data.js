// data/*.json を読み込み、画面で使いやすい形に整える
export const THIS_YEAR = new Date().getFullYear();

const load = async (name) => {
  const res = await fetch(`data/${name}.json`);
  if (!res.ok) throw new Error(`data/${name}.json を取得できません（HTTP ${res.status}）`);
  try { return await res.json(); }
  catch (e) { throw new Error(`data/${name}.json の書式に誤りがあります: ${e.message}`); }
};

export async function loadData() {
  const [categories, movements, artists, relations] =
    await Promise.all(['categories', 'movements', 'artists', 'relations'].map(load));

  const disciplines = new Map(categories.disciplines.map((d) => [d.id, d]));
  const movementById = new Map(movements.map((m) => [m.id, { ...m, to: [], artists: [] }]));
  for (const m of movementById.values()) for (const f of m.from) movementById.get(f)?.to.push(m.id);

  const byId = new Map();
  for (const a of artists) {
    const x = { ...a, end: a.died ?? THIS_YEAR, rel: [], color: disciplines.get(a.disciplines[0])?.color ?? '#666' };
    byId.set(a.id, x);
    for (const m of a.movements) movementById.get(m)?.artists.push(x);
  }
  // 存在しないIDを指す関係は無視する
  const rels = relations.filter((r) => byId.has(r.source) && byId.has(r.target));
  if (rels.length < relations.length) console.warn(`relations.json: IDが見つからない関係を${relations.length - rels.length}件無視しました`);
  for (const r of rels) { byId.get(r.source).rel.push(r); byId.get(r.target).rel.push(r); }

  const sortedMovements = [...movementById.values()].sort((a, b) => a.start - b.start || a.end - b.end);
  for (const m of sortedMovements) m.artists.sort((a, b) => a.born - b.born);
  return {
    disciplines, relationTypes: categories.relationTypes, relations: rels,
    artists: [...byId.values()].sort((a, b) => a.born - b.born), byId,
    movements: sortedMovements, movementById,
  };
}

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const year = (y, note) => (note === 'circa' ? `${y}年頃` : `${y}年`);
export function lifeText(a) {
  if (a.group) return `${a.born}年結成${a.died == null ? '' : ` – ${a.died}年解散`}`;
  const b = a.bornNote === 'estimated' ? '生年不詳' : year(a.born, a.bornNote);
  const d = a.died == null ? '' : a.diedNote === 'estimated' ? '没年不詳' : year(a.died, a.diedNote);
  return a.died == null ? `${b}生まれ` : `${b} – ${d}`;
}
export function lifeShort(a) {
  const f = (y, n) => (n === 'estimated' ? '?' : (n === 'circa' ? 'c.' : '') + y);
  return `${f(a.born, a.bornNote)}–${a.died == null ? '' : f(a.died, a.diedNote)}`;
}
