"""Collect official NPC vendor sell prices for observed loot, including non-auctionable items."""
import json, time, urllib.request, urllib.parse, urllib.error
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from collections import Counter
from datetime import datetime, timezone
from collect import authenticate, ROOT

OUT=Path("site/data/vendor-prices.json")
DROPS=Path("site/data/drops.json")
RETRY=Path("state/vendor-retries.json")
def read(p,d):
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else d
def save(p,d):
    p.parent.mkdir(parents=True,exist_ok=True)
    tmp=p.with_suffix(".tmp")
    tmp.write_text(json.dumps(d,ensure_ascii=False,separators=(",",":")),encoding="utf-8")
    tmp.replace(p)
def lookup(i,headers):
    url=ROOT+f"/data/wow/item/{i}?"+urllib.parse.urlencode({"namespace":"static-forever-kr","locale":"ko_KR"})
    try:
        with urllib.request.urlopen(urllib.request.Request(url,headers=headers),timeout=8) as r:
            d=json.load(r)
        p=d.get("sell_price")
        if d.get("id")!=i or type(p) is not int or p<0:return i,None,"missing_sell_price"
        name=d.get("name")
        if isinstance(name,dict):name=name.get("ko_KR")
        return i,{"price":p,"name":name,"class_id":(d.get("item_class") or {}).get("id")},None
    except urllib.error.HTTPError as e:return i,None,f"http_{e.code}"
    except (OSError,ValueError):return i,None,"network_or_parse"
def main():
    counts=Counter()
    for m in read(DROPS,{})["mobs"]:
        for mode in ("solo","duo","skin"):
            for row in (m.get(mode) or {}).get("items",[]):
                counts[row[0]]+=row[2]
    prev=read(OUT,{});known=prev.get("items",{})
    now=time.time()
    retry={k:v for k,v in read(RETRY,{}).items() if v>now and k not in known}
    pending=[i for i,_ in counts.most_common() if str(i) not in known and str(i) not in retry][:720]
    errors=Counter();added=0;attempted=0
    if pending:
        h=authenticate();deadline=time.monotonic()+330
        with ThreadPoolExecutor(max_workers=3) as pool:
            for start in range(0,len(pending),3):
                if time.monotonic()>=deadline:break
                for i,row,e in pool.map(lambda i:lookup(i,h),pending[start:start+3]):
                    attempted+=1
                    if row is not None:known[str(i)]=row;added+=1
                    else:
                        errors[e]+=1
                        retry[str(i)]=time.time()+(7*86400 if e in ("http_404","missing_sell_price") else 3600)
                if attempted%60==0:print("Vendor lookup",attempted,"added",added,flush=True)
                if any(errors[e] for e in ("http_429","http_401","http_403")):break
                time.sleep(.25)
    save(OUT,{"source":"Blizzard Game Data API","namespace":"static-forever-kr","locale":"ko_KR","updated_at":datetime.now(timezone.utc).isoformat(),"items":known})
    save(RETRY,retry)
    print(json.dumps({"total_loot_ids":len(counts),"known":sum(str(i) in known for i in counts),"added":added,"attempted":attempted,"errors":dict(errors)},ensure_ascii=False),flush=True)
if __name__=="__main__":main()
