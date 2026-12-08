// 把 art-source/<主題>/ 的原始 PNG 壓縮成 WebP，放到 site/assets/art/<主題>/。
// 開發用工具（需要 Node.js 與 sharp 套件），不會部署到網站。
// 用法：node tools/optimize-art.mjs healing-v1
// 表情表與圖示表需要先切割：node tools/optimize-art.mjs healing-v1 --slice
import { readdirSync, mkdirSync, existsSync } from 'node:fs';
import { join, basename, extname } from 'node:path';
import sharp from 'sharp';

const theme = process.argv[2];
if (!theme) { console.log('請指定主題 id，例如：node tools/optimize-art.mjs healing-v1'); process.exit(1); }
const SRC = new URL(`../art-source/${theme}/`, import.meta.url).pathname;
const OUT = new URL(`../site/assets/art/${theme}/`, import.meta.url).pathname;

// 各分類輸出寬度（像素），約為手機顯示尺寸的兩倍
const WIDTH = { map: 1024, buildings: 512, fox: 256, characters: 320, adventure: 1200, interiors: 960, furniture: 320, items: 192, icons: 96, fx: 160 };

// 切割表：檔名 → [欄數, 列數, 依序的輸出名稱（由左到右、由上到下）]
const SHEETS = {
  'fox-sheet-moods.png': [3, 2, ['fox-normal', 'fox-happy', 'fox-wink', 'fox-surprised', 'fox-cheer', 'fox-sleepy']],
  'fox-sheet-actions.png': [2, 2, ['fox-reading', 'fox-listening', 'fox-celebrating', 'fox-sleeping']],
  // 圖示表依欄排列（第一欄由上到下）
  'icon-sheet-01.png': [4, 4, ['icon-tab-town', 'icon-tab-learn', 'icon-tab-games', 'icon-tab-me', 'icon-coin', 'icon-xp', 'icon-review', 'icon-menu',
    'icon-speaker', 'icon-play', 'icon-check', 'icon-star', 'icon-lock', 'icon-bookmark', 'icon-backup', 'icon-mistake'], 'column']
};

let total = 0;
for (const group of Object.keys(WIDTH)) {
  const dir = join(SRC, group);
  if (!existsSync(dir)) continue;
  mkdirSync(join(OUT, group), { recursive: true });
  for (const f of readdirSync(dir).filter((x) => extname(x).toLowerCase() === '.png')) {
    const input = join(dir, f);
    const sheet = SHEETS[f];
    if (sheet) {
      const [cols, rows, names, order] = sheet;
      const meta = await sharp(input).metadata();
      const cw = Math.floor(meta.width / cols), ch = Math.floor(meta.height / rows);
      for (let i = 0; i < names.length; i++) {
        const c = order === 'column' ? Math.floor(i / rows) : i % cols;
        const r = order === 'column' ? i % rows : Math.floor(i / cols);
        const out = join(OUT, group, names[i] + '.webp');
        const info = await sharp(input).extract({ left: c * cw, top: r * ch, width: cw, height: ch }).resize({ width: WIDTH[group] }).webp({ quality: 88, alphaQuality: 90 }).toFile(out);
        total += info.size; console.log('✓', names[i], info.size);
      }
      continue;
    }
    const out = join(OUT, group, basename(f, '.png') + '.webp');
    // 建築、家具：先裁掉四周透明邊，theme.json 的 w/h 就等於看得到的建築大小
    const trim = group === 'buildings' || group === 'furniture';
    const buf = trim ? await sharp(input).trim({ threshold: 1 }).png().toBuffer() : input;
    const info = await sharp(buf).resize({ width: WIDTH[group], withoutEnlargement: true }).webp({ quality: 84, alphaQuality: 90 }).toFile(out);
    total += info.size; console.log('✓', f, info.size, `${info.width}×${info.height}`, trim ? `（寬高比 ${(info.width / info.height).toFixed(3)}）` : '');
  }
}
console.log(`完成，共 ${(total / 1024 / 1024).toFixed(2)} MB。接著請更新 site/assets/art/${theme}/theme.json。`);
