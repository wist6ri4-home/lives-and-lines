// 公開用のバージョン情報 version.json をつくる: node tools/version.mjs
// 画面側（js/update.js）はこの内容を見て、古いキャッシュを取り直す
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url), FILE = new URL('version.json', root);
// 改行コードの違い（WindowsのCRLF）で値が変わらないよう、CRを除いて計算する
const hash = (buf) => createHash('sha256').update(buf.filter((b) => b !== 13)).digest('hex').slice(0, 16);
const read = () => { try { return existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : null; } catch { return null; } };

function compute() {
  const paths = ['css', 'data', 'js'].flatMap((d) => readdirSync(new URL(`${d}/`, root)).filter((f) => /\.(css|js|json)$/.test(f)).sort().map((f) => `${d}/${f}`));
  const files = Object.fromEntries(paths.map((p) => [p, hash(readFileSync(new URL(p, root)))]));
  const id = hash(Buffer.from(JSON.stringify([hash(readFileSync(new URL('index.html', root))), files]))).slice(0, 8);
  return { id, files };
}
export const versionIsCurrent = () => read()?.version?.split('-')[1] === compute().id;
export function updateVersion() {
  if (versionIsCurrent()) return { changed: false, version: read().version };
  const { id, files } = compute(), d = new Date(), two = (n) => String(n).padStart(2, '0');
  const version = `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}-${id}`;
  writeFileSync(FILE, `${JSON.stringify({ version, files }, null, 2)}\n`);
  return { changed: true, version };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { changed, version } = updateVersion();
  console.log(changed ? `version.json を ${version} に更新しました` : `変更はありません（${version}）`);
}
