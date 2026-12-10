"""Enrich a collected snapshot using Blizzard's official Korean item API only."""
import json
from pathlib import Path
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
import urllib.parse
import time
from collect import authenticate, api, get_json, ROOT

OUTPUT = Path("output")
SNAPSHOT = OUTPUT / "snapshot.json"
CACHE = Path("cache/catalog.json")
MAX_DETAIL = 350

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
    return {
        "name": name, "class": name_of(cls), "class_id": cls.get("id"),
        "subclass": name_of(sub), "subclass_id": sub.get("id"),
        "quality": name_of(d.get("quality") or {}),
        "quality_id": (d.get("quality") or {}).get("type"),
        "source": "blizzard-forever",
    }

def search_catalog(headers, ids, known):
    # Search in bounded ID ranges to avoid global search result limits.
    ranges = sorted({(i // 500) * 500 for i in ids if i not in known})
    errors = []
    for lo in ranges[:160]:
        for page in range(1, 7):
            query = urllib.parse.urlencode({"namespace":"static-forever-kr","locale":"ko_KR","id":f"[{lo},{lo+499}]","orderby":"id","_page":page,"_pageSize":100})
            try:
                response,_ = get_json(ROOT+"/data/wow/search/item?"+query,headers)
            except RuntimeError as e:
                errors.append(str(e))
                # If endpoint is unsupported or query invalid, stop rather than hammer it.
                if len(errors) >= 3: return errors
                break
            rows = response.get("results", [])
            if not isinstance(rows,list): break
            for row in rows:
                d = row.get("data") or {}
                i = d.get("id")
                if i not in ids or not lo <= i <= lo+499: continue
                m = metadata(d)
                if m and m["class_id"] is not None: known[i] = m
            if not rows or page >= (response.get("pageCount") or 1): break
            time.sleep(.12)
    return errors

def main():
    snap = json.loads(SNAPSHOT.read_text(encoding="utf-8"))
    counts = Counter()
    for market in snap["markets"].values():
        for row in market["items"]: counts[row["id"]] += row["listings"]
    ids = set(counts)
    known = {}
    if CACHE.exists():
        old = json.loads(CACHE.read_text(encoding="utf-8"))
        known = {int(k):v for k,v in old.items() if isinstance(v,dict) and v.get("name") and v.get("source")=="blizzard-forever"}
    for k,v in snap["items"].items():
        if v.get("name"): known.setdefault(int(k),{**v,"source":"blizzard-forever"})
    headers = authenticate()
    errors = search_catalog(headers, ids, known)
    print("Search errors:",errors[:3],flush=True)
    # Only limited individual requests, prioritized by frequency.
    missing = [i for i,_ in counts.most_common() if i not in known][:MAX_DETAIL]
    def detail(i):
        try:
            d,_ = api(f"/data/wow/item/{i}",headers,"static-forever-kr")
            return i, metadata(d), None
        except RuntimeError as e:
            return i,None,str(e)
    detail_errors = Counter()
    # At most four simultaneous requests; throttle batches.
    with ThreadPoolExecutor(max_workers=4) as pool:
        for start in range(0,len(missing),4):
            for i,m,e in pool.map(detail,missing[start:start+4]):
                if m: known[i]=m
                elif e: detail_errors[e.split(":")[0]]+=1
            time.sleep(.35)
    CACHE.parent.mkdir(exist_ok=True)
    CACHE.write_text(json.dumps({str(i):m for i,m in known.items()},ensure_ascii=False,separators=(",",":")),encoding="utf-8")
    snap["items"] = {str(i):known[i] for i in ids if i in known}
    SNAPSHOT.write_text(json.dumps(snap,ensure_ascii=False,separators=(",",":")),encoding="utf-8")
    report = {"distinct_ids":len(ids),"known_names":len(snap["items"]),"known_categories":sum(m.get("class_id") is not None for m in snap["items"].values()),"unresolved":len(ids)-len(snap["items"]),"detail_errors":dict(detail_errors),"search_errors":errors[:3],"examples":{str(i):known[i] for i in list(counts)[:10] if i in known}}
    (OUTPUT/"catalog-report.json").write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding="utf-8")
    print(json.dumps(report,ensure_ascii=False,indent=2))

if __name__ == "__main__": main()
