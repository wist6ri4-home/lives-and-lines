# Lives & Lines（芸術家の年表と系譜）

日本と海外の芸術家を、生きた時代、芸術潮流、人のつながりからたどる静的Webサイトです。
ビルドは不要で、外部ライブラリも使っていません（書体だけ Google Fonts を読み込みます）。

## 手元で見る

データを `fetch` で読み込むため、`index.html` を直接開いても表示できません。このフォルダで次のどちらかを実行し、表示されたURLを開いてください。VS Code の Live Server でも動きます。

```
npx serve
python -m http.server 8000
```

## 公開する

このフォルダの中身をそのまま GitHub Pages、Vercel、Netlify などに置きます。パスはすべて相対指定なので、サブディレクトリでも動きます。

`.nojekyll` は GitHub Pages にファイルをそのまま配信させるための空ファイルです。

### 更新を閲覧中のブラウザに届ける

`version.json` に、サイトのバージョンと各ファイルの照合値を記録しています。ブラウザは開いたときにこれを確かめ、前回と違えば古いファイルを取り直して自動で読み込み直します。開いたままのタブに戻ったときは（前回の確認から5分以上たっていれば）、「新しい内容があります」と知らせます。

ファイルを変更したら、公開する前に次を実行してください。忘れると更新が検知されません。`add-artist.mjs --apply` で取り込んだときは自動で更新されます。

```
node tools/version.mjs
```

## 構成

| 場所 | 内容 |
|---|---|
| `data/artists.json` | 芸術家 |
| `data/movements.json` | 芸術潮流 |
| `data/relations.json` | 影響、師弟、交流の関係 |
| `data/categories.json` | ジャンルと色、関係の種類 |
| `js/timeline.js` | 年表 |
| `js/movements.js` | 潮流の一覧 |
| `js/graph.js` | つながりの図 |
| `js/detail.js` | 詳細欄 |
| `js/images.js` | 作品画像の読み込み |
| `js/update.js` | サイトの更新の検知と再取得 |
| `js/app.js` | 画面の切り替え、絞り込み、検索 |
| `tools/add-artist.mjs` | 芸術家の追加 |
| `tools/draft.json` | 追加前の下書き |
| `tools/validate-data.mjs` | データの整合性チェック |
| `tools/version.mjs` | `version.json` の更新 |
| `version.json` | バージョン情報（自動生成） |
| `CLAUDE.md` | Claude に追加を頼んだときの作業手順 |

## 芸術家を追加する

流れは、どの方法でも「下書きをつくる → 空欄を埋める → 確かめる → 取り込む」です。下書きに誤りがある間は `data/` に何も書き込まれません。

### 方法1: Claude に頼む

このフォルダを開いた Claude（Claude Code、またはこのフォルダを接続したチャット）に、名前を伝えます。

```
葛飾応為を足して
清水登之と須田国太郎を足して
戦後の女性写真家を5人選んで足して
バウハウスの織物作家を足して。アンニ・アルバースは必ず入れて
```

Claude は `CLAUDE.md` の手順に沿って、下調べ、下書き、確認、取り込みまで行い、追加した人と確度の低い点を報告します。人選を任せたときは、取り込む前に候補を見せます。

### 方法2: 自分で足す

Node.js 20 以降が必要です。

1. **下書きをつくる。** 日本語版Wikipediaの記事名を指定します。複数まとめて指定できます。

   ```
   node tools/add-artist.mjs 清水登之 "田中敦子 (画家)"
   ```

   WikipediaとWikidataから、生没年、国、ジャンル、リンク、登録済みの人との影響・師弟関係の候補を集めて `tools/draft.json` に書きます。同名の記事が複数あるときは候補が表示されるので、記事名を指定し直してください。

2. **空欄を埋める。** `tools/draft.json` を開き、次の項目を書きます。

   | 項目 | 書くこと |
   |---|---|
   | `movements` | 潮流の `id`。`_hints` の「時期の合う潮流」から選びます。先頭が年表で置かれる段になります |
   | `disciplines` | 自動で入った内容を確認します。先頭が色になります |
   | `summary` | 40〜80字ほどの概略。Wikipediaの文章は写さず、自分の言葉で書きます |
   | `works` | 代表作を1〜3点 |
   | `images` | 画像を出す作品。`_hints` の「画像の候補」から選び、題名とWikidataの番号を書きます。なければ `[]` のままにします |
   | `relations` の `note` | 関係の説明。不要な候補は項目ごと消します。登録済みの人との関係を自分で足してもかまいません |

   `_` で始まる項目はメモで、取り込むときに自動で消えます。

3. **確かめる。** 書き漏れやIDの間違いが、直す場所とともに表示されます。

   ```
   node tools/add-artist.mjs --check
   ```

4. **取り込む。** `data/` に追加され、下書きは空に戻ります。

   ```
   node tools/add-artist.mjs --apply
   ```

5. **画面で見る。** `npx serve` で開き、年表の位置とつながりの図を確認します。

Wikipediaに記事がない人や、ネットワークにつながらないときは、`node tools/add-artist.mjs --blank 名前` で空の下書きをつくり、すべて手で書きます。

### 潮流も足したいとき

合う潮流がなければ、`tools/draft.json` の `movements` に足すと、芸術家と一緒に取り込まれます。

```json
{
  "id": "artdeco",
  "name": "アール・デコ",
  "nameEn": "Art Deco",
  "start": 1910,
  "end": 1939,
  "region": "intl",
  "summary": "概要",
  "from": ["artnouveau", "cubism"]
}
```

`region` は `jp`、`intl`、`both` のどれか、`from` はもとになった潮流の `id` です。

### 直す、消す

`data/` のJSONを直接編集し、`node tools/version.mjs` でバージョンを更新してから、`node tools/validate-data.mjs` で確認します。人を消すときは、`relations.json` でその `id` を使っている項目も消してください（残っていれば確認で表示されます）。

## データの書き方

`artists.json` の1人分です。

```json
{
  "id": "hokusai",
  "name": "葛飾北斎",
  "nameEn": "Hokusai",
  "region": "jp",
  "country": "日本",
  "born": 1760,
  "died": 1849,
  "disciplines": ["print", "painting"],
  "movements": ["ukiyoe"],
  "summary": "概略",
  "works": ["冨嶽三十六景"],
  "images": [{ "title": "冨嶽三十六景 神奈川沖浪裏", "wikidata": "Q252485" }],
  "links": [{ "label": "Wikipedia（日本語）", "url": "https://ja.wikipedia.org/wiki/..." }]
}
```

- `died` は存命なら `null` にします。
- `bornNote` と `diedNote` は任意です。`"circa"` は「頃」、`"estimated"` は不詳で、年は年表に置くための仮の値になります。
- `images` は任意です。`wikidata` は作品のWikidata番号で、その項目に登録された画像が表示されます。
- `short` は任意で、図に出す短い名前です。
- ジャンルの `id` は `data/categories.json`、潮流の `id` は `data/movements.json` にあります。

`relations.json` では、`influence`（影響）と `teacher`（師弟）は `source` から `target` へ向かいます。影響を与えた側、師が `source` です。`exchange`（交流）に向きはありません。同じ2人の組は1件にまとめます。

## 作品画像

画像ファイルはこのサイトに保存していません。詳細欄を開いたときに、WikidataとWikimedia Commonsから画像、撮影者、ライセンスを読み込み、出典へのリンクとともに表示します。表示にはインターネット接続が必要です。

載せるのは次のものに限っています。

- 1967年までに亡くなった作家の作品で、Commonsに自由なライセンスで公開されているもの（日本では、この年までに亡くなった作家の著作権は原則として切れています）。ただし、アメリカ、イギリス、フランスなど旧連合国の作家は、戦時加算で保護が延びることがあるため、1957年までを目安にします。1967年に亡くなったホッパーを載せていないのはこのためです
- 建築の写真で、Commonsに自由なライセンスで公開されているもの

ピカソ、ウォーホル、草間彌生など、保護期間が続いている作家の画像は載せていません。個人で見るだけの場合でも、サイトを公開すると私的利用の範囲を超えるためです。作品は参考サイトのリンクから見られます。

## 内容の確度

- 生没年は、最初の268人をWikipediaと、追加した253人をWikidataと、2026年12月22日に照合しました。諸説ある人は「頃」や不詳として扱っています。
- 追加分の師弟・影響関係の一部はWikidataの記載を参考にしました。それ以外の関係の説明、概略、代表作、潮流の年代は、一般的な美術史、音楽史の知識からまとめたもので、1件ずつの出典確認はしていません。公開や引用の前に参考サイトで確かめてください。
- 潮流の年代は目安です。終わりの年は資料によって異なります。
