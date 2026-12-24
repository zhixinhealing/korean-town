#!/usr/bin/env python3
"""韓文小鎮｜RPG 地圖 V2：用無視窗 Chrome 的「真實滑鼠與觸控輸入」檢查（只用假資料）。

⚠ 只適用 V2.1（首頁內嵌地圖）。V3 起請跑 test-town-map-v3.py；這支保留給回退到 V2.1 時使用，瀏覽器控制的部分 V3 測試也會用到。

用法：python3 -I tools/test-town-map-v2.py [輸出資料夾] [--shots]
- 桌機 1440、1024 用滑鼠；平板 768、手機 375 用觸控手勢（CDP Input，會經過瀏覽器真正的捲動與點擊判斷）。
- 只綁 127.0.0.1、封鎖外部網路、每次用全新的暫存設定檔。伺服器把最新教材的日期改成今天，才能測新教材「★」（不改檔案）。
- 其他功能（鍵盤、日記、各頁面、金幣經驗值）的回歸檢查在 tools/test-keyboard-map-diary.py。
"""
import base64, datetime, importlib.util, json, os, pathlib, re, shutil, socket, struct, subprocess, sys, tempfile, time
from concurrent.futures import ThreadPoolExecutor

HERE = pathlib.Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("kt", HERE / "test-keyboard-map-diary.py")
kt = importlib.util.module_from_spec(spec); spec.loader.exec_module(kt)
OUT, SHOTS = kt.OUT, "--shots" in sys.argv
TODAY = (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=8)).date().isoformat()
INDEX = (kt.SITE / "content/index.json").read_text(encoding="utf-8")
LATEST = max(x["date"] for x in json.loads(INDEX)["lessons"] if x["date"] <= TODAY)
_get = kt.H.do_GET
def do_GET(self):
    if self.path.split("?")[0] == "/content/index.json":
        d = json.loads(INDEX)
        for x in d["lessons"]:
            if x["date"] == LATEST: x["date"] = TODAY
        return self.send(json.dumps(d).encode(), "application/json")
    _get(self)
kt.H.do_GET = do_GET


class WS:
    """Windows 用：Chrome 的管線要特殊的檔案代號，改走 127.0.0.1 的 WebSocket（只用標準函式庫）。"""
    def __init__(self, prof):
        f = pathlib.Path(prof) / "DevToolsActivePort"; end = time.time() + 30
        while True:
            try:
                port, path = f.read_text().split("\n")[:2]
                if path: break
            except (OSError, ValueError): pass
            if time.time() > end: raise RuntimeError("Chrome 沒有啟動")
            time.sleep(.05)
        self.s = socket.create_connection(("127.0.0.1", int(port)))
        self.s.sendall(f"GET {path} HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: {base64.b64encode(os.urandom(16)).decode()}\r\nSec-WebSocket-Version: 13\r\n\r\n".encode())
        self.b = b""
        while b"\r\n\r\n" not in self.b: self.b += self.s.recv(4096)
        self.b = self.b.split(b"\r\n\r\n", 1)[1]
    def _take(self, n):
        while len(self.b) < n:
            d = self.s.recv(1 << 20)
            if not d: raise RuntimeError("Chrome 已結束")
            self.b += d
        r, self.b = self.b[:n], self.b[n:]; return r
    def send(self, data):
        n, k = len(data), os.urandom(4)
        head = b"\x81" + (bytes([128 | n]) if n < 126 else b"\xfe" + struct.pack(">H", n) if n < 65536 else b"\xff" + struct.pack(">Q", n))
        self.s.sendall(head + k + bytes(c ^ k[i % 4] for i, c in enumerate(data)))
    def recv(self):
        out = b""
        while True:
            a, b = self._take(2); n = b & 127
            if n == 126: n = struct.unpack(">H", self._take(2))[0]
            elif n == 127: n = struct.unpack(">Q", self._take(8))[0]
            d = self._take(n)
            if a & 15 < 8:
                out += d
                if a & 128: return out


class Page:
    """用 --remote-debugging-pipe 控制一個 Chrome（不需要安裝任何套件）；Windows 改用 WS。"""
    def __init__(self, w, h, touch):
        self.prof = tempfile.mkdtemp(prefix="kt-v2-")
        self.ws, win = None, os.name == "nt"
        args = [kt.CHROME, "--headless=new", f"--user-data-dir={self.prof}", "--no-first-run", "--disable-gpu", "--disable-extensions", "--hide-scrollbars",
                "--disable-background-networking", "--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1", f"--window-size={w},{h}", "--remote-debugging-port=0" if win else "--remote-debugging-pipe", "about:blank"]
        self.n, self.buf, self.sid = 0, b"", None
        if win:
            self.p = subprocess.Popen(args, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            self.ws = WS(self.prof)
        else:
            r1, w1 = os.pipe(); r2, w2 = os.pipe()
            for f in (r1, w2): os.set_inheritable(f, True)
            self.p = subprocess.Popen(["/bin/sh", "-c", f'exec "$@" 3<&{r1} 4>&{w2}', "sh", *args], pass_fds=(r1, w2), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            os.close(r1); os.close(w2)
            self.i, self.o = w1, r2
        t = next(x for x in self.cmd("Target.getTargets")["targetInfos"] if x["type"] == "page")
        self.sid = self.cmd("Target.attachToTarget", targetId=t["targetId"], flatten=True)["sessionId"]
        self.cmd("Page.enable")
        # 臺灣時間 00:00～06:00 當天教材還沒發布，「★」本來就不會出現：把瀏覽器時鐘往後調 6 小時，凌晨也能測
        if (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=8)).hour < 6:
            self.cmd("Page.addScriptToEvaluateOnNewDocument", source="{const D=Date,o=216e5;Date=class extends D{constructor(...a){a.length?super(...a):super(D.now()+o)}static now(){return D.now()+o}}}")
        self.cmd("Emulation.setDeviceMetricsOverride", width=w, height=h, deviceScaleFactor=2 if touch else 1, mobile=touch)
        if touch: self.cmd("Emulation.setTouchEmulationEnabled", enabled=True, maxTouchPoints=5)

    def cmd(self, method, **params):
        self.n += 1
        m = {"id": self.n, "method": method, "params": params}
        if self.sid: m["sessionId"] = self.sid
        data = json.dumps(m).encode()
        if self.ws: self.ws.send(data)
        else: os.write(self.i, data + b"\0")
        while True:
            if self.ws: raw = self.ws.recv()
            else:
                while b"\0" not in self.buf:
                    d = os.read(self.o, 1 << 20)
                    if not d: raise RuntimeError("Chrome 已結束")
                    self.buf += d
                raw, self.buf = self.buf.split(b"\0", 1)
            r = json.loads(raw)
            if r.get("id") == self.n:
                if "error" in r: raise RuntimeError(f"{method}: {r['error']}")
                return r["result"]

    def js(self, code):
        r = self.cmd("Runtime.evaluate", expression=f"(async()=>{{{code}}})()", awaitPromise=True, returnByValue=True)
        if "exceptionDetails" in r: raise RuntimeError(json.dumps(r["exceptionDetails"], ensure_ascii=False)[:600])
        return r["result"].get("value")

    def until(self, expr, sec=6):
        end = time.time() + sec
        while time.time() < end:
            try:
                if self.js(f"return !!({expr})"): return True
            except RuntimeError: pass
            time.sleep(0.05)
        return False

    def mouse(self, kind, x, y, **k): self.cmd("Input.dispatchMouseEvent", type=kind, x=x, y=y, **{"button": "left", "buttons": 1, "clickCount": 1, **k})
    def drag(self, x, y, dx, dy, steps=8, release=True):
        self.mouse("mouseMoved", x, y, buttons=0, button="none"); self.mouse("mousePressed", x, y)
        for s in range(1, steps + 1): self.mouse("mouseMoved", x + dx * s / steps, y + dy * s / steps)
        if release: self.mouse("mouseReleased", x + dx, y + dy, buttons=0)
    def finger(self, kind, *pts): self.cmd("Input.dispatchTouchEvent", type=kind, touchPoints=[{"x": x, "y": y} for x, y in pts])
    def tap(self, x, y):
        if self.ws: self.finger("touchStart", (x, y)); time.sleep(.04); self.finger("touchEnd")  # Windows 的無視窗 Chrome 不理會 synthesize 手勢
        else: self.cmd("Input.synthesizeTapGesture", x=x, y=y, gestureSourceType="touch")
    def swipe(self, x, y, dx, dy):
        if not self.ws: self.cmd("Input.synthesizeScrollGesture", x=x, y=y, xDistance=dx, yDistance=dy, speed=1400, gestureSourceType="touch", preventFling=True); return
        self.finger("touchStart", (x, y))
        for k in range(1, 13): self.finger("touchMove", (x + dx * k / 12, y + dy * k / 12)); time.sleep(.012)
        time.sleep(.12); self.finger("touchMove", (x + dx, y + dy)); self.finger("touchEnd"); time.sleep(.05)  # 停一下再放開，不要有慣性
    def shot(self, name):
        if not SHOTS: return
        d = OUT / "screenshots"; d.mkdir(parents=True, exist_ok=True)
        (d / f"{name}.png").write_bytes(base64.b64decode(self.cmd("Page.captureScreenshot", format="png")["data"]))
    def close(self):
        self.p.terminate(); self.p.wait()
        if self.ws: self.ws.s.close()
        else: os.close(self.i); os.close(self.o)
        shutil.rmtree(self.prof, ignore_errors=True)


SEED = """const st=await import('/js/core/store.js'),db=await import('/js/core/db.js'),LIB=await import('/js/core/library.js');
await st.saveProfile({onboarded:true});await st.saveSettings({timeMode:'afternoon'});
await db.put('ledger',{id:'readLesson:fake-1',type:'readLesson',coins:20,xp:30,label:'假資料',date:'2026-12-01',at:'2026-12-01T00:00:00Z'});
await db.put('activity',{date:'2026-12-01',actions:{readLesson:1},minutes:12});
const v=await LIB.upsertVocab({lemma:'테스트',meaning:'測試（假資料）'},{type:'manual',title:'假資料'});
await db.put('srs',{id:`vocab:${v.id}`,type:'vocab',refId:v.id,stage:0,due:'2026-12-01',reps:1,lapses:0,correct:0,wrong:1,lastResult:null,lastReviewed:null});
await db.put('diary',{id:'d-fake',date:'2026-12-01',mood:'平靜',ko:'가짜 일기입니다.',zhIntent:'',learned:'',wantWords:'',wantGrammar:'',reflection:'',revisions:[],createdAt:'2026-12-01T00:00:00Z'});"""
DUMP = """const db=await import('/js/core/db.js'),st=await import('/js/core/store.js');const o={w:await st.wallet()};
for(const s of ['ledger','diary','vocab','grammar','mistakes','srs','lessonProgress','gameProgress'])o[s]=(await db.all(s)).sort((a,b)=>JSON.stringify(a)<JSON.stringify(b)?-1:1);
o.act=(await db.all('activity')).map(a=>[a.date,a.actions]).filter(a=>a[1]&&Object.keys(a[1]).length);return JSON.stringify(o)"""
READY = "document.querySelector('.map-cover.done') && document.querySelector('.ground')?.dataset.period && document.querySelector('.port-btn') && document.querySelector('.map-v2').scrollLeft>=0 && document.querySelector('.tasks')"
STATE = """const v=document.querySelector('.map-v2'),r=v.getBoundingClientRect(),q=(s)=>{const e=document.querySelector(s);if(!e)return null;const b=e.getBoundingClientRect();return[b.left,b.top,b.right,b.bottom].map(Math.round)};
return {l:Math.round(v.scrollLeft),t:Math.round(v.scrollTop),ml:v.scrollWidth-v.clientWidth,mt:v.scrollHeight-v.clientHeight,v:[r.left,r.top,r.right,r.bottom].map(Math.round),y:Math.round(scrollY),hash:location.hash,hero:q('.map-fox'),walking:!!document.querySelector('.map-fox.walking'),bubble:document.querySelector('.bubble').innerText}"""
# 夥伴站在門口：不蓋住名牌（容許耳尖 4px）、泡泡完整留在世界裡
FIT = """const b=(s)=>document.querySelector(s).getBoundingClientRect(),h=b('.map-fox'),l=b('.bd-label[data-b=%s] .nm'),u=b('.bubble'),w=b('.world');return h.top>=l.bottom-4&&u.bottom<=w.bottom+1&&u.left>=w.left&&u.right<=w.right"""
STATIC = """const T=await import('/js/core/town-world.js'),W=await (await fetch('/content/town-world.json')).json(),R=[],ok=(n,c,i)=>R.push({n,c:!!c,i:c?'':String(i??'')});
const $$=(s)=>[...document.querySelectorAll(s)],v=document.querySelector('.map-v2'),w0=document.querySelector('.world').getBoundingClientRect();
const box=(e)=>{const b=e.getBoundingClientRect();return{l:b.left-w0.left,t:b.top-w0.top,r:b.right-w0.left,b:b.bottom-w0.top}};
const im=$$('.bd-img'),B=im.map(box),lb=$$('.bd-label'),ids=$$('a.bd').map(a=>a.dataset.b);
ok('十棟建築都在地圖上，圖片都載入',ids.length===10&&im.every(i=>i.complete&&i.naturalWidth>0),ids.length);
ok('十棟建築使用十張不同的原有插畫',new Set(im.map(i=>i.src)).size===10&&im.every(i=>i.src.includes('/healing-v1/buildings/')));
ok('地圖世界大於視窗（橫向與直向都能拖）',v.scrollWidth>v.clientWidth+100&&v.scrollHeight>v.clientHeight+100,[v.scrollWidth,v.clientWidth,v.scrollHeight,v.clientHeight]);
let gap=1e9;B.forEach((a,i)=>B.slice(i+1).forEach(b=>{gap=Math.min(gap,Math.max(b.l-a.r,a.l-b.r,b.t-a.b,a.t-b.b))}));
ok('建築彼此至少相隔 90px（不擠）',gap>=90,gap);
ok('建築、名牌都在世界範圍內',[...B,...lb.map(box)].every(b=>b.l>=0&&b.t>=0&&b.r<=W.width&&b.b<=W.height));
ok('名牌只有招牌圖與名字，顏色十種',lb.every(l=>l.querySelector('.nm-sign')&&!l.querySelector('.nm-desc'))&&new Set(lb.map(l=>l.firstChild.style.borderColor)).size===10);
ok('點擊範圍每棟至少 48px',$$('a.bd').every(a=>a.offsetWidth>=48&&a.offsetHeight>=48));
ok('傳送按鈕十顆，高寬至少 48px',$$('.port-btn').length===10&&$$('.port-btn').every(b=>b.offsetHeight>=48&&b.offsetWidth>=48),$$('.port-btn').map(b=>b.offsetWidth+'x'+b.offsetHeight));
const feet=(r)=>W.roads[r].y+16,P=[{x:W.start.x,y:feet(W.start.road)},...Object.values(W.buildings).map(b=>({x:b.x,y:feet(b.road)}))];let bad=[];
for(const a of P)for(const b of P){const p=T.route(W,a,b);for(let i=1;i<p.length;i++)for(let k=0;k<=20;k++){const x=p[i-1].x+(p[i].x-p[i-1].x)*k/20,y=p[i-1].y+(p[i].y-p[i-1].y)*k/20;
 const road=W.roads.some((r,j)=>Math.abs(feet(j)-y)<1)||W.avenues.some(q=>Math.abs(q.x-x)<=q.w/2);if(!road||B.some(q=>x>q.l&&x<q.r&&y>q.t+20&&y<q.b))bad.push([x,y])}}
ok('任兩棟之間的路線都沿著道路、不穿過建築',!bad.length,JSON.stringify(bad.slice(0,3)));
const g=document.querySelector('.ground'),c=g.getContext('2d'),k=g.width/W.width;let blank=0;for(let x=5;x<W.width;x+=60)for(let y=5;y<W.height;y+=60)if(c.getImageData(x*k,y*k,1,1).data[3]!==255)blank++;
ok('地面鋪滿整個世界（沒有空白）',!blank&&g.offsetWidth===W.width&&g.offsetHeight===W.height,blank);
{const u=document.querySelector('.bubble').getBoundingClientRect(),r=v.getBoundingClientRect();ok('對話泡泡完整留在地圖畫面裡',u.left>=r.left&&u.right<=r.right&&u.bottom<=r.bottom+1,[u.left,u.right,u.bottom,r.right,r.bottom].join())}
ok('名牌招牌圖至少 26px、名字 15px',$$('.nm-sign').every(i=>i.getBoundingClientRect().width>=26)&&$$('.map-v2 .nm').every(n=>parseFloat(getComputedStyle(n).fontSize)>=15));
ok('拖到左右邊界不會觸發瀏覽器的上一頁',getComputedStyle(v).overscrollBehaviorX==='contain'&&getComputedStyle(document.documentElement).overscrollBehaviorX==='none');
ok('頁面沒有水平溢出',document.documentElement.scrollWidth<=innerWidth,document.documentElement.scrollWidth);
const top=(s)=>document.querySelector(s).getBoundingClientRect().top;
if(innerWidth<900)ok('手機順序：今日一篇 → 地圖 → 今日任務 → 導覽清單',top('.today-card')<top('.map-v2')&&top('.map-v2')<top('.tasks:not(.guide)')&&top('.tasks:not(.guide)')<top('.guide'));
else ok('電腦：地圖是寬版並在左側',v.offsetWidth>=(innerWidth>=1200?800:540)&&v.getBoundingClientRect().right<document.querySelector('.town-side').getBoundingClientRect().left,v.offsetWidth);
ok('建築物清單預設收合',document.querySelector('#guide-body').hidden);return R"""


def run(job):
    w, part = job  # 每個寬度拆成兩段同時跑：1＝拖曳與走路、2＝十棟建築、傳送、日夜、標記、資料
    touch = w < 900; h = 812 if w < 400 else 1024 if w < 900 else 900
    R = []; ok = lambda n, c, i="": R.append({"n": n, "c": bool(c), "i": "" if c else str(i)[:300]})
    g = Page(w, h, touch)
    try:
        def load(path="/#/"):
            g.cmd("Page.navigate", url="about:blank"); g.cmd("Page.navigate", url=kt.BASE + path)
            r = g.until(READY, 12); g.js("document.querySelector('.map-v2').scrollIntoView({block:'nearest'})"); return r
        def home():
            # 等目前這頁畫好再返回（路由在頁面沒畫完就換頁時會疊頁，是改版前就有的現象，不在這裡測）
            g.until("!document.querySelector('main .loading')&&document.querySelector('main').innerText.length>40"); time.sleep(.12)
            g.js("window.__old=document.querySelector('.map-v2');location.hash='#/'"); g.until("document.querySelector('.map-v2')!==window.__old&&" + READY); time.sleep(.2); g.js("document.querySelector('.map-v2').scrollIntoView({block:'nearest'})")
        st = lambda: g.js(STATE)
        def tap(sel):
            x, y = g.js(f"const e=document.querySelector({json.dumps(sel)});let b=e.getBoundingClientRect();if(e.matches('.port-btn')&&(b.top<75||b.bottom>innerHeight-75)){{e.scrollIntoView({{block:'center'}});b=e.getBoundingClientRect()}}return[b.left+b.width/2,b.top+b.height/2]")
            if touch: g.tap(x, y)
            else: g.mouse("mouseMoved", x, y, buttons=0, button="none"); g.mouse("mousePressed", x, y); g.mouse("mouseReleased", x, y, buttons=0)
        def move(dx, dy):  # 拖曳地圖：dx>0 往右拖
            s = st(); x, y = (s["v"][0] + s["v"][2]) / 2, (max(s["v"][1], 80) + min(s["v"][3], h - 80)) / 2
            g.swipe(x, y, dx, dy) if touch else g.drag(x, y, dx, dy)
        g.cmd("Page.navigate", url=kt.BASE + "/#/study"); g.until("document.querySelector('.menu-card')", 12); g.js(SEED)
        ok("首頁載入", load()); before = g.js(DUMP)
        g.until("[...document.querySelectorAll('.bd-img')].every(i=>i.complete&&i.naturalWidth)")
        if part == 1: R.extend(g.js(STATIC)); time.sleep(.5); g.shot(f"map-day-{w}")
        s0 = st(); ok("剛進小鎮：夥伴在畫面內、有問候", s0["v"][0] <= s0["hero"][0] and s0["hero"][2] <= s0["v"][2] and s0["v"][1] <= s0["hero"][1] and s0["hero"][3] <= s0["v"][3] and len(s0["bubble"]) > 5, s0)

        vw, vh = s0["v"][2] - s0["v"][0], s0["v"][3] - s0["v"][1]
        if part == 1:
            # 拖曳
            kind = "觸控" if touch else "滑鼠"
            move(-120, 0); move(0, -80); time.sleep(.2); s1 = st()
            ok(f"{kind}拖曳會移動地圖", s1["l"] > s0["l"] + 60 and s1["t"] > s0["t"] + 25, (s0, s1))
            ok(f"{kind}拖曳不會誤開建築", s1["hash"] in ("#/", "") and not s1["walking"], s1)
            a = st(); move(110, 110); time.sleep(.2); b = st(); ok(f"{kind}斜向拖曳：橫向直向一起動", b["l"] < a["l"] - 40 and b["t"] < a["t"] - 40, (a, b))
            g.js("const v=document.querySelector('.map-v2');v.scrollLeft=0;v.scrollTop=0;document.querySelector('a.bd[data-b=bookstore]').scrollIntoView({block:'nearest'})"); s = st()
            x, y = g.js("const b=document.querySelector('a.bd[data-b=bookstore]').getBoundingClientRect();return[b.left+b.width/2,b.top+b.height/2]")
            g.swipe(x, y, -70, 0) if touch else g.drag(x, y, -70, 0)
            time.sleep(.4); s1 = st(); ok("從建築上開始拖曳：只移動地圖，不走路也不進場景", s1["l"] > s["l"] + 30 and not s1["walking"] and s1["hash"] in ("#/", ""), (s, s1))
            for dx, dy, l, t in [(2500, 2500, 0, 0), (-2500, -2500, 1, 1)]:
                for _ in range(4 if touch else 1):
                    if touch: move(300 if dx > 0 else -300, 0); move(0, 260 if dy > 0 else -260)
                    else: move(dx, dy)
                for _ in range(3 if touch else 0): move(300 if dx > 0 else -300, 0)
                s = st(); ok("拖到" + ("左上" if not l else "右下") + "角會停在邊界", s["l"] == (s["ml"] if l else 0) and s["t"] == (s["mt"] if t else 0), s)
            if touch:
                g.js("scrollTo(0,0);document.querySelector('.map-v2').scrollIntoView({block:'nearest'})"); a = st(); move(0, -260); b = st()
                ok("地圖到底時繼續滑，頁面會接著捲（不會卡住）", b["y"] > a["y"] + 50, (a["y"], b["y"]))

            # 走路：點建築（圖書館），全程記錄
            load(); g.js("window.__log=[];const f=()=>{const v=document.querySelector('.map-v2'),x=document.querySelector('.map-fox');if(v&&x){const a=v.getBoundingClientRect(),b=x.getBoundingClientRect();__log.push([v.scrollLeft,v.scrollTop,b.left+b.width/2-a.left+v.scrollLeft,b.bottom-a.top+v.scrollTop,document.querySelector('.bubble').innerText,location.hash])}requestAnimationFrame(f)};f()")
            g.js("document.querySelector('a.bd[data-b=library]').scrollIntoView({block:'center',inline:'center'});document.querySelector('.map-v2').scrollIntoView({block:'nearest'})")
            tap("a.bd[data-b=library]"); ok("點建築：夥伴開始走路", g.until("document.querySelector('.map-fox.walking')", 2))
            ok("走到後進入圖書館", g.until("location.hash==='#/library'", 5), g.js("return location.hash"))
            log = [x for x in g.js("return __log") if x[5] in ("#/", "")]; end = log[-1]
            ok("走路期間有韓文對話泡泡「도서관에 가요!」", any("도서관에 가요!" in x[4] for x in log))
            steps = [abs(a[2] - b[2]) + abs(a[3] - b[3]) for a, b in zip(log, log[1:])]
            ok("走路是連續移動，不是瞬移", max(steps) < 140 and sum(1 for x in steps if x > .5) >= 8, (max(steps), sum(1 for x in steps if x > .5)))
            ml, mt = s0["ml"], s0["mt"]
            want = (min(ml, max(0, 600 - vw / 2)), min(mt, max(0, 195 - vh / 2)))
            ok("到達時地圖置中在圖書館", abs(end[0] - want[0]) <= 3 and abs(end[1] - want[1]) <= 3, (end, want))
            ok("夥伴停在圖書館門口的路上", abs(end[2] - 600) <= 2 and abs(end[3] - 306) <= 8, end)
            ok("走路時已先載入場景圖，進門沒有空白", g.js("return performance.getEntriesByType('resource').some(e=>e.name.includes('interior-library')&&e.responseEnd>0)") and g.until("[...document.querySelectorAll('.scene-bg')].some(i=>i.complete&&i.naturalWidth&&!i.classList.contains('loading-img'))", 1))
            ok("進場景後頁面正常", g.until("document.querySelector('main').innerText.length>80") and not g.js("return __errs.length"))
            home(); s = st(); ok("回到小鎮：夥伴還在圖書館門口、地圖置中", abs(s["l"] - want[0]) <= 3 and abs(s["t"] - want[1]) <= 3 and s["bubble"], (s, want))
            tap("a.bd[data-b=library]"); ok("已在門口：再點一次直接進去", g.until("location.hash==='#/library'", .8)); home()

            # 走路途中拖曳 → 停下來
            tap(".port-btn[data-tp=bookstore]"); time.sleep(.2); g.js("document.querySelector('.map-v2').scrollIntoView({block:'nearest'})")
            g.js("document.querySelector('a.bd[data-b=adventure]').click()"); time.sleep(.3); move(-90, 0); time.sleep(2.8); s = st()
            ok("走路途中拖曳地圖：停下來，不會突然換頁", s["hash"] in ("#/", "") and not s["walking"], s)
            g.js("document.querySelector('a.bd[data-b=cinema]').click()"); time.sleep(.2); g.js("document.querySelector('a.bd[data-b=shop]').click()")
            ok("走路途中改點另一棟：改去新的那棟", g.until("location.hash==='#/shop'", 5) and g.js("return location.hash") == "#/shop"); home()
            g.js("document.querySelector('a.bd[data-b=bookstore]').click()"); time.sleep(.2); g.js("location.hash='#/study'"); time.sleep(2.8)
            ok("走路途中離開小鎮：不會被拉走", g.js("return location.hash") == "#/study"); home()
            g.js("document.querySelector('a.bd[data-b=adventure]').click()"); time.sleep(.6); g.shot(f"walking-{w}")

        else:
            # 十棟都能走到正確的場景
            routes = {b["id"]: b["route"] for b in json.loads((kt.SITE / "content/town.json").read_text(encoding="utf-8"))["buildings"]}
            bad = []
            for i, r in routes.items():
                g.js(f"document.querySelector('a.bd[data-b={i}]').click()")
                if not g.until(f"location.hash==='{r}'", 4): bad.append(i)
                home()
            ok("十棟建築都能走進正確的場景", not bad, bad)

            # 快速傳送
            bad, W = [], json.loads((kt.SITE / "content/town-world.json").read_text(encoding="utf-8"))
            for i, b in W["buildings"].items():
                tap(f".port-btn[data-tp={i}]"); time.sleep(.12); s = st()
                hx = s["hero"][0] + 28 - s["v"][0] + s["l"]; cx = min(s["ml"], max(0, b["x"] - vw / 2)); cy = min(s["mt"], max(0, b["base"] - 50 - vh / 2))
                if s["walking"] or s["hash"] not in ("#/", "") or abs(hx - b["x"]) > 3 or abs(s["l"] - cx) > 2 or abs(s["t"] - cy) > 2 or "도착" not in s["bubble"] or not g.js(FIT % i): bad.append((i, s))
            ok("快速傳送十棟：不走路、夥伴到門口且不蓋住名牌、地圖置中、留在小鎮", not bad, bad[:1]); g.shot(f"teleport-{w}")
            s = st(); ok("傳送後看得到地圖", s["v"][1] < h - 200 and s["v"][3] > 200, s["v"])
            g.js("document.querySelector('.map-v2').scrollIntoView({block:'center'})"); tap("a.bd[data-b=adventure]")
            ok("傳送後點建築直接進去", g.until("location.hash==='#/adventure'", 1)); home()
            g.js("[...document.querySelectorAll('.quick-btn')].find(a=>a.textContent==='單字庫').click()"); ok("原有「快速前往」仍直接開啟頁面", g.until("location.hash==='#/library'", 1)); home()

            # 鍵盤操作與減少動態效果
            g.js("document.querySelector('a.bd[data-b=cafe]').focus()"); s = st(); r = g.js("const r=document.querySelector('a.bd[data-b=cafe]').getBoundingClientRect(),v=document.querySelector('.map-v2').getBoundingClientRect();return r.left>=v.left-1&&r.right<=v.right+1")
            for t in ("rawKeyDown", "char", "keyUp"): g.cmd("Input.dispatchKeyEvent", type=t, key="Enter", code="Enter", windowsVirtualKeyCode=13, text="\r" if t == "char" else "")
            ok("鍵盤：Tab 到建築會捲進畫面，Enter 可以前往", r and g.until("location.hash==='#/talk'", 5), (r, s)); home()
            g.cmd("Emulation.setEmulatedMedia", features=[{"name": "prefers-reduced-motion", "value": "reduce"}])
            g.js("document.querySelector('a.bd[data-b=home]').click()"); ok("系統設定減少動態效果：不走路，直接進去", g.until("location.hash==='#/home'", .6)); home()
            g.cmd("Emulation.setEmulatedMedia", features=[])

            # 日夜、夥伴
            g.js("document.querySelectorAll('.seg-btn')[4].click()"); g.until("document.querySelector('.ground').dataset.period==='night'")
            ok("夜晚：地面與十棟建築換成夜晚版、夥伴台詞更新", g.js("return document.querySelector('.map-v2').classList.contains('t-night')&&[...document.querySelectorAll('.bd-img')].every(i=>i.src.includes('-night'))&&document.querySelector('.bubble-ko').textContent.length>3&&document.querySelector('.tint').style.opacity==='0'")); time.sleep(.8); g.shot(f"map-night-{w}")
            lum = "const g=document.querySelector('.ground'),d=g.getContext('2d').getImageData(100,300,40,40).data;let s=0;for(let i=0;i<d.length;i+=4)s+=d[i]+d[i+1]+d[i+2];return s"
            n = g.js(lum); g.js("document.querySelectorAll('.seg-btn')[3].click()"); g.until("document.querySelector('.ground').dataset.period==='evening'")
            ok("傍晚：白天底圖加暖色與燈光", g.js("return Number(document.querySelector('.tint').style.opacity)>0&&Number(document.querySelector('.glow').style.opacity)>0") and g.js(lum) > n)
            load(); ok("時段設定會記住", g.js("return document.querySelector('.map-v2').classList.contains('t-evening')"))
            g.js("const c=await import('/js/core/companion.js'),s=await import('/js/core/store.js');await s.saveSettings({companion:'penguin',timeMode:'auto'});c.setCurrent('penguin')"); load()
            g.js("document.querySelector('a.bd[data-b=study]').click()"); time.sleep(.1)
            ok("夥伴換成小企鵝：走路的也是小企鵝", g.js("return document.querySelector('.map-fox img').src.includes('penguin')")); time.sleep(.35); g.shot(f"walking-penguin-{w}"); g.until("location.hash==='#/study'"); home()

            # 標記依實際狀態
            mk = "const m=(i,c)=>!!document.querySelector(`[data-marks=${i}] .${c}`);return [m('bookstore','mk-task'),m('bookstore','mk-new'),m('study','mk-task'),document.querySelectorAll('.mk').length]"
            ok("標記：書店「！★」、自習室「！」，其他沒有", g.js(mk) == [True, True, True, 3], g.js(mk))
            ok("標記浮在建築上方", g.js("const a=document.querySelector('[data-marks=bookstore]').getBoundingClientRect(),b=document.querySelector('a.bd[data-b=bookstore]').getBoundingClientRect();return a.top<b.top&&Math.abs(a.left+a.width/2-b.left-b.width/2)<6"))
            after = g.js(DUMP); ok("整段地圖操作後：金幣、經驗值、日記、單字、複習、錯題、教材進度完全沒變", after == before, (before[:200], after[:200]))
            g.js("const C=await import('/js/core/content.js'),db=await import('/js/core/db.js');const p=await C.todayPick();await db.put('lessonProgress',{lessonId:p.lesson.id,started:true,done:false})"); home()
            g.js("location.hash='#/study'"); time.sleep(.3); home(); a = g.js(mk); ok("開始讀新教材後「★」消失、「！」還在", a[:2] == [True, False], a)
            g.js("const C=await import('/js/core/content.js'),db=await import('/js/core/db.js'),s=await import('/js/core/store.js'),D=await import('/js/core/date.js');const p=await C.todayPick();await db.put('lessonProgress',{lessonId:p.lesson.id,done:true});await s.grant('grammarPractice',p.lesson.id);await s.grant('dailyReview',D.today())")
            g.js("location.hash='#/study'"); time.sleep(.3); home(); a = g.js(mk); ok("任務都完成後標記全部消失", a[3] == 0, a)
            ok("完成任務的金幣照常入帳", g.js("const s=await import('/js/core/store.js');return (await s.wallet()).coins===20+s.REWARDS.grammarPractice.coins+s.REWARDS.dailyReview.coins"))
            load(); ok("重新開啟後資料還在", g.js("const s=await import('/js/core/store.js'),d=await import('/js/core/db.js');return (await s.wallet()).coins>20&&!!(await d.get('diary','d-fake'))"))
            g.js("scrollTo(0,99999)"); ok("捲到最底：內容不被底部選單蓋住", g.js("return document.querySelector('.town-side').lastElementChild.getBoundingClientRect().bottom<=document.querySelector('#tabbar').getBoundingClientRect().top+1"))
            # V2.1：台詞隨時段、夜晚光線
            lines = []
            for k, p in ((1, "morning"), (2, "afternoon"), (3, "evening"), (4, "night")):
                g.js(f"document.querySelectorAll('.seg-btn')[{k}].click()"); g.until(f"document.querySelector('.ground').dataset.period==='{p}'"); time.sleep(.1); lines.append(g.js("return document.querySelector('.bubble-ko').textContent"))
            ok("四個時段的夥伴台詞都不同", len(set(lines)) == 4, lines); time.sleep(.7)
            ok("夜晚：有月亮、星星、門口燈光與路燈光暈", g.js("const o=(s)=>Number(getComputedStyle(document.querySelector(s)).opacity);return o('.map-sky')===1&&o('.pools')===1&&o('.glow')>.4&&document.querySelectorAll('.star').length>=12&&document.querySelectorAll('.pools i').length===10"))
            ok("夜空不擋點擊，也不超出地圖", g.js("const s=document.querySelector('.map-sky'),a=s.getBoundingClientRect(),b=document.querySelector('.map-v2').getBoundingClientRect();return getComputedStyle(s).pointerEvents==='none'&&a.left>=b.left-1&&a.right<=b.right+1&&a.bottom<=b.bottom"))
            g.js("document.querySelectorAll('.seg-btn')[2].click()"); g.until("document.querySelector('.ground').dataset.period==='afternoon'"); time.sleep(.7)
            ok("換回白天：夜空與燈光消失", g.js("const o=(s)=>Number(getComputedStyle(document.querySelector(s)).opacity);return o('.map-sky')===0&&o('.pools')===0&&[...document.querySelectorAll('.bd-img')].every(i=>!i.src.includes('-night'))"))
            # 慢速網路：準備好才一起出現
            g.cmd("Network.enable"); g.cmd("Network.setCacheDisabled", cacheDisabled=True); g.cmd("Network.emulateNetworkConditions", offline=False, latency=40, downloadThroughput=700_000, uploadThroughput=700_000)
            g.cmd("Page.navigate", url="about:blank"); g.cmd("Page.navigate", url=kt.BASE + "/#/")
            seen = g.until("document.querySelector('.map-cover:not(.done)')", 15); time.sleep(.35); g.shot(f"loading-{w}")
            ok("慢速網路：先顯示「準備中」，蓋住還沒好的地圖", seen and g.js("const c=document.querySelector('.map-cover');return c.classList.contains('done')?'太早':getComputedStyle(c).opacity==='1'&&c.innerText.includes('마을을 준비하고 있어요')") is True)
            g.until("document.querySelector('.map-cover.done')", 15)
            ok("慢速網路：出現時地面與十棟建築都已載入", g.js("return document.querySelector('.ground').dataset.art==='1'&&[...document.querySelectorAll('.bd-img')].every(i=>i.naturalWidth>0&&i.classList.contains('in'))"))
            g.cmd("Network.setBlockedURLs", urls=["*bldg-cafe*", "*map-town*"]); g.cmd("Network.emulateNetworkConditions", offline=False, latency=0, downloadThroughput=-1, uploadThroughput=-1)
            g.cmd("Page.navigate", url="about:blank"); g.cmd("Page.navigate", url=kt.BASE + "/#/")
            ok("有圖片載入失敗：地圖仍會出現，其他建築可以用", g.until("document.querySelector('.map-cover.done')", 10) and g.js("return document.querySelectorAll('.bd-img.in').length===9"))
            g.cmd("Network.setBlockedURLs", urls=[]); g.cmd("Network.setCacheDisabled", cacheDisabled=False); load()
            errs = g.js("return __errs")
            g.js("const s=await import('/js/core/store.js');await s.saveSettings({artTheme:'placeholder'})"); ok("切到舊版暫用美術主題也能正常顯示", load() and g.js("return document.querySelectorAll('a.bd').length===10&&document.querySelector('.ground').width>0") and not g.js("return __errs.length"), g.js("return __errs"))
            ok("全程沒有程式錯誤", not errs, errs)
    except Exception as e:
        ok("測試程式中斷", False, repr(e))
    finally: g.close()
    return {"width": w, "part": part, "input": "觸控" if touch else "滑鼠", "pass": sum(x["c"] for x in R), "total": len(R), "fail": [x for x in R if not x["c"]], "all": R}


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(8) as ex: parts = list(ex.map(run, [(w, p) for w in kt.WIDTHS for p in (1, 2)]))
    res = [{**a, "part": None, "pass": a["pass"] + b["pass"], "total": a["total"] + b["total"], "fail": a["fail"] + b["fail"], "all": a["all"] + b["all"]} for a, b in zip(parts[::2], parts[1::2])]
    for r in res:
        print(f"{r['width']:>5} {r['input']}  {r['pass']}／{r['total']}")
        for f in r["fail"]: print("    ✗", f["n"], f["i"])
    (OUT / "map-v2-results.json").write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")
    kt.srv.shutdown(); sys.exit(0 if all(not r["fail"] for r in res) else 1)
