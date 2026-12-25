#!/usr/bin/env python3
"""韓文小鎮｜全螢幕地圖 V3：用無視窗 Chrome 的真實滑鼠與觸控輸入檢查（只用假資料、封鎖外部網路）。

用法：python3 -I -X utf8 tools/test-town-map-v3.py [輸出資料夾] [--shots]
瀏覽器控制與假資料沿用 test-town-map-v2.py；其他頁面的回歸在 test-keyboard-map-diary.py。
"""
import importlib.util, json, pathlib, sys, time
from concurrent.futures import ThreadPoolExecutor

HERE = pathlib.Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("v2", HERE / "test-town-map-v2.py")
v2 = importlib.util.module_from_spec(spec); spec.loader.exec_module(v2)
kt, OUT = v2.kt, v2.OUT
MAP = json.loads((kt.SITE / "content/town-map-v3.json").read_text(encoding="utf-8"))
lay_of = lambda key: {**MAP[MAP[key]["base"]], **MAP[key]} if "base" in MAP[key] else MAP[key]
TOWN = json.loads((kt.SITE / "content/town.json").read_text(encoding="utf-8"))["buildings"]
READY = "document.querySelector('.tm-cover.done')&&document.querySelector('.tm-ground').dataset.period&&document.querySelectorAll('a.tm-bd').length===11"
STATE = """const v=document.querySelector('.tm-view'),q=(s)=>{const b=document.querySelector(s).getBoundingClientRect();return[b.left,b.top,b.right,b.bottom].map(Math.round)};
return{l:Math.round(v.scrollLeft),t:Math.round(v.scrollTop),ml:v.scrollWidth-v.clientWidth,mt:v.scrollHeight-v.clientHeight,hash:location.hash,hero:q('.tm-hero'),bub:q('.tm-bubble'),walking:!!document.querySelector('.tm-hero.walking'),text:document.querySelector('.tm-bubble').innerText}"""
COVERED = "const r=s=>document.querySelector(s).getBoundingClientRect(),hit=(a,b)=>a.left<b.right-2&&b.left<a.right-2&&a.top<b.bottom-2&&b.top<a.bottom-2;return [r('.tm-hero'),r('.tm-bubble'),r('.tm-label[data-b=%s]')].filter(a=>[...document.querySelectorAll('.tm-btn')].some(b=>hit(a,b.getBoundingClientRect()))).length"
LOGIC = """const S=await import('/js/core/season.js'),P=await import('/js/core/town-paths.js'),M=await(await fetch('/content/town-map-v3.json')).json(),R=[],ok=(n,c,i)=>R.push({n,c:!!c,i:c?'':String(i??'')});
const D=(s)=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d,12)};
ok('季節依月份：12 個月都對',[1,2,3,4,5,6,7,8,9,10,11,12].map(m=>S.seasonOf(new Date(2026,m-1,15))[1]).join('')==='iipppuuuuuui',[1,2,3,4,5,6,7,8,9,10,11,12].map(m=>S.seasonOf(new Date(2026,m-1,15))[1]).join(''));
const H={'2026-12-24':'christmas','2026-12-27':null,'2026-12-31':'newyear','2027-01-03':'newyear','2027-01-04':null,'2027-02-06':'seollal','2027-02-07':'seollal','2027-02-08':'seollal','2027-02-10':null,'2028-01-27':'seollal','2027-09-15':'chuseok','2026-09-25':'chuseok','2027-10-09':'hangul','2027-06-01':null};
const bad=Object.entries(H).filter(([d,x])=>S.holidayOf(D(d))!==x);ok('節日依日期（含韓國農曆春節、中秋）',!bad.length,JSON.stringify(bad.map(([d])=>[d,S.holidayOf(D(d))])));
ok('手動選季節、關閉節日、錯誤設定退回自動',S.currentLook({mapSeason:'autumn',mapHoliday:'off'},D('2026-12-24')).season==='autumn'&&S.currentLook({mapSeason:'autumn',mapHoliday:'off'},D('2026-12-24')).holiday===null&&S.currentLook({mapSeason:'x',mapHoliday:'y'},D('2026-12-24')).holiday==='christmas');
const A=await import('/js/core/art.js'),A2=A.art();
const G=(o,d)=>{const l=S.currentLook({mapSeason:'auto',mapHoliday:'auto'},D(d)),g=A.townGround(o,l.season,'afternoon',l.holiday);return g?g.url.split('/').pop().split('.webp')[0]:'temp'},W2={'2026-12-17':0,'2026-12-18':1,'2026-12-26':1,'2026-12-27':0,'2026-12-31':0,'2027-01-15':0,'2027-02-07':0};
{const T=A2.theme.townV3,o=T.banner;T.banner={spring:'sp',summer:'su',autumn:'au',winter:'wi','winter-christmas':'xm'};const B=(d)=>{const l=S.currentLook({mapSeason:'auto',mapHoliday:'auto'},D(d));return A.townBanner(l.season,'afternoon',l.holiday).url.split('/').pop().split('?')[0]},X={'2026-04-10':'sp','2026-07-10':'su','2026-10-08':'au','2026-12-17':'wi','2026-12-18':'xm','2026-12-24':'xm','2026-12-26':'xm','2026-12-27':'wi','2026-12-31':'wi','2027-02-07':'wi'},e=Object.entries(X).filter(([d,x])=>B(d)!==x);T.banner=o;ok('自動模式：首頁橫幅依日期換季，聖誕版只在 12/18～26',!e.length,JSON.stringify(e))}
ok('自動模式：聖誕底圖只在 12/18～26 出現',Object.entries(W2).every(([d,x])=>['portrait','landscape'].every(o=>G(o,d).endsWith('-christmas')===!!x)),JSON.stringify(Object.keys(W2).map(d=>[d,G('portrait',d),G('landscape',d)])));
ok('自動模式：四季各用自己的底圖',['04-15 spring','07-15 summer','10-20 autumn'].every(t=>['portrait','landscape'].every(o=>G(o,'2027-'+t.slice(0,5))===o+'-'+t.slice(6)))&&['portrait','landscape'].every(o=>G(o,'2027-01-15')===o+'-winter'));for(const o of ['portrait','landscape','portrait-art','portrait-christmas','landscape-art']){const L=M[o].base?{...M[M[o].base],...M[o]}:M[o],formal=o.includes('-'),ids=['university',...Object.keys(L.buildings)],node=(i)=>i==='university'?L.university.node:'d_'+i,seg=P.segments(L).flatMap(s=>s.pts);
 const bx=ids.map(i=>{const e=i==='university'?L.university:L.buildings[i];if(e.box)return[e.box[0],e.box[1],e.box[0]+e.box[2],e.box[1]+e.box[3]];if(i==='university'){const b=L.university;return[b.x-b.w/2,b.base-b.h,b.x+b.w/2,b.base]}const b=L.buildings[i],a=A2.theme.buildings[i];return[b.x-a.w*b.scale/2,b.base-a.h*b.scale,b.x+a.w*b.scale/2,b.base]});
 let miss=[],hit=[],off=[];for(const a of ids)for(const b of ids){if(a===b)continue;const r=P.routeFrom(L,{x:L.nodes[node(a)][0],y:L.nodes[node(a)][1]},node(b)),e=r&&r[r.length-1],g=L.nodes[node(b)];if(!e||Math.hypot(e.x-g[0],e.y-g[1])>1)miss.push(a+b);
  const len=P.pathLength(r);for(let d=0;d<=len;d+=9){const p=P.pointAt(r,d);if(!seg.some(q=>Math.hypot(q.x-p.x,q.y-p.y)<14))off.push([a,b,p.x|0,p.y|0]);if(bx.some(q=>p.x>q[0]+8&&p.x<q[2]-8&&p.y>q[1]+20&&p.y<q[3]))hit.push([a,b,p.x|0,p.y|0])}}
 ok(o+'：110 組路線都走得到、都在路上、不穿過建築',!miss.length&&!off.length&&!hit.length,JSON.stringify([miss.slice(0,2),off.slice(0,2),hit.slice(0,2)]));
 const mid=P.pointAt(P.route(L,node('library'),node('shop')),200),r=P.routeFrom(L,mid,node('home'));ok(o+'：半路改目的地，從原地接著走',Math.hypot(r[0].x-mid.x,r[0].y-mid.y)<1&&r.slice(1).every((p,i)=>Math.hypot(p.x-r[i].x,p.y-r[i].y)<60));
 ok(o+'：建築、大學城都在底圖內且互不重疊',bx.every(q=>q[0]>=0&&q[1]>=0&&q[2]<=L.width&&q[3]<=L.height)&&bx.every((a,i)=>bx.slice(i+1).every(b=>a[2]<=b[0]||b[2]<=a[0]||a[3]<=b[1]||b[3]<=a[1])),JSON.stringify(bx));
 if(!L.university.sign)ok(o+'：大學城在最頂端',Math.min(...bx.map(q=>q[1]))===bx[0][1]);
 ok(o+'：主要道路是彎的',P.segments(L).filter(s=>{const a=s.pts[0],b=s.pts[14],m=s.pts[7];return Math.hypot(m.x-(a.x+b.x)/2,m.y-(a.y+b.y)/2)>1.5}).length>=(formal?14:18));
 if(formal){const lit=['spring','summer','autumn','winter'].flatMap(s=>[A.townGround(o.split('-')[0],s,'afternoon',null),A.townGround(o.split('-')[0],s,'afternoon','christmas')]).filter(g=>g&&g.map===o);let bad=[];for(const g of lit){const i=new Image();i.src=g.url;await i.decode().catch(()=>bad.push(g.url));if(Math.abs(i.naturalWidth/i.naturalHeight/(L.width/L.height)-1)>.02)bad.push(g.url)}ok(o+'：正式底圖都讀得到、比例和座標一致',lit.length&&!bad.length,bad)}}
return R"""

_get = kt.H.do_GET
def do_GET(self):  # 模擬樣式檔晚到
    if "town-map.css" in self.path and self.headers.get("User-Agent") == "kt-slow-css": time.sleep(2.5)
    _get(self)
kt.H.do_GET = do_GET


def run(job):
    w, part = job
    touch, h = w < 900, 812 if w < 400 else 1024 if w < 900 else 900
    lay = "portrait" if touch else "landscape"; key = "portrait-christmas" if touch else "landscape-art"; L = lay_of(key)  # 測試固定用聖誕節（正式底圖）開始
    R = []; ok = lambda n, c, i="": R.append({"n": n, "c": bool(c), "i": "" if c else str(i)[:400]})
    g = v2.Page(w, h, touch)
    st = lambda: g.js(STATE)
    look = lambda **kw: g.js(f"const s=await import('/js/core/store.js');await s.saveSettings({json.dumps(kw)})")
    def load(path="/#/map"):
        g.cmd("Page.navigate", url="about:blank"); g.cmd("Page.navigate", url=kt.BASE + path)
        why = 'return [location.hash,document.body.innerText.slice(0,200),[...document.querySelectorAll(\"a.tm-bd\")].length,document.querySelector(\".tm-ground\")?.dataset.period,window.__errs]'  # 舊版 Python 的 f-string 裡不能有反斜線
        if not g.until(READY, 14): raise RuntimeError(f"地圖 14 秒內沒準備好：{g.js(why)}")
    def tap(sel):
        x, y = g.js(f"const e=document.querySelector({json.dumps(sel)});if(e.closest('.tm-panel'))e.scrollIntoView({{block:'center'}});const b=e.getBoundingClientRect();return[b.left+b.width/2,b.top+b.height/2]")
        if touch: g.tap(x, y)
        else: g.mouse("mouseMoved", x, y, buttons=0, button="none"); g.mouse("mousePressed", x, y); g.mouse("mouseReleased", x, y, buttons=0)
        time.sleep(.12)
    def back():  # 等目前這頁畫好再返回（極快速切頁會疊畫是 V3 之前就有的現象，不在這裡測）
        g.until("!document.querySelector('main .loading')&&document.querySelector('main').innerText.length>40"); time.sleep(.12); g.js("location.hash='#/map'"); g.until(READY); time.sleep(.15)
    def pick(group, v, key):  # 在「季節・時間」面板選一個，等畫面換好
        if not g.js("return !document.querySelector('.tm-panel').hidden"): tap("[data-open=look]")
        tap(f".tp-group [aria-label='{group}'] [data-v={v}]"); return g.until(key, 6)
    cls = lambda c: f"document.querySelector('.tm-frame').classList.contains('{c}')"
    move = lambda dx, dy: (g.swipe if touch else g.drag)(w / 2, h / 2, dx, dy)
    shot = lambda n: (time.sleep(.6), g.shot(f"{n}-{w}"))
    try:
        g.cmd("Page.navigate", url=kt.BASE + "/#/study"); g.until("document.querySelector('.menu-card')", 12); g.js(v2.SEED); look(mapSeason="winter", mapHoliday="christmas"); before = g.js(v2.DUMP)
        if part == 1:
            if w in (1440, 375): R.extend(g.js(LOGIC))
            g.cmd("Page.navigate", url="about:blank"); g.cmd("Page.navigate", url=kt.BASE + "/#/")
            ok("首頁：有今日一篇、任務、小鎮入口，沒有內嵌地圖", g.until("document.querySelector('.town-enter')&&document.querySelector('.today-card')&&document.querySelector('.tasks')", 12) and not g.js("return document.querySelector('.map-v2,.tm-page')"))
            ok("首頁沒有水平溢出", g.js("return document.documentElement.scrollWidth<=innerWidth")); shot("home")
            # 首頁橫幅：跟著地圖的季節、節日與時間
            home = lambda js="": (g.js(js + ";location.hash='#/study';await new Promise(r=>setTimeout(r,500));location.hash='#/'"), g.until("document.querySelector('.town-enter')&&document.querySelector('.guide')", 8), time.sleep(.3))
            pic = lambda name: g.until(f"document.querySelector('.te-banner img')?.src.includes('{name}')&&document.querySelector('.te-banner img').naturalWidth>300", 6)
            for sid, zh in (("spring", "春"), ("summer", "夏"), ("autumn", "秋"), ("winter", "冬")):
                look(mapSeason=sid, mapHoliday="off", timeMode="afternoon"); home()
                ok(f"首頁橫幅：{zh}天顯示{zh}的圖，不再疊夥伴", pic(f"banner-{sid}.webp") and g.js(f"const e=document.querySelector('.town-enter'),r=e.querySelector('.te-banner').getBoundingClientRect();return !e.querySelector('.te-hero')&&e.innerText.includes('{zh}天的小鎮')&&e.getAttribute('aria-label').includes('{zh}天')&&r.height>=120&&r.height<=380&&Math.abs(r.width-e.clientWidth)<=1&&r.right<=innerWidth&&getComputedStyle(e.querySelector('.te-tint')).opacity==='0'"))
                g.js("document.querySelector('.town-enter').scrollIntoView({block:'center'})"); shot(f"home-{sid}")
            look(mapSeason="autumn", timeMode="night"); home(); ok("首頁橫幅：夜晚疊上和地圖相同的夜色", pic("banner-autumn.webp") and g.js("const A=await import('/js/core/art.js');return +getComputedStyle(document.querySelector('.te-tint')).opacity===A.lighting().night.opacity&&A.lighting().night.opacity>0")); g.js("document.querySelector('.town-enter').scrollIntoView({block:'center'})"); shot("home-autumn-night")
            slotb = "const b=(await import('/js/core/art.js')).art().theme.townV3.banner;%s"
            look(mapSeason="winter", mapHoliday="christmas", timeMode="afternoon"); home()
            ok("首頁橫幅：聖誕節顯示聖誕版", pic("banner-winter-christmas.webp") and g.js("return document.querySelector('.town-enter').innerText.includes('聖誕節限定')")); g.js("document.querySelector('.town-enter').scrollIntoView({block:'center'})"); shot("home-christmas")
            look(timeMode="night"); home(); pic("banner-winter-christmas.webp"); g.js("document.querySelector('.town-enter').scrollIntoView({block:'center'})"); shot("home-christmas-night")
            look(mapHoliday="newyear", timeMode="afternoon"); home(); ok("首頁橫幅：其他節日用當季的圖", pic("banner-winter.webp"))
            look(mapHoliday="christmas"); home()
            ok("首頁不下載地圖底圖；橫幅大小符合螢幕", pic("banner-winter-christmas.webp") and not g.js("return performance.getEntriesByType('resource').some(e=>/map\\/v3\\/|map-town/.test(e.name))") and g.js("const i=document.querySelector('.te-banner img');return i.currentSrc.includes('-s.webp')") == (w != 768), g.js("return [document.querySelector('.te-banner img').currentSrc,devicePixelRatio]"))
            WIN = "[...document.querySelectorAll('.guide-card img')].map(i=>i.getAttribute('src'))"
            GOT = "performance.getEntriesByType('resource').filter(e=>/buildings\\/.*(cafe|records|cinema|library|bookstore)/.test(e.name)).map(e=>e.name.split('/').pop())"
            look(guideCollapsed=True); g.js("performance.clearResourceTimings()"); home(); home(); time.sleep(.7)
            ok("導覽清單收合時，再次回首頁也不下載清單的建築圖", g.js(f"return document.querySelector('#guide-body').hidden&&document.querySelectorAll('.guide-card img').length===10&&{WIN}.every(u=>!u)&&!{GOT}.length"), g.js(f"return {GOT}"))
            g.js("document.querySelector('.guide .task-toggle').click();document.querySelector('.guide').scrollIntoView()")
            ok("展開導覽清單才載入，十張都顯示", g.until("(a=>a.length===10&&a.every(i=>{i.scrollIntoView();return i.complete&&i.naturalWidth}))([...document.querySelectorAll('.guide-card img')])", 8), g.js(f"return {WIN}"))
            g.js("const b=document.querySelector('.guide .task-toggle');b.click();b.click()"); ok("收合再展開，圖片仍在", g.js(f"return {WIN}.length===10&&{WIN}.every(Boolean)")); look(guideCollapsed=False); home()
            ok("冬天：導覽清單十棟都用冬版外觀", g.js(f"const a={WIN};return a.length===10&&a.every(u=>u.includes('buildings/v3/')&&u.includes('-winter.webp'))"), g.js(f"return {WIN}"))
            look(mapSeason="spring"); home(); ok("春天：導覽清單維持原本外觀", g.js(f"const a={WIN};return a.length===10&&a.every(u=>u&&!u.includes('-winter'))")); look(mapSeason="winter", guideCollapsed=True)
            look(mapHoliday="christmas"); home(slotb % "delete b.winter;delete b['winter-christmas']"); ok("首頁橫幅：沒有登記圖時沿用原本的建築小場景", g.js("const s=document.querySelector('.te-scene');return !s.classList.contains('te-banner')&&s.querySelectorAll('img').length>=3&&!!s.querySelector('.te-hero')")); g.js("document.querySelector('.town-enter').scrollIntoView({block:'center'})"); shot("home-temp")
            look(mapHoliday="off"); home(slotb % "b.winter='map/banner/none.webp'"); ok("首頁橫幅：圖讀不到時退回建築小場景，入口仍可用", g.until("!document.querySelector('.te-banner')&&document.querySelectorAll('.te-scene img').length>=3", 6))
            ok("首頁橫幅：各季節都沒有水平溢出", g.js("return document.documentElement.scrollWidth<=innerWidth"))
            load(); pick("季節", "summer", cls("s-summer")); g.js("location.hash='#/'"); ok("在地圖換季節後回首頁，橫幅跟著換", pic("banner-summer.webp"))
            # 真實路徑：全部自動，用今天的日期決定（與地圖同一套規則）
            look(mapSeason="auto", mapHoliday="auto"); home(); ok("全部自動：橫幅和今天地圖的季節、節日一致", g.js("const S=await import('/js/core/season.js'),A=await import('/js/core/art.js'),l=S.currentLook({mapSeason:'auto',mapHoliday:'auto'}),x=(u)=>u.split('/').pop().split('?')[0].replace(/^(banner|portrait|landscape)-/,''),i=document.querySelector('.te-banner img').src;return x(i)===x(A.townGround('landscape',l.season,'afternoon',l.holiday).url)"))
            x, y = g.js("const e=document.querySelector('.te-banner');e.scrollIntoView({block:'center'});const b=e.getBoundingClientRect();return[b.left+b.width/2,b.top+b.height/2]")
            if touch: g.tap(x, y)
            else: g.mouse("mouseMoved", x, y, buttons=0, button="none"); g.mouse("mousePressed", x, y); g.mouse("mouseReleased", x, y, buttons=0)
            ok("點橫幅圖片可以進入地圖", g.until("location.hash==='#/map'&&" + READY, 12))
            ok("首頁操作後學習資料完全沒變", g.js(v2.DUMP) == before); ok("首頁全程沒有程式錯誤", not g.js("return __errs.length"), g.js("return __errs"))
        elif part == 3:
            g.js("sessionStorage.removeItem('kt:map-spot')"); look(mapSeason="winter", mapHoliday="christmas", timeMode="auto")
            g.cmd("Page.navigate", url="about:blank"); g.cmd("Page.navigate", url=kt.BASE + "/#/"); g.until("document.querySelector('.town-enter')&&document.querySelector('.guide')", 12)
            g.js("document.querySelector('.town-enter').scrollIntoView({block:'center'})"); tap(".te-go"); ok("點入口進入全螢幕地圖", g.until("location.hash==='#/map'&&" + READY, 12))
            s = st(); ok("地圖鋪滿整個畫面，狀態列與底部選單收起", g.js("const r=document.querySelector('.tm-view').getBoundingClientRect();return r.left===0&&r.top===0&&r.right===innerWidth&&r.bottom===innerHeight&&getComputedStyle(document.querySelector('#hud')).display==='none'&&getComputedStyle(document.querySelector('#tabbar')).display==='none'&&document.documentElement.scrollWidth<=innerWidth"))
            ok("版面正確：" + ("直立、可上下拖曳" if touch else "橫式、左右拖曳"), g.js("return document.querySelector('.tm-ground').dataset.layout") == lay and (s["mt"] > 150 if touch else s["ml"] > 300 and s["mt"] <= 2), s)
            ok("剛進地圖：夥伴與泡泡完整在畫面內", all(0 <= b[0] and b[2] <= w and 0 <= b[1] and b[3] <= h for b in (s["hero"], s["bub"])), s)
            ok("用 M 的正式底圖；圖裡沒畫的四棟疊上插畫，都載入", g.js("const i=[...document.querySelectorAll('img.tm-pic')],G=document.querySelector('.tm-ground');return G.dataset.art==='image'&&G.dataset.map===%s&&i.length===4&&i.every(x=>x.naturalWidth>0)&&document.querySelectorAll('a.tm-bd.painted').length===7" % json.dumps(key)))
            PICS = "return [...document.querySelectorAll('img.tm-pic')].map(i=>i.getAttribute('src'))"
            ok("聖誕節：疊上的四棟都用冬版", all("-winter.webp" in u for u in g.js(PICS)), g.js(PICS))
            ok("點擊範圍至少 48px、名牌小於 32px 高且在底圖內", g.js("const w=document.querySelector('.tm-world').getBoundingClientRect();return [...document.querySelectorAll('a.tm-bd,.tm-btn,.tm-back')].every(a=>a.offsetWidth>=48&&a.offsetHeight>=48)&&[...document.querySelectorAll('.tm-label')].every(a=>{const b=a.getBoundingClientRect();return b.height<32&&b.left>=w.left&&b.right<=w.right})"))
            look(mapSeason="winter", mapHoliday="off"); load()
            # 四季都有正式圖：拿掉登記，模擬沒有圖
            ok("一般冬天：用沒有聖誕裝飾的底圖", g.js("const G=document.querySelector('.tm-ground');return G.dataset.map==='%s-art'&&G.querySelector('img').src.includes('%s-winter.webp')" % (lay, lay))); shot("winter-plain")
            ok("一般冬天：疊上的四棟都用冬版", len(g.js(PICS)) == 4 and all("-winter.webp" in u for u in g.js(PICS)), g.js(PICS))
            pick("小鎮時間", "night", cls("t-night")); ok("冬天夜晚：仍是冬版，並調暗", all("-winter.webp" in u for u in g.js(PICS)) and "brightness" in g.js("return getComputedStyle(document.querySelector('img.tm-pic')).filter"), g.js(PICS)); shot("winter-night")
            pick("季節", "spring", cls("s-spring")); ok("換到春天夜晚：四棟回到原本的夜晚插畫", all("-winter" not in u and "-night" in u for u in g.js(PICS)), g.js(PICS)); look(mapSeason="winter", mapHoliday="off", timeMode="auto"); load()
            g.js("const A=await import('/js/core/art.js');A.art().theme.townV3.ground={};location.hash='#/study';await new Promise(r=>setTimeout(r,400));location.hash='#/map'"); g.until(READY + "&&document.querySelector('.tm-ground').dataset.art==='temp'", 9)
            ok("還沒有正式圖的季節：用暫用底圖與原本的座標", g.js("const G=document.querySelector('.tm-ground');return G.dataset.art==='temp'&&G.dataset.map===G.dataset.layout&&document.querySelectorAll('img.tm-pic').length===10&&!!document.querySelector('a.tm-bd[data-b=university] .campus')"))
            ok("暫用底圖畫滿、沒有空白", g.js("const c=document.querySelector('.tm-ground canvas'),x=c.getContext('2d');for(let i=1;i<20;i++)for(let j=1;j<20;j++)if(x.getImageData(c.width*i/20|0,c.height*j/20|0,1,1).data[3]!==255)return false;return c.width*c.height<=9.1e6")); shot("temp"); look(mapSeason="winter", mapHoliday="christmas"); load()
            ok("捲到任何位置，名牌與標記都不會蓋住按鈕", g.js("const v=document.querySelector('.tm-view'),b=[...document.querySelectorAll('.tm-btn,.tm-back')],T=v.scrollTop,L=v.scrollLeft;let bad=0;for(let s=0;s<=1;s+=.01){v.scrollTop=s*(v.scrollHeight-v.clientHeight);v.scrollLeft=s*(v.scrollWidth-v.clientWidth);for(const e of b){const r=e.getBoundingClientRect();for(const x of [.15,.35,.5,.65,.85])if(!e.contains(document.elementFromPoint(r.left+r.width*x,r.top+r.height/2)))bad++}}v.scrollTop=T;v.scrollLeft=L;return bad") == 0)
            shot("map")
            # 拖曳
            a = st(); move(*((0, -200) if touch else (-240, 0))); time.sleep(.2); b = st()
            ok("拖曳會移動地圖，不會誤開建築", (b["t"] - a["t"] > 60 if touch else b["l"] - a["l"] > 150) and b["hash"] == "#/map" and not b["walking"], (a, b))
            for sign, name in ((1, "起點"), (-1, "終點")):
                for _ in range(12 if touch else 4): move(*((0, sign * 330) if touch else (sign * (w / 2 - 20), 0)))
                time.sleep(.15); s = st(); p, m = (s["t"], s["mt"]) if touch else (s["l"], s["ml"]); ok(f"拖到{name}會停在邊界", abs(p - (0 if sign > 0 else m)) <= 1, s)
            if not touch:
                a = st(); g.cmd("Input.dispatchMouseEvent", type="mouseWheel", x=w / 2, y=h / 2, deltaX=0, deltaY=-300); time.sleep(.3); ok("一般滾輪也能左右移動地圖", st()["l"] < a["l"] - 100)
            if touch:
                move(150, 0); time.sleep(.3); ok("往旁邊滑不會離開地圖", st()["hash"] == "#/map")
            # 走路
            load(); tap("[data-open=port]"); shot("panel-port"); tap(".tp-port[data-tp=bookstore]"); s = st()
            ok("快速傳送：面板關閉、不走路、留在地圖", g.js("return document.querySelector('.tm-panel').hidden") and not s["walking"] and "도착" in s["text"] and s["hash"] == "#/map", s)
            g.js("window.__log=[];const f=()=>{const v=document.querySelector('.tm-view'),x=document.querySelector('.tm-hero');if(v&&x){const b=x.getBoundingClientRect(),k=Number(document.querySelector('.tm-world').style.getPropertyValue('--k'));__log.push([(b.left+b.width/2+v.scrollLeft)/k,(b.bottom+v.scrollTop)/k,document.querySelector('.tm-bubble').innerText,location.hash])}requestAnimationFrame(f)};f()")
            tgt = "cafe"; tap(f"a.tm-bd[data-b={tgt}]"); ok("點建築：夥伴走路、韓文泡泡", g.until("document.querySelector('.tm-hero.walking')", 2) and "카페에 가요!" in st()["text"]); time.sleep(.5); g.shot(f"walking-{w}")
            ok("走到後進入場景", g.until("location.hash==='#/talk'", 6)); log = [x for x in g.js("return __log") if x[3] == "#/map"]; step = [((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2) ** .5 for a, b in zip(log, log[1:])]; d = L["nodes"]["d_" + tgt]
            ok("連續走動、停在咖啡廳門口", max(step) < 140 and sum(x > .4 for x in step) >= 8 and abs(log[-1][0] - d[0]) < 4 and abs(log[-1][1] - d[1]) < 8, (max(step), log[-1]))
            g.until("document.querySelector('.page-head .back')"); ok("場景的返回鍵回到地圖", g.js("return document.querySelector('.back').getAttribute('href')") == "#/map"); g.js("document.querySelector('.back').click()"); g.until(READY); time.sleep(.2); s = st()
            ok("回到地圖：夥伴還在咖啡廳門口、看得到", 0 <= s["hero"][0] and s["hero"][2] <= w and 0 <= s["hero"][1] and s["hero"][3] <= h, s)
            tap("a.tm-bd[data-b=cafe]"); ok("已在門口：再點一次直接進去", g.until("location.hash==='#/talk'", .9)); back()
            g.js("document.querySelector('a.tm-bd[data-b=shop]').click()"); time.sleep(.35); move(*((0, -90) if touch else (-90, 0))); time.sleep(3.2); s = st(); ok("走路途中拖曳：停下來，不會突然換頁", s["hash"] == "#/map" and not s["walking"], s)
            g.js("document.querySelector('a.tm-bd[data-b=adventure]').click()"); time.sleep(.3); g.js("document.querySelector('a.tm-bd[data-b=home]').click()"); ok("走路途中改點另一棟：改去新的那棟", g.until("location.hash==='#/home'", 6)); back()
            g.js("document.querySelector('a.tm-bd[data-b=library]').click()"); time.sleep(.3); g.js("location.hash='#/'"); time.sleep(3); ok("走路途中離開：不會被拉走", g.js("return location.hash") == "#/")
            g.js("location.hash='#/study'"); g.until("document.querySelector('.page-head .back')"); ok("從首頁進的頁面，返回鍵仍回首頁", g.js("return document.querySelector('.back').getAttribute('href')") == "#/")
            after = g.js(v2.DUMP); ok("地圖操作後學習資料完全沒變", after == before, (before[:150], after[:150]))
            ok("全程沒有程式錯誤", not g.js("return __errs.length"), g.js("return __errs"))
            # 網路慢、樣式檔比程式晚到時直接開地圖，也不能壞掉
            g.cmd("Network.enable"); g.cmd("Network.setCacheDisabled", cacheDisabled=True); g.cmd("Network.setUserAgentOverride", userAgent="kt-slow-css")
            g.cmd("Page.navigate", url="about:blank"); g.cmd("Page.navigate", url=kt.BASE + "/#/map")
            ok("樣式檔晚 2.5 秒才到：地圖仍正常顯示", g.until(READY, 14) and not g.js("return !!document.querySelector('.error-card')"), g.js("return document.querySelector('#app').innerText.slice(0,120)"))
        else:
            load(); bad = []
            for b in TOWN:
                g.js(f"document.querySelector('a.tm-bd[data-b={b['id']}]').click()")
                if not g.until(f"location.hash==='{b['route']}'", 5): bad.append(b["id"])
                back()
            ok("十棟都走得到正確的場景", not bad, bad); bad = []
            for i in [*L["buildings"], "university"]:
                g.js("document.querySelector('.tm-panel').hidden&&document.querySelector('[data-open=port]').click()"); g.js(f"document.querySelector('.tp-port[data-tp={i}]').click()"); time.sleep(.06); s = st()
                lb = g.js(f"const b=document.querySelector('.tm-label[data-b={i}]').getBoundingClientRect();return[b.left,b.top,b.right,b.bottom]")
                if not (s["hero"][0] >= 0 and s["hero"][2] <= w and s["hero"][3] <= h and s["bub"][0] >= 0 and s["bub"][2] <= w and s["bub"][3] <= h + 1 and lb[0] >= 0 and lb[2] <= w and s["bub"][1] >= 0 and (s["hero"][2] <= lb[0] or s["hero"][0] >= lb[2] or s["hero"][1] >= lb[3] - 8 or s["hero"][3] <= lb[1]) and g.js(COVERED % i) == 0): bad.append((i, s["hero"], s["bub"], lb))
            ok("傳送十一處：夥伴、泡泡、名牌都完整，不互相蓋住、也不被按鈕擋住", not bad, bad[:2]); g.shot(f"last-{w}")
            mk = "const m=(i,c)=>!!document.querySelector(`[data-marks=${i}] .${c}`);return[m('bookstore','mk-task'),m('bookstore','mk-new'),m('study','mk-task'),document.querySelectorAll('.mk').length]"
            ok("任務標記依實際狀態", g.js(mk) == [True, True, True, 3], g.js(mk))
            # 季節、節日、日夜
            for v in ("spring", "summer", "autumn", "winter"):
                ok(f"手動切換季節：{v}", pick("季節", v, cls("s-" + v) + f"&&document.querySelector('.tm-ground').dataset.season==='{v}'") and g.js("return document.querySelector('.tm-ground').dataset.art") == "image")
                if v == "spring": shot("panel-look")
                g.js("document.querySelector('.tp-close').click()"); shot("season-" + v)
            texts = []
            for v in ("christmas", "newyear", "hangul", "seollal", "chuseok"):
                ok(f"節日限定：{v} 有裝飾", pick("節日限定", v, cls("f-" + v)) and g.js("return document.querySelector('.tm-fest').children.length>=5")); texts.append(st()["text"])
            ok("五個節日台詞都不同", len(set(texts)) == 5, texts); g.js("document.querySelector('.tp-close').click()"); shot("fest-chuseok")
            ok("節日可以關閉", pick("節日限定", "off", "document.querySelector('.tm-fest').children.length===0"))
            lines = []
            for v in ("morning", "afternoon", "evening", "night"): pick("小鎮時間", v, f"document.querySelector('.tm-ground').dataset.period==='{v}'"); lines.append(st()["text"])
            ok("四個時段台詞都不同", len(set(lines)) == 4, lines); time.sleep(.6)
            ok("冬天夜晚：建築用調暗的冬版、星月與燈光亮起", g.js("const o=(s)=>Number(getComputedStyle(document.querySelector(s)).opacity);return o('.tm-sky')===1&&o('.tm-glows')===1&&[...document.querySelectorAll('img.tm-pic')].length>=4&&[...document.querySelectorAll('img.tm-pic')].every(i=>i.src.includes('-winter')&&getComputedStyle(i).filter.includes('brightness'))"))
            pick("節日限定", "christmas", cls("f-christmas")); g.js("document.querySelector('.tp-close').click()"); shot("night-winter-christmas")
            load(); ok("季節、節日、時間重開後都記住", g.until(f"{cls('s-winter')}&&{cls('f-christmas')}&&{cls('t-night')}", 3))
            g.js("location.hash='#/'"); g.until("document.querySelector('.town-enter')"); ok("首頁入口跟著季節與時間", g.js("const c=document.querySelector('.town-enter').classList;return c.contains('s-winter')&&c.contains('t-night')")); back()
            # 大學城：軟鎖定與自由模式
            g.js("sessionStorage.removeItem('kt:map-spot')"); load(); g.js("document.querySelector('a.tm-bd[data-b=university]').click()")
            ok("走到大學城會打開學年選單，不換頁", g.until("document.querySelector('.uni-year')", 6) and g.js("return location.hash") == "#/map")
            y = "return[...document.querySelectorAll('.uni-year')].map(b=>(b.classList.contains('on')?'O':'')+(b.classList.contains('locked')?'L':''))"
            ok("沒有程度紀錄：建議一年級，二到四年級軟鎖定", g.js(y) == ["O", "L", "L", "L"], g.js(y)); g.until("document.querySelector('.uni-lesson')"); shot("university")
            tap("[data-year='2']"); ok("點鎖定的學年：先提醒，還沒切換", g.js("return !!document.querySelector('.uni-ask')") and g.js(y)[0] == "O"); shot("university-ask")
            tap(".uni-ask .btn-ghost"); ok("先不要：維持一年級", g.js("return !document.querySelector('.uni-ask')") and g.js(y)[0] == "O")
            tap("[data-year='2']"); tap(".uni-ask .btn-primary"); ok("去看看：可以進二年級，名牌更新、只列初中級與中級教材", g.until("document.querySelector('.uni-year.on')?.dataset.year==='2'&&document.querySelector('.uni-lesson')", 3) and g.js("return document.querySelector('.tm-label[data-b=university] em').textContent==='2학년'&&[...document.querySelectorAll('.uni-lesson')].every(a=>/・(初中級|中級)・/.test(a.textContent))"))
            tap("#uni-free"); ok("自由模式：沒有鎖定", g.until("!document.querySelector('.uni-year.locked')", 2)); tap("[data-year='4']")
            ok("自由模式：直接選四年級；沒有教材時老實說明", g.until("document.querySelector('.uni-year.on')?.dataset.year==='4'", 2) and g.js("return !document.querySelector('.uni-ask')&&document.querySelector('.uni-list').innerText.includes('還沒有每日教材')"))
            ok("面板完整在畫面內、按鈕至少 48px", g.js("const r=document.querySelector('.tm-panel').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight&&[...document.querySelectorAll('.tm-panel button:not([hidden])')].every(b=>b.offsetHeight>=48)"))
            for t in ("rawKeyDown", "keyUp"): g.cmd("Input.dispatchKeyEvent", type=t, key="Escape", code="Escape", windowsVirtualKeyCode=27)
            ok("Esc 關閉面板", g.js("return document.querySelector('.tm-panel').hidden"))
            g.js("const s=await import('/js/core/store.js');await s.saveProfile({levels:{overall:3}});await s.saveSettings({uniFree:false,uniYear:null})"); load("/#/map?open=university")
            ok("程度中級：建議二年級", g.until("document.querySelector('.uni-year')", 4) and g.js(y) == ["", "O", "L", "L"], g.js(y)); ok("學年名稱：初級、中級、中高級、高級", g.js("return [...document.querySelectorAll('.uni-year span')].map(x=>x.textContent)") == ["基礎恢復・初級", "初中級・中級", "中高級", "高級"], g.js("return [...document.querySelectorAll('.uni-year span')].map(x=>x.textContent)"))
            g.js("const s=await import('/js/core/store.js');await s.saveProfile({levels:{overall:4}})"); load("/#/map?open=university"); ok("程度中高級：建議三年級，只有四年級軟鎖定", g.until("document.querySelector('.uni-year')", 4) and g.js(y) == ["", "", "O", "L"], g.js(y)); g.js("document.querySelector('.tp-close').click()")
            # 轉向、減少動態、鍵盤、缺圖
            mid = "const v=document.querySelector('.tm-view');return (v.scrollLeft+v.clientWidth/2)/document.querySelector('.tm-world').offsetWidth"; m0 = g.js(mid)
            g.cmd("Emulation.setDeviceMetricsOverride", width=812 if w < 400 else h, height=375 if w < 400 else w, deviceScaleFactor=1, mobile=touch); other = "landscape" if w < 1000 and touch else ("portrait" if h < 900 else "landscape")
            ok("旋轉螢幕：換成合適的版面、沒有空白", g.until(f"document.querySelector('.tm-ground').dataset.layout==='{other}'&&document.querySelector('.tm-view').scrollWidth>=document.querySelector('.tm-view').clientWidth&&document.querySelector('.tm-world').offsetHeight>=document.querySelector('.tm-view').clientHeight-1&&document.querySelector('.tm-world').offsetWidth>=document.querySelector('.tm-view').clientWidth-1", 5), g.js("const v=document.querySelector('.tm-view'),d=document.querySelector('.tm-world');return [innerWidth,innerHeight,document.querySelector('.tm-ground').dataset.layout,v.clientWidth,v.clientHeight,v.scrollWidth,d.offsetWidth,d.offsetHeight]"))
            if not touch: m1 = g.js(mid); ok("改變視窗大小：畫面中心留在原來的地方", abs(m1 - m0) < .02, [m0, m1])
            shot("rotated")
            g.cmd("Emulation.setDeviceMetricsOverride", width=w, height=h, deviceScaleFactor=2 if touch else 1, mobile=touch); g.until(f"document.querySelector('.tm-ground').dataset.layout==='{lay}'", 5); time.sleep(.3)
            g.js("document.querySelector('a.tm-bd[data-b=records]').focus()")
            for t in ("rawKeyDown", "char", "keyUp"): g.cmd("Input.dispatchKeyEvent", type=t, key="Enter", code="Enter", windowsVirtualKeyCode=13, text="\r" if t == "char" else "")
            ok("鍵盤 Enter 可以前往", g.until("location.hash==='#/records'", 6)); back()
            g.cmd("Emulation.setEmulatedMedia", features=[{"name": "prefers-reduced-motion", "value": "reduce"}]); g.js("document.querySelector('a.tm-bd[data-b=home]').click()"); ok("減少動態效果：不走路，直接進去", g.until("location.hash==='#/home'", .8)); g.cmd("Emulation.setEmulatedMedia", features=[])
            errs = g.js("return __errs"); ok("全程沒有程式錯誤", not errs, errs)
            # M 供圖插槽：用現有圖片假裝是正式底圖，確認放檔名就會換；圖壞掉會退回暫用版
            slot = "const A=await import('/js/core/art.js'),t=A.art().theme;t.townV3.ground.%s={winter:'%s'};t.townV3.buildings={university:{winter:'buildings/bldg-library.webp'},cafe:{winter:'buildings/bldg-shop.webp'}};location.hash='#/study';await new Promise(r=>setTimeout(r,400));location.hash='#/map'"
            g.js("const s=await import('/js/core/store.js');await s.saveSettings({timeMode:'afternoon'})"); load()
            g.js(slot % (lay, "map/v3/portrait-spring.webp")); ok("圖檔插槽：底圖、大學城、建築都換成指定圖片", g.until(READY + "&&document.querySelector('.tm-ground').dataset.art==='image'&&document.querySelector('[data-b=university] img.tm-pic')?.src.includes('library')&&document.querySelector('a[data-b=cafe] img.tm-pic').src.includes('shop')", 6))
            g.js(slot % (lay, "map/none.webp")); ok("底圖讀不到：退回暫用底圖，地圖照常使用", g.until(READY + "&&document.querySelector('.tm-ground').dataset.art==='temp'", 9))
    except Exception as e: ok("測試程式中斷", False, repr(e))
    finally: g.close()
    return {"width": w, "part": part, "layout": lay, "input": "觸控" if touch else "滑鼠", "pass": sum(x["c"] for x in R), "total": len(R), "fail": [x for x in R if not x["c"]], "all": R}


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(8) as ex: res = list(ex.map(run, [(w, p) for w in kt.WIDTHS for p in (1, 2, 3)]))
    for r in res:
        print(f"{r['width']:>5} {r['input']} 第 {r['part']} 段  {r['pass']}／{r['total']}")
        for f in r["fail"]: print("    ✗", f["n"], f["i"])
    print("合計", sum(r["pass"] for r in res), "／", sum(r["total"] for r in res))
    (OUT / "map-v3-results.json").write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")
    kt.srv.shutdown(); sys.exit(0 if all(not r["fail"] for r in res) else 1)
