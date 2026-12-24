#!/usr/bin/env python3
"""韓文小鎮｜首次載入量測：模擬行動網路（1.6 Mbps、延遲 150 ms、沒有快取），量首頁與地圖下載多少、多久看得到。

用法：python3 -I -X utf8 tools/measure-load.py [輸出資料夾] [--site=<另一個 site 資料夾>] [--date=YYYY-MM-DD]
瀏覽器控制沿用 test-town-map-v2.py。本機伺服器不壓縮文字檔，正式站的 JS／CSS／JSON 會更小；用來比較前後差異。
"""
import importlib.util, json, pathlib, sys, time
from concurrent.futures import ThreadPoolExecutor

HERE = pathlib.Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("v2", HERE / "test-town-map-v2.py")
v2 = importlib.util.module_from_spec(spec); spec.loader.exec_module(v2)
kt, OUT = v2.kt, v2.OUT
opt = {a.split("=", 1)[0]: a.split("=", 1)[1] for a in sys.argv[1:] if "=" in a}
if "--site" in opt: kt.ROOT[0] = pathlib.Path(opt["--site"]).resolve()
PAGES = {"首頁": ("/#/", "document.querySelector('.town-enter')", "(()=>{const i=document.querySelector('.te-scene img');return i&&i.complete&&i.naturalWidth})()"),
         "地圖": ("/#/map", "document.querySelector('.tm-dock')", "document.querySelector('.tm-cover.done')")}
SUM = """const r=performance.getEntriesByType('resource').filter(e=>e.name.startsWith(location.origin)),k=e=>/\\.(webp|png|svg)/.test(e.name)?'圖片':/\\.js/.test(e.name)?'程式':/\\.json/.test(e.name)?'資料':'其他';
const o={請求:r.length,KB:0};for(const e of r){o.KB+=e.transferSize/1024;o[k(e)]=(o[k(e)]||0)+e.transferSize/1024}for(const n in o)o[n]=Math.round(o[n]);
o.大檔=r.filter(e=>e.transferSize>40000).sort((a,b)=>b.transferSize-a.transferSize).map(e=>[e.name.split('/').slice(-2).join('/').split('?')[0],Math.round(e.transferSize/1024)]);return o"""


def run(job):
    name, w = job; path, shell, ready = PAGES[name]
    g = v2.Page(w, 812 if w < 400 else 900, w < 900)
    try:
        g.cmd("Network.enable"); g.cmd("Network.setCacheDisabled", cacheDisabled=True)
        g.cmd("Network.emulateNetworkConditions", offline=False, latency=150, downloadThroughput=200000, uploadThroughput=94000)
        if "--date" in opt: g.cmd("Page.addScriptToEvaluateOnNewDocument", source=f"{{const D=Date,o=new D('{opt['--date']}T12:00:00').getTime()-D.now();Date=class extends D{{constructor(...a){{a.length?super(...a):super(D.now()+o)}}static now(){{return D.now()+o}}}}}}")
        t = time.time(); g.cmd("Page.navigate", url=kt.BASE + path)
        a = g.until(shell, 40) and time.time() - t; b = g.until(ready, 40) and time.time() - t
        time.sleep(4)  # 之後才下載的也算進來
        return {"頁面": name, "寬度": w, "看到版面秒": a and round(a, 1), "主圖完成秒": b and round(b, 1), **g.js(SUM)}
    finally: g.close()


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(4) as ex: res = list(ex.map(run, [(n, w) for n in PAGES for w in (375, 1440)]))
    for r in res: print(json.dumps(r, ensure_ascii=False))
    files = [f for f in kt.ROOT[0].rglob("*") if f.is_file()] if hasattr(kt.ROOT[0], "rglob") else [f for f in pathlib.Path(kt.ROOT[0]).rglob("*") if f.is_file()]
    total = sum(f.stat().st_size for f in files); print(f"網站總容量 {total / 1e6:.2f} MB（{total / 1048576:.2f} MiB），{len(files)} 個檔案")
    (OUT / "load-results.json").write_text(json.dumps({"MB": round(total / 1e6, 2), "pages": res}, ensure_ascii=False, indent=1), encoding="utf-8")
    kt.srv.shutdown()
