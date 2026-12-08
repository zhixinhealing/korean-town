# 把 GPT 交付的 healing-v1 素材包整理成 art-source/healing-v1/ 的標準檔名與格式。
# 開發用工具，不會部署到網站。之後再執行：node tools/optimize-art.mjs healing-v1
#
# 用法：python3 tools/prepare-healing-v1.py <解壓縮後的資料夾 1> [資料夾 2 ...]
#   每個資料夾裡面應該有 healing-v1/（GPT 素材包的結構）。
#
# 做的事：
#   1. 角色：裁掉透明邊，放進 512×512 正方形，水平置中、腳底對齊 95%；同一角色的表情用同一個縮放比例。
#   2. 物件表（家具、裝飾、道具，3×3）與介面圖示表（4×4）：依透明區塊切成單張並裁邊，依「由左到右、由上到下」對應清單命名。
#   3. 室內場景、冒險地圖：改成網站使用的檔名（不改內容）。
import json, shutil, sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'art-source' / 'healing-v1'

INTERIOR_ID = {
    'adventure-center': 'adventure', 'bookstore': 'bookstore', 'cafe': 'cafe', 'cinema': 'cinema', 'library': 'library',
    'my-room': 'home', 'record-store': 'records', 'rooftop-garden': 'rooftop', 'shop': 'shop', 'study-room': 'study',
}
EXPRESSIONS = ['neutral', 'happy', 'wink', 'surprised', 'cheer', 'sleepy']
ACTIONS = ['reading', 'listening', 'celebrating', 'sleeping']


def alpha_bbox(im, thr=8):
    a = np.array(im.split()[3])
    ys, xs = np.where(a > thr)
    return (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)


def place(sprite, size=512, scale=None, foot=0.95, max_h=0.9, max_w=0.96):
    """把裁好邊的角色放進正方形畫布；回傳圖片與使用的縮放比例。"""
    w, h = sprite.size
    s = scale if scale else min(size * max_h / h, size * max_w / w)
    s = min(s, size * max_h / h, size * max_w / w)
    nw, nh = max(1, round(w * s)), max(1, round(h * s))
    canvas = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    canvas.alpha_composite(sprite.resize((nw, nh), Image.LANCZOS), ((size - nw) // 2, round(size * foot) - nh))
    return canvas, s


def components(sheet, names, cols, rows):
    """依透明區塊切出物件；把屬於同一格的碎片合併，依格子順序命名。"""
    a = np.array(sheet.split()[3]) > 8
    a = ndimage.binary_dilation(a, iterations=6)  # 讓同一物件的小碎片（光點、花瓣）連在一起
    lab, n = ndimage.label(a)
    W, H = sheet.size
    cells = {}
    for sl in ndimage.find_objects(lab):
        y0, y1, x0, x1 = sl[0].start, sl[0].stop, sl[1].start, sl[1].stop
        if (x1 - x0) * (y1 - y0) < 200:
            continue
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        key = (min(rows - 1, int(cy / (H / rows))), min(cols - 1, int(cx / (W / cols))))
        b = cells.get(key)
        cells[key] = (x0, y0, x1, y1) if not b else (min(b[0], x0), min(b[1], y0), max(b[2], x1), max(b[3], y1))
    out = {}
    for i, name in enumerate(names):
        key = (i // cols, i % cols)
        if key not in cells:
            raise SystemExit(f'找不到第 {i + 1} 個物件（{name}）')
        x0, y0, x1, y1 = cells[key]
        crop = sheet.crop((x0, y0, x1, y1))
        bx = alpha_bbox(crop)
        out[name] = crop.crop(bx)
    return out


def main(dirs):
    roots = [Path(d) / 'healing-v1' for d in dirs]
    log = []
    for r in roots:
        # 角色
        ch = r / 'characters'
        if ch.exists():
            (OUT / 'characters').mkdir(parents=True, exist_ok=True)
            for who in ['fox', 'penguin']:
                sprites = {}
                for e in EXPRESSIONS:
                    p = ch / who / 'expressions' / f'{e}.png'
                    if p.exists():
                        im = Image.open(p).convert('RGBA'); sprites[e] = im.crop(alpha_bbox(im))
                # 表情：同一個縮放比例（以最高的那張為準），大小一致
                if sprites:
                    s = min(512 * 0.9 / max(x.size[1] for x in sprites.values()), 512 * 0.96 / max(x.size[0] for x in sprites.values()))
                    for e, sp in sprites.items():
                        img, _ = place(sp, scale=s); img.save(OUT / 'characters' / f'{who}-{e}.png'); log.append(f'{who}-{e}.png')
                for a in ACTIONS:
                    p = ch / who / 'actions' / f'{a}.png'
                    if p.exists():
                        im = Image.open(p).convert('RGBA'); sp = im.crop(alpha_bbox(im))
                        img, _ = place(sp, max_h=0.92); img.save(OUT / 'characters' / f'{who}-{a}.png'); log.append(f'{who}-{a}.png')
        # 室內場景
        it = r / 'interiors'
        if it.exists():
            (OUT / 'interiors').mkdir(parents=True, exist_ok=True)
            for p in it.glob('*.png'):
                bid = INTERIOR_ID.get(p.stem)
                if bid:
                    shutil.copy(p, OUT / 'interiors' / f'interior-{bid}.png'); log.append(f'interior-{bid}.png')
        # 冒險地圖
        mp = r / 'maps' / 'adventure-course-map.png'
        if mp.exists():
            (OUT / 'adventure').mkdir(parents=True, exist_ok=True)
            shutil.copy(mp, OUT / 'adventure' / 'adventure-course-map.png'); log.append('adventure-course-map.png')
        # 物件表與圖示表
        for sub, group, cols, rows in [('furniture', 'furniture', 3, 3), ('decor', 'furniture', 3, 3), ('items', 'items', 3, 3), ('ui-icons', 'icons', 4, 4)]:
            d = r / sub
            if not d.exists():
                continue
            manifest = json.loads((r / 'assets-manifest.json').read_text())
            for a in manifest['assets']:
                names = a.get('items') or a.get('icons')
                if not names or not (d / a['file']).exists():
                    continue  # 不是這一類的物件表（例如補充包的其他檔案）
                sheet = Image.open(d / a['file']).convert('RGBA')
                parts = components(sheet, names, cols, rows)
                (OUT / group).mkdir(parents=True, exist_ok=True)
                prefix = {'furniture': 'furn-', 'items': 'item-', 'icons': 'icon-'}[group]
                for name, im in parts.items():
                    if group in ('icons', 'items'):  # 圖示與道具放進正方形（四周留 6% 空白），顯示時不變形
                        side = round(max(im.size) * 1.12)
                        sq = Image.new('RGBA', (side, side), (0, 0, 0, 0)); sq.alpha_composite(im, ((side - im.size[0]) // 2, (side - im.size[1]) // 2)); im = sq
                    im.save(OUT / group / f'{prefix}{name}.png'); log.append(f'{prefix}{name}.png {im.size[0]}×{im.size[1]}')
        # 補充包（2026-12-08）：店員角色、商店缺少的 14 件物品、小屋空房間、小鎮總覽地圖、夜晚建築
        sup = [
            ('npcs/shopkeepers-8.png', 'characters', 4, 2, ['npc-bookstore', 'npc-librarian', 'npc-tutor', 'npc-records', 'npc-barista', 'npc-cinema', 'npc-guide', 'npc-shop']),
            ('items/shop-items-14.png', 'furniture', 4, 4, ['furn-floor-lamp', 'furn-curtains', 'furn-record-player', 'furn-coffee-set', 'furn-candle', 'furn-cloud-bed', 'furn-large-desk', 'furn-tall-bookshelf',
                                                         'furn-wall-cream', 'furn-wall-sage', 'furn-floor-oak', 'furn-acc-scarf', 'furn-acc-beret', 'furn-acc-glasses']),
            ('buildings/night-buildings-10.png', 'night-hanok', 5, 2, ['bldg-bookstore-night', 'bldg-library-night', 'bldg-study-night', 'bldg-cinema-night', 'bldg-cafe-night',
                                                                      'bldg-adventure-night', 'bldg-home-night', 'bldg-shop-night', 'bldg-rooftop-night', 'bldg-records-night']),
        ]
        for rel, group, cols, rows, names in sup:
            f = r / rel
            if not f.exists():
                continue
            sheet = Image.open(f).convert('RGBA')
            parts = components(sheet, names, cols, rows)
            (OUT / group).mkdir(parents=True, exist_ok=True)
            for name, im in parts.items():
                if group == 'characters':  # 店員：和學習夥伴一樣放進正方形、腳底對齊
                    im, _ = place(im, max_h=0.92)
                im.save(OUT / group / f'{name}.png'); log.append(f'{group}/{name}.png {im.size[0]}×{im.size[1]}')
        f = r / 'interiors' / 'my-room-empty.png'
        if f.exists():
            (OUT / 'interiors').mkdir(parents=True, exist_ok=True); shutil.copy(f, OUT / 'interiors' / 'interior-home-empty.png'); log.append('interior-home-empty.png')
        f = r / 'maps' / 'town-overview.png'
        if f.exists():  # 小鎮總覽地圖：風格與白天建築不同，先保存、不放上網站（見 ART_SPEC 整合紀錄）
            (OUT / 'town-overview').mkdir(parents=True, exist_ok=True); shutil.copy(f, OUT / 'town-overview' / 'town-overview.png'); log.append('town-overview.png')
    print('\n'.join(log)); print(f'共 {len(log)} 個檔案 → {OUT}')


if __name__ == '__main__':
    if len(sys.argv) < 2:
        print(__doc__ if __doc__ else '用法：python3 tools/prepare-healing-v1.py <資料夾>'); sys.exit(1)
    main(sys.argv[1:])
