// 使い方: node test/brand-spacing.mjs
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

// brands.js と index.html の該当関数をそのまま評価して検証する
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const brands = fs.readFileSync(path.join(root, 'brands.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const start = html.indexOf('function applyBrandSpacing');
const end = html.indexOf('function isHeaderPage');
const src = brands + '\n' + html.slice(start, end);
const mod = new Function(src + '\nreturn { applyBrandSpacing, extract, TORIDOLL_BRANDS, OTHER_BRANDS };')();
const { applyBrandSpacing, extract, TORIDOLL_BRANDS, OTHER_BRANDS } = mod;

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

  // トリドール以外は半角スペース区切り
  ['晩杯屋野方店',               '晩杯屋 野方店'],            // 晩杯屋はトリドール扱いしない
  ['晩杯屋　野方店',             '晩杯屋 野方店'],
  ['町田商店鴨宮店',             '町田商店 鴨宮店'],
  ['がっとん京急鶴見店',          'がっとん 京急鶴見店'],
  ['三代目鳥メロ錦糸町南口駅前店',  '三代目鳥メロ 錦糸町南口駅前店'],
  ['ラーメン豚山与野本町店',       'ラーメン豚山 与野本町店'],
  ['それゆけ！鶏ヤロー！大山店',    'それゆけ！鶏ヤロー！ 大山店'],
  ['LA COCORICO渋谷',          'LA COCORICO 渋谷'],        // 業態名の中の空白は保つ
  ['コラボ新大久保店',            'コラボ 新大久保店'],
  ['町田商店',                  '町田商店'],

  // 一覧に無い店はそのまま（勝手に区切らない）
  ['鉄板焼きぼうず',             '鉄板焼きぼうず'],
  ['沖縄そばSouAn',            '沖縄そばSouAn'],
  ['らーめん大蒲田店',            'らーめん大蒲田店'],         // 「らーめん」で切ってはいけない
  ['焼肉がんちゃん',             '焼肉がんちゃん'],           // 「焼肉」で切ってはいけない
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
