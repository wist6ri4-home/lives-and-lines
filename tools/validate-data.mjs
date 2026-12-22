// データ全体の整合性チェック: node tools/validate-data.mjs
import { readData, checkData } from './lib.mjs';
import { versionIsCurrent } from './version.mjs';

const data = readData(), errors = checkData(data);
console.log(`芸術家 ${data.artists.length}人、潮流 ${data.movements.length}件、関係 ${data.relations.length}件`);
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
if (!versionIsCurrent()) { console.error('データに問題はありませんが、version.json が古いままです。node tools/version.mjs を実行してください'); process.exit(1); }
console.log('問題はありません');
