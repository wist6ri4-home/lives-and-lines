// 作品画像。Wikidataの番号（wikidata）かCommonsのファイル名（file）から、Wikimedia Commonsの画像、作者、ライセンスを表示のたびに取得する。
// 画像ファイルはこのサイトには保存せず、ライセンスを確認できないものは表示しない。
import { esc } from './data.js';

const cache = new Map();
const api = async (host, params) => {
  const res = await fetch(`https://${host}/w/api.php?${new URLSearchParams({ format: 'json', formatversion: 2, origin: '*', ...params })}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
};
const plain = (html) => new DOMParser().parseFromString(html ?? '', 'text/html').body.textContent.replace(/\s+/g, ' ').trim();

async function resolve(images) {
  const ids = images.map((i) => i.wikidata).filter(Boolean);
  const { entities } = ids.length ? await api('www.wikidata.org', { action: 'wbgetentities', ids: ids.join('|'), props: 'claims' }) : {};
  const files = images.map(({ file, wikidata: id }) => {
    if (file) return file;
    const c = (entities[id]?.claims?.P18 ?? []).filter((x) => x.rank !== 'deprecated' && x.mainsnak.datavalue);
    return (c.find((x) => x.rank === 'preferred') ?? c[0])?.mainsnak.datavalue.value;
  });
  const titles = files.filter(Boolean).map((f) => `File:${f}`);
  if (!titles.length) return [];
  const { query } = await api('commons.wikimedia.org', {
    action: 'query', titles: titles.join('|'), prop: 'imageinfo', iiprop: 'url|size|extmetadata', iiurlwidth: 960,
    iiextmetadatafilter: 'LicenseShortName|Artist',
  });
  const from = new Map((query.normalized ?? []).map((n) => [n.from, n.to]));
  const pages = new Map(query.pages.map((p) => [p.title, p.imageinfo?.[0]]));
  return images.flatMap((image, i) => {
    const t = `File:${files[i]}`, info = files[i] && pages.get(from.get(t) ?? t), meta = info?.extmetadata, license = plain(meta?.LicenseShortName?.value);
    if (!info?.thumburl || !license) return [];
    const free = /^(public domain|pdm|cc0|pd\b)/i.test(license);
    return [{ title: image.title, src: info.thumburl, page: info.descriptionurl, w: info.width, h: info.height,
      credit: free ? 'パブリックドメイン' : [plain(meta.Artist?.value).slice(0, 80), license].filter(Boolean).join('、') }];
  });
}

export async function showImages(box, artist, list) {
  if (!artist.images?.length) return;
  box.innerHTML = '<p class="wait">画像を読み込んでいます</p>';
  if (!cache.has(artist.id)) cache.set(artist.id, resolve(artist.images));
  let works;
  try { works = await cache.get(artist.id); } catch {
    cache.delete(artist.id); // 次に開いたときに取り直す
    if (box.isConnected) box.innerHTML = '<p class="wait">画像を読み込めませんでした。通信状況を確認して、開き直してください。</p>';
    return;
  }
  if (!box.isConnected) return; // 読み込み中に別の人へ移った
  // 画像に題名が付くので、上の一覧では同じ作品を省く
  const shown = (t) => works.some((i) => i.title.startsWith(t));
  for (const li of list.children) li.hidden = shown(li.textContent);
  box.innerHTML = works.map((i, n) => `<figure>
    <a href="${esc(i.page)}" target="_blank" rel="noopener noreferrer"><img src="${esc(n ? i.src.replace('/960px-', '/500px-') : i.src)}" alt="${esc(`${artist.name}《${i.title}》`)}" width="${i.w}" height="${i.h}" loading="lazy" decoding="async"></a>
    <figcaption><b>${esc(i.title)}</b><small>${esc(i.credit)}（Wikimedia Commons）</small></figcaption></figure>`).join('');
  box.querySelectorAll('img').forEach((img) => img.addEventListener('error', () => {
    const fig = img.closest('figure'), t = fig.querySelector('b').textContent;
    for (const li of list.children) if (t.startsWith(li.textContent)) li.hidden = false;
    fig.remove();
  }));
}
