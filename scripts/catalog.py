"""Incrementally enrich auction items using official Korean item metadata.

Metadata is optional: bounded work, cached successes and deferred retries.
No bulk search, no repeated retrieval of resolved items.
"""
import json
import os
from pathlib import Path
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
import urllib.parse
import urllib.request
import urllib.error
import time
from collect import authenticate, ROOT

OUTPUT = Path("output")
SNAPSHOT = OUTPUT / "snapshot.json"
CACHE = Path("cache/catalog.json")
MAX_DETAIL = max(1, min(720, int(os.environ.get('CATALOG_BATCH', '48'))))
WORKERS = 3
BUDGET_SECONDS = max(30, min(330, int(os.environ.get('CATALOG_BUDGET_SECONDS', '180'))))
REQUEST_TIMEOUT = 8

def localized(value):
    if isinstance(value, str): return value
    if isinstance(value, dict): return value.get("ko_KR") or value.get("en_US")
    return None

def name_of(obj):
    return localized(obj.get("name")) if isinstance(obj, dict) else None

def metadata(d):
    name = name_of(d)
    if not name: return None
    cls = d.get("item_class") or {}
    sub = d.get("item_subclass") or {}
    quality = d.get("quality") or {}
    return {
        "name": name, "class": name_of(cls), "class_id": cls.get("id"),
        "subclass": name_of(sub), "subclass_id": sub.get("id"),
        "quality": name_of(quality), "quality_id": quality.get("type"),
        "source": "blizzard-forever",
    }

def read_cache():
    if not CACHE.exists(): return {}, {}
    try:
        d = json.loads(CACHE.read_text(encoding="utf-8"))
        rows = d.get("items", {}) if d.get("version")==2 else d
        known = {int(k):v for k,v in rows.items() if k.isdigit() and isinstance(v,dict) and v.get("name") and v.get("source")=="blizzard-forever"}
        retry = {int(k):float(v) for k,v in d.get("retry_after",{}).items() if k.isdigit() and isinstance(v,(int,float))}
        return known,retry
    except (OSError,ValueError,TypeError,AttributeError):
        print("Catalogue cache unreadable; starting fresh.",flush=True)
        return {},{}

def write_cache(known,retry):
    CACHE.parent.mkdir(exist_ok=True)
    tmp = CACHE.with_suffix(".tmp")
    tmp.write_text(json.dumps({"version":2,"items":{str(i):m for i,m in known.items()},"retry_after":{str(i):t for i,t in retry.items()}},ensure_ascii=False,separators=(",",":")),encoding="utf-8")
    tmp.replace(CACHE)

def detail(i,headers):
    url=ROOT+f"/data/wow/item/{i}?"+urllib.parse.urlencode({"namespace":"static-forever-kr","locale":"ko_KR"})
    try:
        with urllib.request.urlopen(urllib.request.Request(url,headers=headers),timeout=REQUEST_TIMEOUT) as r:
            d=json.load(r)
        m=metadata(d)
        return i,m,None if m else "missing_name"
    except urllib.error.HTTPError as e:
        return i,None,f"http_{e.code}"
    except (TimeoutError,urllib.error.URLError,OSError,ValueError):
        return i,None,"network_or_parse"

def main():
    snap = json.loads(SNAPSHOT.read_text(encoding="utf-8"))
    counts = Counter()
    max_prices = {}
    for market in snap["markets"].values():
        for row in market["items"]:
            i=row["id"]
            counts[i] += row["listings"]
            p=row.get("min_unit_copper")
            if isinstance(p,int) and p>0:
                max_prices[i]=max(max_prices.get(i,0),p)
    ids = set(counts)
    known,retry = read_cache()
    for k,v in snap["items"].items():
        if v.get("name"): known.setdefault(int(k),{**v,"source":"blizzard-forever"})
    # Reuse exact official item IDs and categories already resolved by vendor collection.
    # Vendor records have no subclass/quality, so do not mark them as full catalogue hits.
    vendor_meta={}
    vendor_path=Path("site/data/vendor-prices.json")
    if vendor_path.exists():
        try:
            vendor_data=json.loads(vendor_path.read_text(encoding="utf-8"))
            if vendor_data.get("namespace")=="static-forever-kr":
                vendor_meta={int(k):v for k,v in vendor_data.get("items",{}).items() if k.isdigit() and isinstance(v,dict) and v.get("name")}
        except (ValueError,OSError,TypeError):
            print("Vendor metadata unavailable; continuing.",flush=True)
    now=time.time()
    retry={i:t for i,t in retry.items() if t>now and i not in known}
    # Prioritize high-value equipment, observed farming loot and commonly listed goods.
    eligible=ids-set(known)-set(retry)
    priority=[2801,18168,22383,14557,18405,14555,12640,284587,14146]
    loot_counts=Counter()
    drop_path=Path("site/data/drops.json")
    if drop_path.exists():
        try:
            for mob in json.loads(drop_path.read_text(encoding="utf-8")).get("mobs",[]):
                seen=set()
                for mode in ("solo","duo","skin"):
                    for entry in (mob.get(mode) or {}).get("items",[]):
                        if len(entry)>=1 and isinstance(entry[0],int): seen.add(entry[0])
                loot_counts.update(seen)
        except (ValueError,OSError,TypeError):
            print("Drop priority unavailable; proceeding with auction data.",flush=True)
    ranked=[
        sorted(eligible,key=lambda i:(-max_prices.get(i,0),i)),
        sorted(eligible & set(loot_counts),key=lambda i:(-loot_counts[i],-max_prices.get(i,0),i)),
        sorted(eligible,key=lambda i:(-counts[i],i)),
        sorted(eligible)
    ]
    pending=[]; selected=set()
    def add(i):
        if i in eligible and i not in selected and len(pending)<MAX_DETAIL:
            pending.append(i);selected.add(i)
    for i in priority: add(i)
    for i in ranked[0][:min(80,MAX_DETAIL//3)]:add(i)
    from itertools import zip_longest
    for pack in zip_longest(*ranked):
        for i in pack:
            if i is not None:add(i)
        if len(pending)>=MAX_DETAIL:break
    errors=Counter()
    attempted=0
    before=len(known)
    deadline=time.monotonic()+BUDGET_SECONDS
    write_cache(known,retry)
    if pending:
        headers=authenticate()
        with ThreadPoolExecutor(max_workers=WORKERS) as pool:
            for start in range(0,len(pending),WORKERS):
                if time.monotonic()>=deadline: break
                batch=pending[start:start+WORKERS]
                for i,m,e in pool.map(lambda i:detail(i,headers),batch):
                    attempted+=1
                    if m:
                        known[i]=m
                        retry.pop(i,None)
                    else:
                        errors[e]+=1
                        delay=7*86400 if e in ("http_404","missing_name") else 3600
                        retry[i]=time.time()+delay
                write_cache(known,retry)
                if attempted%12==0 or attempted==len(pending):
                    print(f"Catalogue progress: {attempted} attempted, {len(known)-before} added, {len(known)} cached",flush=True)
                if errors["http_429"] or errors["http_401"] or errors["http_403"]: break
                time.sleep(.25)
    snap["items"]={}
    for i in ids:
        m=known.get(i)
        v=vendor_meta.get(i)
        if m:
            snap["items"][str(i)]=m
        elif v:
            snap["items"][str(i)]={"name":v["name"],"class_id":v.get("class_id"),"source":"blizzard-forever-vendor"}
    print("Vendor metadata fallback:",sum(v.get("source")=="blizzard-forever-vendor" for v in snap["items"].values()),flush=True)
    SNAPSHOT.write_text(json.dumps(snap,ensure_ascii=False,separators=(",",":")),encoding="utf-8")
    report={"distinct_ids":len(ids),"known_names":len(snap["items"]),"known_categories":sum(m.get("class_id") is not None for m in snap["items"].values()),"unresolved":len(ids)-len(snap["items"]),"attempted":attempted,"added":len(known)-before,"deferred":sum(i in retry for i in ids),"detail_errors":dict(errors),"mode":"incremental","complete":ids.issubset(known)}
    (OUTPUT/"catalog-report.json").write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding="utf-8")
    print(json.dumps(report,ensure_ascii=False,indent=2),flush=True)

if __name__ == "__main__": main()
