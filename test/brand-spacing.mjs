// 使い方: node test/brand-spacing.mjs
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

// index.html から該当関数だけ切り出して評価する（本体をそのまま検証するため）
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const start = html.indexOf('const TORIDOLL_BRANDS');
const end = html.indexOf('function isHeaderPage');
const src = html.slice(start, end);
const mod = new Function(src + '\nreturn { applyBrandSpacing, extract, TORIDOLL_BRANDS };')();
const { applyBrandSpacing, extract, TORIDOLL_BRANDS } = mod;

const cases = [
  ['丸亀製麺JR有楽町駅店',        '丸亀製麺　JR有楽町駅店'],
  ['丸亀製麺 JR有楽町駅店',       '丸亀製麺　JR有楽町駅店'],   // OCRが半角空白を拾った場合
  ['丸亀製麺　ハマサイト',         '丸亀製麺　ハマサイト'],
  ['コナズ珈琲御殿場店',          'コナズ珈琲　御殿場店'],
  ['肉のヤマ牛イオンモール春日部',   '肉のヤマ牛　イオンモール春日部'],
  ['天ぷらまきの新宿三井ビル',      '天ぷらまきの　新宿三井ビル'],  // 「まきの」より長い方を優先
  ['まきの武蔵小山',             'まきの　武蔵小山'],
  ['焼きたてコッペ製パン綾瀬駅北',   '焼きたてコッペ製パン　綾瀬駅北'],
  ['KNOWS COFFEEイオンモール津田沼south', 'KNOWS COFFEE　イオンモール津田沼south'],
  ['丸亀製麺',                  '丸亀製麺'],                 // 店舗名が無ければ空白を足さない
  // トリドール以外は今回対象外（詰めたまま）
  ['晩杯屋野方店',               '晩杯屋野方店'],
  ['晩杯屋 野方店',              '晩杯屋野方店'],
  ['町田商店鴨宮店',             '町田商店鴨宮店'],
  ['がっとん京急鶴見店',          'がっとん京急鶴見店'],
  ['',                        ''],
];

let ng = 0;
for (const [input, want] of cases) {
  const got = applyBrandSpacing(input);
  const ok = got === want;
  if (!ok) ng++;
  console.log(`${ok ? 'OK ' : 'NG '} "${input}" -> "${got}"${ok ? '' : `  (期待: "${want}")`}`);
}

// OCRテキストからの通し確認
const ocr = 'ご報告書\nお客様  丸亀製麺 JR有楽町駅店  様\n施工日時 2026年6月24日 22:00';
const r = extract(ocr);
console.log('\n通し: ', JSON.stringify(r), '->', `${r.dateStr}${r.store}.pdf`);
if (`${r.dateStr}${r.store}.pdf` !== '2026_06_24丸亀製麺　JR有楽町駅店.pdf') { ng++; console.log('NG 通し'); }

console.log(ng === 0 ? '\nすべて期待どおり' : `\n失敗 ${ng}件`);
process.exit(ng === 0 ? 0 : 1);
