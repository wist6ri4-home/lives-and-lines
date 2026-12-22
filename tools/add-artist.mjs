// 芸術家の追加。使い方は README.md の「芸術家を追加する」を参照
//   node tools/add-artist.mjs 名前 [名前 ...]          下調べして下書き tools/draft.json をつくる
//   node tools/add-artist.mjs --blank 名前 [名前 ...]  下調べせず空の下書きをつくる
//   node tools/add-artist.mjs --check                  下書きを確かめる
//   node tools/add-artist.mjs --apply                  下書きを data/ に取り込む
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { readData, writeData, checkData, lookup } from './lib.mjs';
import { updateVersion } from './version.mjs';

const DRAFT = new URL('./draft.json', import.meta.url);
const EMPTY = { movements: [], artists: [], relations: [] };
const readDraft = () => {
  if (!existsSync(DRAFT)) return structuredClone(EMPTY);
  try { return { ...structuredClone(EMPTY), ...JSON.parse(readFileSync(DRAFT, 'utf8')) }; }
  catch (e) { console.error(`draft.json の書式に誤りがあります: ${e.message}`); process.exit(1); }
};
const saveDraft = (d) => writeFileSync(DRAFT, `${JSON.stringify(d, null, 2)}\n`);
// 「_」で始まる項目は下書き用のメモなので、取り込むときに落とす
const strip = (o) => Object.fromEntries(Object.entries(o).filter(([k]) => !k.startsWith('_')));
const merge = (data, draft) => ({
  categories: data.categories,
  movements: [...data.movements, ...draft.movements.map(strip)],
  artists: [...data.artists, ...draft.artists.map(strip)],
  relations: [...data.relations, ...draft.relations.map(strip)],
});

const args = process.argv.slice(2), flag = args.find((a) => a.startsWith('--')), names = args.filter((a) => !a.startsWith('--'));
const data = readData(), draft = readDraft();

if (flag === '--check' || flag === '--apply') {
  const { movements, artists, relations } = draft, count = movements.length + artists.length + relations.length;
  if (!count) { console.error('下書きが空です。先に名前を指定して下書きをつくってください。'); process.exit(1); }
  const next = merge(data, draft), errors = checkData(next);
  if (errors.length) { console.error(`取り込めません。次の${errors.length}件を直してください。\n${errors.map((e) => `- ${e}`).join('\n')}`); process.exit(1); }
  const linked = new Set(relations.flatMap((r) => [r.source, r.target]));
  const alone = artists.filter((a) => !linked.has(a.id)).map((a) => a.name);
  if (alone.length) console.log(`関係がないため「つながり」の図には出ません: ${alone.join('、')}`);
  if (flag === '--check') { console.log('問題はありません。--apply で取り込めます。'); process.exit(0); }
  for (const k of ['movements', 'artists', 'relations']) if (draft[k].length) writeData(k, next[k]);
  saveDraft(EMPTY);
  updateVersion();
  console.log(`芸術家${artists.length}人、潮流${movements.length}件、関係${relations.length}件を取り込みました（合計${next.artists.length}人）。`);
} else if (names.length && (!flag || flag === '--blank')) {
  let failed = false;
  for (const name of names) {
    if ([...data.artists, ...draft.artists].some((a) => a.name === name)) { console.log(`× ${name}: 登録済み、または下書きにあります`); continue; }
    if (flag) {
      draft.artists.push({ id: '', name, nameEn: '', region: '', country: '', born: null, died: null, disciplines: [], movements: [], summary: '', works: [], images: [], links: [] });
      console.log(`○ ${name}: 空の下書きをつくりました`); continue;
    }
    try {
      const r = await lookup(name, { ...data, artists: [...data.artists, ...draft.artists] });
      if (r.error) { failed = true; console.log(`× ${name}: ${r.error}`); continue; }
      draft.artists.push(r.artist); draft.relations.push(...r.relations);
      console.log(`○ ${r.artist.name}（${r.artist.born ?? '?'}–${r.artist.died ?? ''}）: 関係の候補${r.relations.length}件`);
    } catch (e) { failed = true; console.log(`× ${name}: Wikipediaに接続できません（${e.cause?.code ?? e.message}）。--blank なら接続なしで始められます`); }
  }
  saveDraft(draft);
  console.log('tools/draft.json の空欄（movements、summary、works、関係の note）を埋めてから --check を実行してください。');
  if (failed) process.exitCode = 1;
} else {
  console.log(readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(0, 5).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
  if (args.length) process.exitCode = 1;
}
