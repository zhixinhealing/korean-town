#!/usr/bin/env python3
"""韓文小鎮｜圖檔處理：M 的冬版建築去背拆棟、圖檔重新壓成 WebP。用本機 Chrome 的畫布，不需要安裝任何套件。

用法（在專案根目錄）：
  python3 -I -X utf8 tools/art-webp.py winter   <M 原圖資料夾>   → buildings/v3/<id>-winter.webp
  python3 -I -X utf8 tools/art-webp.py compress <M 原圖資料夾>   → 底圖、橫幅、室內、冒險地圖、建築重新壓縮
- 冬版：外圍米色背景轉透明；PROTECT 多邊形內一律不透明（雪和背景顏色太接近），TWIGS 範圍內的樹枝空隙也轉透明，CLIP 把同一張圖裡的兩棟拆開。
  輸出和原本建築圖同尺寸、底邊貼齊、左右置中，所以地圖座標與點擊範圍不用改。
- 壓縮：優先用原圖（M 的原圖、art-source），沒有原圖才用現有的檔案；新檔沒有比較小就保留舊檔。會印出和原圖的 PSNR。
"""
import base64, importlib.util, json, pathlib, sys, urllib.parse

HERE = pathlib.Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("v2", HERE / "test-town-map-v2.py")
MODE, SRC = sys.argv[1], pathlib.Path(sys.argv[2]).resolve()
sys.argv = sys.argv[:1]
v2 = importlib.util.module_from_spec(spec); spec.loader.exec_module(v2)
kt = v2.kt
ART, RAW = HERE.parent / "site/assets/art/healing-v1", HERE.parent / "art-source/healing-v1"
NEW, BW = {}, 400  # BW：建築圖寬度。地圖上最大約 186 px，兩倍螢幕也夠清楚
_get = kt.H.do_GET
def do_GET(self):
    p = urllib.parse.urlparse(self.path)
    if p.path == "/__img": return self.send(pathlib.Path(urllib.parse.unquote(p.query)).read_bytes(), "image/png" if p.query.endswith("png") else "image/webp")
    _get(self)
kt.H.do_GET = do_GET
url = lambda p: "/__img?" + urllib.parse.quote(str(p))

LIB = """
window.img=async(u)=>{const i=new Image();i.src=u;await i.decode();return i};
window.cv=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d',{willReadFrequently:true});x.imageSmoothingQuality='high';return[c,x]};
window.fit=(s,w,h)=>{let c=s,W=s.width,H=s.height;while(W/2>=w&&H/2>=h){W=Math.round(W/2);H=Math.round(H/2);const[a,x]=cv(W,H);x.drawImage(c,0,0,W,H);c=a}const[a,x]=cv(w,h);x.drawImage(c,0,0,w,h);return a};
window.enc=async(c,q)=>{const b=await new Promise(r=>c.toBlob(r,'image/webp',q));const u=new Uint8Array(await b.arrayBuffer());let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode(...u.subarray(i,i+32768));return btoa(s)};
window.px=(c)=>c.getContext('2d',{willReadFrequently:true}).getImageData(0,0,c.width,c.height).data;
window.psnr=(a,b)=>{let e=0,n=0;for(let i=0;i<a.length;i+=4){if(a[i+3]<128)continue;for(let k=0;k<3;k++)e+=(a[i+k]-b[i+k])**2;n+=3}return Math.round(100*Math.log10(65025/(e/n)))/10};
"""
# 座標是 M 原圖的像素
WINTER = {
    "cafe": {"src": "韓文小鎮建築冬版-咖啡廳.webp",
             "protect": [[235, 640], [300, 570], [395, 505], [455, 445], [480, 385], [530, 280], [600, 268], [715, 295], [940, 190], [965, 210], [1150, 365], [1200, 405], [1345, 560], [1345, 590], [1285, 620], [1290, 900], [1330, 990], [1560, 1040], [1580, 1090], [1450, 1130], [1330, 1160], [1280, 1205], [1130, 1205], [900, 1190], [650, 1170], [400, 1135], [230, 1110], [190, 1070], [260, 960], [305, 800], [305, 660]],
             "twigs": [[1350, 60, 400, 860], [1110, 60, 400, 300], [1290, 640, 300, 300]]},
    "records": {"src": "韓文小鎮建築冬版-唱片行.webp",
                "protect": [[440, 265], [700, 315], [985, 235], [1115, 390], [1110, 425], [1060, 440], [1080, 500], [1235, 665], [1235, 700], [1200, 760], [1265, 880], [1215, 920], [1225, 1230], [1290, 1300], [1340, 1330], [1230, 1440], [1200, 1530], [1000, 1590], [700, 1590], [470, 1510], [390, 1470], [220, 1410], [110, 1380], [200, 1330], [330, 1180], [320, 1000], [305, 700], [260, 630], [365, 380]],
                "twigs": [[0, 180, 330, 900], [180, 180, 200, 300]]},
    "rooftop": {"src": "韓文小鎮建築冬版-屋頂日記.webp",
                "protect": [[405, 420], [470, 385], [600, 330], [780, 330], [860, 390], [1085, 425], [1090, 480], [1100, 640], [1040, 660], [1190, 885], [1165, 1080], [1270, 1190], [1300, 1290], [1200, 1390], [1180, 1450], [1000, 1530], [700, 1560], [450, 1540], [340, 1470], [170, 1390], [160, 1330], [160, 1220], [240, 1170], [240, 945], [215, 930], [245, 700], [200, 690], [185, 660]],
                "twigs": [[1100, 320, 300, 760], [400, 210, 400, 130]]},
    "study": {"src": "韓文小鎮建築冬版-自習室.webp",
              "protect": [[345, 525], [430, 400], [535, 205], [560, 160], [720, 195], [900, 240], [1080, 205], [1235, 140], [1262, 125], [1272, 165], [1320, 220], [1445, 345], [1385, 370], [1385, 430], [1590, 580], [1625, 625], [1540, 650], [1530, 900], [1600, 950], [1610, 1090], [1700, 1110], [1650, 1150], [1450, 1200], [1300, 1245], [1000, 1265], [700, 1265], [450, 1245], [250, 1180], [130, 1120], [220, 1060], [350, 960], [415, 930], [415, 570]],
              "twigs": [[30, 20, 310, 900], [340, 20, 170, 230], [340, 250, 170, 240], [340, 570, 70, 350]]},
    "shop": {"src": "韓文小鎮建築冬版-商店冒險中心.webp",
             "clip": [[0, 0], [600, 0], [742, 340], [748, 385], [800, 455], [848, 512], [890, 555], [930, 592], [922, 650], [850, 665], [852, 850], [900, 880], [903, 1000], [860, 1050], [868, 1140], [700, 1240], [560, 1240], [0, 1240]],
             "protect": [[170, 600], [240, 500], [345, 395], [440, 385], [690, 350], [715, 385], [780, 470], [905, 600], [895, 625], [845, 640], [845, 880], [890, 900], [890, 990], [845, 1050], [850, 1120], [690, 1190], [580, 1180], [420, 1130], [250, 1060], [130, 1010], [130, 930], [190, 880], [235, 800], [235, 650]],
             "twigs": [[60, 60, 290, 420]]},
    "adventure": {"src": "韓文小鎮建築冬版-商店冒險中心.webp",
                  "clip": [[1272, 118], [1330, 118], [1582, 330], [1582, 800], [1562, 810], [1562, 930], [1500, 975], [1430, 990], [1310, 985], [1240, 940], [1100, 935], [1030, 905], [1040, 620], [1020, 570], [1020, 460], [990, 440], [990, 408]],
                  "protect": [[1272, 135], [1310, 150], [1555, 380], [1555, 410], [1480, 420], [1570, 490], [1570, 580], [1560, 700], [1550, 920], [1430, 970], [1320, 965], [1240, 925], [1100, 915], [1045, 890], [1050, 600], [1040, 560], [1040, 480], [1140, 400], [1010, 415], [1010, 400]],
                  "twigs": []},
    "library": {"src": "韓文小鎮建築冬版-圖書館.webp",
                "protect": [[355, 575], [470, 465], [735, 125], [760, 72], [800, 100], [1205, 235], [1222, 275], [1252, 285], [1246, 215], [1300, 200], [1352, 230], [1342, 390], [1592, 550], [1598, 588], [1520, 640], [1525, 830], [1560, 870], [1600, 980], [1615, 1085], [1700, 1140], [1400, 1230], [1250, 1262], [860, 1292], [640, 1272], [300, 1205], [170, 1170], [90, 1110], [180, 1060], [370, 1000], [402, 900], [410, 610], [355, 605]],
                "twigs": [[60, 20, 300, 900], [360, 20, 260, 540], [360, 610, 45, 290], [1140, 60, 190, 138]]},
    "home": {"src": "韓文小鎮建築冬版-我的小屋.webp",
             "protect": [[215, 850], [225, 800], [350, 690], [480, 530], [512, 570], [505, 465], [520, 440], [590, 440], [605, 470], [592, 500], [700, 465], [870, 410], [910, 403], [945, 440], [1010, 570], [1130, 720], [1218, 800], [1215, 845], [1145, 870], [1140, 1065], [1180, 1055], [1260, 1080], [1285, 1150], [1245, 1240], [1350, 1290], [1240, 1350], [1200, 1420], [1130, 1470], [1000, 1515], [990, 1565], [945, 1565], [900, 1530], [700, 1548], [640, 1535], [480, 1485], [330, 1470], [200, 1420], [110, 1360], [65, 1290], [120, 1250], [115, 1190], [80, 1050], [150, 1015], [235, 1000], [215, 940], [275, 880]],
             "twigs": [[40, 130, 440, 680], [60, 780, 160, 250], [530, 130, 120, 308]]},
    "bookstore": {"src": "韓文小鎮建築冬版-書店.webp",
                  "protect": [[118, 865], [125, 830], [200, 730], [295, 505], [390, 490], [465, 480], [455, 390], [480, 364], [540, 368], [546, 400], [860, 265], [893, 268], [908, 320], [1010, 430], [1118, 545], [1090, 570], [1045, 590], [1050, 680], [1180, 770], [1262, 840], [1250, 862], [1172, 900], [1178, 1060], [1215, 990], [1226, 975], [1240, 1000], [1262, 1080], [1282, 1150], [1290, 1230], [1310, 1330], [1370, 1338], [1180, 1400], [1130, 1450], [1000, 1480], [900, 1490], [640, 1530], [330, 1510], [150, 1455], [60, 1390], [120, 1340], [115, 1300], [150, 1230], [168, 1140], [200, 1110], [200, 890]],
                  "twigs": [[20, 100, 430, 780], [440, 180, 80, 184], [80, 880, 120, 230], [500, 180, 90, 184]]},
    "cinema": {"src": "韓文小鎮建築冬版-電影院.webp",
               "protect": [[238, 765], [250, 740], [380, 690], [465, 640], [440, 540], [472, 500], [538, 265], [600, 265], [595, 230], [625, 188], [675, 208], [682, 275], [780, 290], [830, 260], [1090, 98], [1120, 103], [1282, 330], [1277, 350], [1402, 440], [1402, 520], [1555, 630], [1552, 652], [1500, 680], [1500, 800], [1524, 765], [1545, 830], [1570, 890], [1595, 960], [1640, 1050], [1700, 1080], [1600, 1130], [1540, 1180], [1380, 1230], [1000, 1250], [600, 1250], [300, 1200], [130, 1135], [90, 1110], [170, 1060], [180, 980], [290, 960], [285, 770]],
               "twigs": [[90, 60, 370, 580], [460, 60, 90, 210], [120, 640, 170, 340], [550, 70, 120, 118]]},
}
CUT = """const J=%s,i=await img(J.url),W=i.naturalWidth,H=i.naturalHeight,[c,x]=cv(W,H);x.drawImage(i,0,0);const D=x.getImageData(0,0,W,H),d=D.data;
const mask=(f)=>{const[m,y]=cv(W,H);y.fillStyle='#fff';f(y);const a=y.getImageData(0,0,W,H).data,o=new Uint8Array(W*H);for(let k=0;k<o.length;k++)o[k]=a[k*4+3];return o},poly=(p,b)=>mask(y=>{if(b)y.filter=`blur(${b}px)`;y.beginPath();p.forEach(([a,e])=>y.lineTo(a,e));y.fill()});
// 背景色：四角的平均，再依位置內插
const corner=(X,Y)=>{const s=[0,0,0];for(let a=0;a<40;a++)for(let b=0;b<40;b++)for(let k=0;k<3;k++)s[k]+=d[((Y+b)*W+X+a)*4+k]/1600;return s},Q=[corner(4,4),corner(W-44,4),corner(4,H-44),corner(W-44,H-44)];
const bg=(X,Y,k)=>{const u=X/W,v=Y/H;return(Q[0][k]*(1-u)+Q[1][k]*u)*(1-v)+(Q[2][k]*(1-u)+Q[3][k]*u)*v};
const dist=new Float32Array(W*H);for(let Y=0;Y<H;Y++)for(let X=0;X<W;X++){const o=Y*W+X;let m=0;for(let k=0;k<3;k++)m=Math.max(m,Math.abs(d[o*4+k]-bg(X,Y,k)));dist[o]=m}
const P=poly(J.protect),T=mask(y=>J.twigs.forEach(r=>y.fillRect(...r))),C=J.clip?poly(J.clip,3):null;
// 從邊緣往內填：只走接近背景色的地方
const seen=new Uint8Array(W*H),st=[];for(let X=0;X<W;X++)st.push(X,(H-1)*W+X);for(let Y=0;Y<H;Y++)st.push(Y*W,Y*W+W-1);
while(st.length){const o=st.pop();if(seen[o]||P[o]>127||dist[o]>11)continue;seen[o]=1;const X=o%%W;if(X)st.push(o-1);if(X<W-1)st.push(o+1);if(o>=W)st.push(o-W);if(o<W*(H-1))st.push(o+W)}
const near=(o)=>{const X=o%%W;for(let b=-2;b<=2;b++)for(let a=-2;a<=2;a++){const q=o+b*W+a;if(q>=0&&q<W*H&&seen[q])return true}return false};
for(let o=0;o<W*H;o++){let a=1;if(P[o]<128){const t=T[o]>127;if(t)a=Math.min(1,Math.max(0,(dist[o]-7)/26));else if(seen[o])a=0;else if(near(o))a=Math.min(1,Math.max(0,(dist[o]-7)/30))}
 if(a>0&&a<1)for(let k=0;k<3;k++)d[o*4+k]=Math.max(0,Math.min(255,(d[o*4+k]-bg(o%%W,o/W|0,k)*(1-a))/a));if(C)a*=C[o]/255;d[o*4+3]=Math.round(a*255)}
// 丟掉零星小碎點（飄雪），再取外框
{const lab=new Uint8Array(W*H);for(let s=0;s<W*H;s++){if(lab[s]||d[s*4+3]<40)continue;const q=[s],all=[];lab[s]=1;while(q.length){const o=q.pop();all.push(o);for(const n of[o-1,o+1,o-W,o+W])if(n>=0&&n<W*H&&!lab[n]&&d[n*4+3]>=40){lab[n]=1;q.push(n)}}if(all.length<700)for(const o of all)d[o*4+3]=0}}
let x0=W,y0=H,x1=0,y1=0;for(let o=0;o<W*H;o++)if(d[o*4+3]>60){const X=o%%W,Y=o/W|0;x0=Math.min(x0,X);x1=Math.max(x1,X);y0=Math.min(y0,Y);y1=Math.max(y1,Y)}
x.putImageData(D,0,0);const[w,h]=[x1-x0+1,y1-y0+1],s=Math.min(J.w/w,J.h/h),[cc,xx]=cv(w,h);xx.drawImage(c,-x0,-y0);const f=fit(cc,Math.round(w*s),Math.round(h*s)),[r,z]=cv(J.w,J.h);z.drawImage(f,Math.round((J.w-f.width)/2),J.h-f.height);return enc(r,.8)"""

def size(p):
    import struct
    b = p.read_bytes()[:40]  # VP8X／VP8L／VP8
    if b[12:16] == b"VP8X": return int.from_bytes(b[24:27], "little") + 1, int.from_bytes(b[27:30], "little") + 1
    if b[12:16] == b"VP8L": n = int.from_bytes(b[21:25], "little"); return (n & 0x3FFF) + 1, (n >> 14 & 0x3FFF) + 1
    return struct.unpack("<HH", b[26:30])

g = v2.Page(800, 600, False)
try:
    g.cmd("Page.navigate", url=kt.BASE + "/content/town.json"); g.until("location.pathname.includes('town.json')"); g.js(LIB)
    if MODE == "winter":
        out = ART / "buildings/v3"; out.mkdir(exist_ok=True)
        for b in WINTER:
            w, h = size(ART / f"buildings/bldg-{b}.webp"); w, h = BW, round(h * BW / w)
            job = {"url": url(SRC / WINTER[b]["src"]), "w": w, "h": h, **WINTER[b]}
            data = base64.b64decode(g.js(CUT % json.dumps(job)))
            (out / f"{b}-winter.webp").write_bytes(data); print(f"{b:10} {w}×{h} {len(data) // 1024} KB")
    else:
        M, seen = sorted(SRC.glob("韓文小鎮*.webp")), {}
        # M 的原圖檔名不固定：縮小後和現有圖片比對，找出同一張
        THUMB = "const i=await img(%s),c=fit((()=>{const[a,x]=cv(i.naturalWidth,i.naturalHeight);x.drawImage(i,0,0);return a})(),32,16);return [...px(c)]"
        thumbs = {m: g.js(THUMB % json.dumps(url(m))) for m in M if "冬版" not in m.name}
        ENC = """const J=%s,load=async(u)=>{const i=await img(u),[c,x]=cv(i.naturalWidth,i.naturalHeight);x.drawImage(i,0,0);return c},cover=(s,w,h)=>{const k=Math.max(w/s.width,h/s.height),[c,x]=cv(Math.round(w/k),Math.round(h/k));x.drawImage(s,(c.width-s.width)/2,(c.height-s.height)/2);return fit(c,w,h)};
const s=await load(J.src),old=await load(J.old),r=cover(s,J.w,J.h),o=[];const show=async(b)=>load('data:image/webp;base64,'+b),A=px(r);
const e=await enc(r,J.q),n=await show(e);return{b:e,n:psnr(A,px(n)),o:J.w===old.width&&J.h===old.height?psnr(A,px(old)):null}"""
        jobs = [(f, .48) for f in (ART / "map/v3").glob("*.webp")] + [(f, .6) for f in (ART / "map/banner").glob("*.webp") if not f.stem.endswith("-s")]
        jobs += [(f, .66) for f in (ART / "interiors").glob("*.webp")] + [(f, .62) for f in (ART / "adventure").glob("*.webp")] + [(f, .8) for f in (ART / "buildings").glob("*.webp")]
        t0 = t1 = 0
        for f, q in sorted(jobs):
            if f.parent.parent.name == "map":
                a = g.js(THUMB % json.dumps(url(f))); src = min(thumbs, key=lambda m: sum(abs(x - y) for x, y in zip(a, thumbs[m])))
            else:
                src = RAW / f.parent.name / f"{f.stem}.png"
                if f.parent.name == "buildings" or not src.exists(): src = f  # 建築裁過邊，直接用現有檔
            (w, h), was = size(f), f.stat().st_size
            if f.parent.name == "buildings" and w > BW: w, h = BW, round(h * BW / w)
            r = g.js(ENC % json.dumps({"src": url(src), "old": url(f), "w": w, "h": h, "q": q})); data = base64.b64decode(r["b"])
            keep = len(data) < was * .92
            if keep: NEW[f] = data
            if f.parent.name == "banner":  # 手機用的小張
                sm = g.js(ENC % json.dumps({"src": url(src), "old": url(f), "w": 1100, "h": round(h * 1100 / w), "q": .62})); NEW[f.with_name(f.stem + "-s.webp")] = base64.b64decode(sm["b"])
            t0 += was; t1 += len(data) if keep else was
            print(f"{f.relative_to(ART)!s:46} {w}×{h} {was // 1024:4} → {len(data) // 1024:4} KB  PSNR {r['o']} → {r['n']}  {'' if keep else '保留舊檔'}  來源 {src.name[:46]}")
        for f, d in NEW.items(): f.write_bytes(d)  # 全部算完才寫入，中途失敗不會留下一半
        print(f"合計 {t0 / 1e6:.2f} → {t1 / 1e6:.2f} MB（不含手機小張）")
finally: g.close(); kt.srv.shutdown()
