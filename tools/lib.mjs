// データの読み書き、整合性チェック、Wikipedia / Wikidata からの下調べ
import { readFileSync, writeFileSync } from 'node:fs';

const FILES = ['categories', 'movements', 'artists', 'relations'];
const url = (n) => new URL(`../data/${n}.json`, import.meta.url);
export const readData = () => Object.fromEntries(FILES.map((n) => [n, JSON.parse(readFileSync(url(n), 'utf8'))]));
export const writeData = (n, v) => writeFileSync(url(n), `${JSON.stringify(v, null, 2)}\n`);

// 問題点を文章の配列で返す。空なら問題なし
export function checkData({ categories, movements, artists, relations }) {
  const errors = [], err = (m) => errors.push(m);
  const ids = (list, label) => {
    const s = new Set();
    for (const x of list) {
      if (!x.id) err(`${label}: idがない項目があります（${x.name ?? '名前なし'}）`);
      if (s.has(x.id)) err(`${label}: idが重複しています: ${x.id}`);
      s.add(x.id);
    }
    return s;
  };
  const D = ids(categories.disciplines, 'ジャンル'), T = ids(categories.relationTypes, '関係の種類');
  const M = ids(movements, '潮流'), A = ids(artists, '芸術家');

  for (const m of movements) {
    for (const k of ['name', 'nameEn', 'summary']) if (!m[k]) err(`潮流 ${m.id}: ${k} がありません`);
    if (!(m.start <= m.end)) err(`潮流 ${m.id}: start と end が不正です`);
    if (!['jp', 'intl', 'both'].includes(m.region)) err(`潮流 ${m.id}: region は jp、intl、both のどれかにしてください`);
    if (!Array.isArray(m.from)) err(`潮流 ${m.id}: from を配列で書いてください（なければ []）`);
    for (const f of m.from ?? []) if (!M.has(f)) err(`潮流 ${m.id}: from の潮流がありません: ${f}`);
  }

  const seen = new Map();
  for (const a of artists) {
    const n = a.name || a.id;
    for (const k of ['name', 'nameEn', 'country', 'summary']) if (!a[k]) err(`${n}: ${k} が空です`);
    if (!['jp', 'intl'].includes(a.region)) err(`${n}: region は jp か intl にしてください`);
    if (!Number.isInteger(a.born)) err(`${n}: born は整数で書いてください（不詳なら推定の年と bornNote: "estimated"）`);
    if (a.died !== null && !(Number.isInteger(a.died) && a.died > a.born)) err(`${n}: died が不正です（存命なら null）`);
    if (a.group !== undefined && a.group !== true) err(`${n}: group は、グループのときだけ true と書いてください`);
    for (const k of ['bornNote', 'diedNote']) if (a[k] !== undefined && !['circa', 'estimated'].includes(a[k])) err(`${n}: ${k} は circa か estimated にしてください`);
    for (const [k, set, label] of [['disciplines', D, 'ジャンル'], ['movements', M, '潮流']]) {
      if (!a[k]?.length) err(`${n}: ${k} が空です`);
      for (const x of a[k] ?? []) if (!set.has(x)) err(`${n}: ${label}がありません: ${x}`);
    }
    if (!a.works?.length || a.works.some((w) => !w)) err(`${n}: works が空です`);
    if (a.images !== undefined && !Array.isArray(a.images)) err(`${n}: images は配列で書いてください`);
    for (const i of Array.isArray(a.images) ? a.images : []) if (!i.title || (i.file ? i.wikidata || /^(File|ファイル):|_|\|/.test(i.file) : !/^Q\d+$/.test(i.wikidata ?? ''))) err(`${n}: images には title と、wikidata（Qで始まる番号）か file（Commonsのファイル名。「File:」は付けず、空白は「_」にしない）のどちらかが必要です: ${i.title ?? ''}`);
    if (!Array.isArray(a.links)) err(`${n}: links を配列で書いてください`);
    for (const l of a.links ?? []) {
      if (!l.label || !/^https?:\/\//.test(l.url ?? '') || !URL.canParse(l.url)) err(`${n}: リンクが不正です: ${l.url}`);
      if (/wikipedia\.org/.test(l.url)) {
        if (seen.has(l.url)) err(`${n}: ${seen.get(l.url)} と同じWikipedia記事です。同じ人物を二重に登録していませんか`);
        seen.set(l.url, n);
      }
    }
  }

  const pairs = new Set();
  for (const r of relations) {
    const p = `関係 ${r.source} と ${r.target}`, k = [r.source, r.target].sort().join('|');
    for (const x of [r.source, r.target]) if (!A.has(x)) err(`${p}: 芸術家がありません: ${x}`);
    if (r.source === r.target) err(`${p}: 同じ人物どうしです`);
    if (!T.has(r.type)) err(`${p}: 種類がありません: ${r.type}`);
    if (!r.note) err(`${p}: note が空です。説明を書くか、この関係を消してください`);
    if (pairs.has(k)) err(`${p}: 同じ2人の関係がすでにあります`);
    pairs.add(k);
  }
  return errors;
}

// ---- Wikipedia / Wikidata ----
const api = async (host, params) => {
  const res = await fetch(`https://${host}/w/api.php?${new URLSearchParams({ format: 'json', formatversion: 2, origin: '*', ...params })}`,
    { headers: { 'Api-User-Agent': 'lives-and-lines-add-artist/1.0' } });
  if (!res.ok) throw new Error(`${host} が HTTP ${res.status} を返しました`);
  return res.json();
};
const wiki = (lang, t) => `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(t.replace(/ /g, '_')).replace(/%2C/g, ',').replace(/%3A/g, ':')}`;
const JOBS = [[/画家|絵師|イラストレーター/, 'painting'], [/版画|浮世絵|グラフィックデザイナー/, 'print'], [/彫刻|仏師/, 'sculpture'],
  [/建築|陶芸|工芸|(?<!グラフィック|サウンド)デザイナー/, 'architecture'], [/作曲|音楽|歌手|ピアニスト|ギタリスト|ヴァイオリニスト/, 'music'],
  [/写真/, 'photo'], [/パフォーマンス|映像|ビデオ|メディア/, 'media']];

const values = (e, p) => {
  const c = (e.claims[p] ?? []).filter((x) => x.rank !== 'deprecated' && x.mainsnak.datavalue);
  const best = c.filter((x) => x.rank === 'preferred');
  return best.length ? best : c;
};
const year = (e, p) => {
  const c = values(e, p)[0]; if (!c) return {};
  const v = c.mainsnak.datavalue.value, circa = c.qualifiers?.P1480?.some((q) => q.datavalue?.value.id === 'Q5727902');
  const all = [...new Set(values(e, p).map((x) => +x.mainsnak.datavalue.value.time.slice(1, 5)))];
  return { year: +v.time.slice(1, 5), note: v.precision < 9 ? 'estimated' : circa || all.length > 1 ? 'circa' : undefined, all };
};

// 名前から記事を探し、下書き1人分と、登録済みの人との関係の候補を返す
export async function lookup(name, data) {
  const q = (await api('ja.wikipedia.org', { action: 'query', titles: name, redirects: 1, prop: 'pageprops|extracts', exintro: 1, explaintext: 1, exchars: 400 })).query;
  const page = q.pages[0];
  if (page.missing || page.pageprops?.disambiguation !== undefined) {
    const hits = (await api('ja.wikipedia.org', { action: 'query', list: 'search', srsearch: name, srlimit: 6 })).query.search.map((s) => s.title);
    return { error: `${page.missing ? '日本語版Wikipediaに記事がありません' : '同じ名前の記事が複数あります'}。候補: ${hits.join('、') || 'なし'}` };
  }
  const title = page.title, id = page.pageprops?.wikibase_item;
  if (!id) return { error: `${title} はWikidataの項目がないため下調べできません。--blank を使ってください` };
  const e = (await api('www.wikidata.org', { action: 'wbgetentities', ids: id, props: 'claims|sitelinks|labels', languages: 'ja|en', sitefilter: 'jawiki|enwiki' })).entities[id];
  if (!values(e, 'P31').some((c) => c.mainsnak.datavalue.value.id === 'Q5')) return { error: `${title} は人物の記事ではないようです` };

  const jaUrl = wiki('ja', title), dup = data.artists.find((a) => a.links.some((l) => decodeURIComponent(l.url) === decodeURIComponent(jaUrl)));
  if (dup) return { error: `${dup.name} として登録済みです（id: ${dup.id}）` };

  // 国、職業、潮流、関係者は番号で入っているので、まとめて日本語の名前に直す
  const REL = { P737: ['influence', 'in'], P1066: ['teacher', 'in'], P802: ['teacher', 'out'], P185: ['teacher', 'out'], P3342: ['exchange', 'in'] };
  const idsOf = (p) => values(e, p).map((c) => c.mainsnak.datavalue.value.id).filter(Boolean);
  const need = [...new Set(['P27', 'P106', 'P135', ...Object.keys(REL)].flatMap(idsOf))], names = {};
  for (let i = 0; i < need.length; i += 50) {
    const r = await api('www.wikidata.org', { action: 'wbgetentities', ids: need.slice(i, i + 50).join('|'), props: 'labels|sitelinks', languages: 'ja|en', sitefilter: 'jawiki' });
    for (const [k, v] of Object.entries(r.entities)) names[k] = { label: v.labels?.ja?.value ?? v.labels?.en?.value ?? k, title: v.sitelinks?.jawiki?.title };
  }
  const labels = (p) => idsOf(p).map((x) => names[x].label);

  const en = e.sitelinks?.enwiki?.title, nameEn = (en ?? e.labels?.en?.value ?? '').replace(/ \(.*\)$/, '');
  const born = year(e, 'P569'), died = year(e, 'P570'), countries = labels('P27'), jobs = labels('P106');
  const jp = idsOf('P27').includes('Q17') || countries.some((c) => /日本|江戸|室町/.test(c));
  const shown = title.replace(/ \(.*\)$/, '');
  const disciplines = [...new Set(jobs.flatMap((j) => JOBS.filter(([re]) => re.test(j)).map(([, d]) => d)))];
  let slug = nameEn.normalize('NFD').replace(/[^\w\s-]/g, '').trim().toLowerCase().replace(/[\s_-]+/g, '-') || id.toLowerCase();
  if (data.artists.some((a) => a.id === slug)) slug += '-2';

  const links = [{ label: 'Wikipedia（日本語）', url: jaUrl }];
  if (en) links.push({ label: 'Wikipedia（英語）', url: wiki('en', en) });
  const site = values(e, 'P856')[0]?.mainsnak.datavalue.value;
  if (/^https?:/.test(site ?? '')) links.push({ label: '公式サイト', url: site });
  links.push(...searchLinks({ name: shown, nameEn, jp, disciplines }));

  const byTitle = new Map(data.artists.flatMap((a) => a.links.filter((l) => l.url.includes('//ja.wikipedia.org/wiki/'))
    .map((l) => [decodeURIComponent(l.url.split('/wiki/')[1]).replace(/_/g, ' '), a.id])));
  const known = new Set(), relations = [];
  for (const [p, [type, dir]] of Object.entries(REL)) for (const x of idsOf(p)) {
    const other = byTitle.get(names[x].title); if (!other || known.has(other)) continue;
    known.add(other);
    relations.push({ source: dir === 'in' ? other : slug, target: dir === 'in' ? slug : other, type, note: '' });
  }
  const end = died.year ?? 9999;
  // 画像の候補。著作権の保護期間が続いている可能性が高い人は、建築を除いて探さない
  const old = end <= 1967;
  const candidates = old || disciplines.includes('architecture') ? await findImages(id, old).catch(() => null) : [];
  return {
    artist: {
      id: slug, name: shown, nameEn, region: jp ? 'jp' : 'intl', country: jp && countries.length < 2 ? '日本' : countries.join('／'),
      born: born.year ?? null, died: died.year ?? null, ...(born.note && { bornNote: born.note }), ...(died.note && { diedNote: died.note }),
      disciplines, movements: [], summary: '', works: [], images: [], links,
      _hints: {
        冒頭文: (page.extract ?? '').replace(/\s+/g, ' '), 職業: jobs, Wikidataの潮流: labels('P135'),
        画像の候補: candidates ?? '取得できませんでした。Wikidataで作品の番号を探してください',
        生没年の諸説: [born.all, died.all],
        時期の合う潮流: data.movements.filter((m) => (m.region === 'both' || (m.region === 'jp') === jp) && m.start < end && m.end > (born.year ?? 0) + 15).map((m) => `${m.id}（${m.name}）`),
      },
    },
    relations,
  };
}

// 作者（P170）か建築家（P84）として登録され、画像のある作品を、記事の多い順に返す
async function findImages(id, all) {
  const by = all ? `{ ?w wdt:P170 wd:${id} } UNION { ?w wdt:P84 wd:${id} }` : `?w wdt:P84 wd:${id}`;
  const query = `SELECT ?w (SAMPLE(?l) AS ?label) (MAX(?s) AS ?n) WHERE { ${by} ?w wdt:P18 ?img; wikibase:sitelinks ?s; rdfs:label ?l. FILTER(LANG(?l) IN ("ja","en")) } GROUP BY ?w ORDER BY DESC(?n) LIMIT 8`;
  const res = await fetch(`https://query.wikidata.org/sparql?${new URLSearchParams({ format: 'json', query })}`, { headers: { 'Api-User-Agent': 'lives-and-lines-add-artist/1.0' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()).results.bindings.map((b) => `${b.w.value.split('/').pop()}（${b.label.value}）`);
}

export function searchLinks({ name, nameEn, jp, disciplines = [] }) {
  const out = [];
  if (disciplines.some((d) => d !== 'music')) out.push({ label: 'Google Arts & Culture で検索', url: `https://artsandculture.google.com/search?q=${encodeURIComponent(nameEn)}` });
  if (jp) out.push({ label: 'ジャパンサーチで検索', url: `https://jpsearch.go.jp/csearch/jps-cross?csid=jps-cross&keyword=${encodeURIComponent(name)}` });
  return out;
}
