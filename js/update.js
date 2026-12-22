// サイトが更新されたら、ブラウザに残った古いファイルを取り直して読み込み直す。
// 他のファイルが古くて動かないときにも働くよう、ほかのモジュールには依存しない。
const KEY = 'lives-and-lines:version', INTERVAL = 5 * 60 * 1000;
let last = 0, busy = false;

const digest = async (buf) => {
  const bytes = new Uint8Array(buf).filter((b) => b !== 13); // tools/version.mjs と同じくCRを除く
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 16);
};

// HTTPキャッシュを新しい内容で置き換える。配信側にまだ古いファイルが残っていれば false
async function refresh(files) {
  const ok = await Promise.all(Object.entries(files).map(async ([path, hash]) => {
    const res = await fetch(path, { cache: 'reload' });
    if (!res.ok) return false;
    const body = await res.arrayBuffer();
    return !globalThis.crypto?.subtle || (await digest(body)) === hash;
  }));
  return ok.every(Boolean);
}

function notify() {
  if (document.querySelector('.update')) return;
  const p = document.createElement('p');
  p.className = 'update'; p.setAttribute('role', 'status');
  p.innerHTML = '新しい内容があります <button type="button">更新する</button>';
  p.querySelector('button').addEventListener('click', () => location.reload());
  document.body.append(p);
}

async function check(starting) {
  if (busy || Date.now() - last < INTERVAL) return;
  busy = true; last = Date.now();
  try {
    const res = await fetch(`version.json?t=${last}`, { cache: 'no-store' });
    if (!res.ok) return;
    const { version, files } = await res.json(), known = localStorage.getItem(KEY);
    if (version === known || !(await refresh(files))) return;
    // 先に記録するので、読み込み直しが繰り返されることはない
    localStorage.setItem(KEY, version);
    if (!known) return; // 初めての訪問
    if (starting) location.reload(); else notify();
  } catch { /* 通信できない、または保存領域が使えないときは、次の機会に確かめる */ } finally { busy = false; }
}

if (location.protocol !== 'file:') {
  check(true);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(false); });
}
