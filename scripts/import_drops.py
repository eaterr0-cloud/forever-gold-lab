"""Transform openly licensed Forever Drop Tables observations. No addon code is reused."""
import json
from pathlib import Path
from datetime import datetime, timezone
import urllib.request
import subprocess
from collections import defaultdict

from import_everloot import collect as collect_everloot

URL="https://raw.githubusercontent.com/valcheffnet/DropTables/main/data/shared.json"
OUT=Path("site/data/drops.json")
EVERLOOT_OUT=OUT.with_name("everloot-drops.json")
MIN=1

def count(v,k):
    n=v.get(k,0)
    return n if isinstance(n,(int,float)) and n>=0 else 0

def loot(buckets):
    kills=sum(count(b,"kills") for b in buckets)
    opened=sum(count(b,"opened") for b in buckets)
    lootable=sum(count(b,"lootable") for b in buckets)
    if kills<MIN or opened<MIN: return None
    items=defaultdict(lambda:[0,0])
    for b in buckets:
        for key,v in b.get("items",{}).items():
            if not key.isdigit(): continue
            items[key][0]+=count(v,"drops")
            items[key][1]+=count(v,"qty")
    rows=[]
    factor=min(1,lootable/kills)
    for key,(drops,qty) in items.items():
        if drops<=0 or drops>opened or qty<drops: continue
        rows.append([int(key),round(factor*drops/opened,6),round(factor*qty/opened,6),drops])
    # The upstream money record uses total copper over opened corpses.
    # A missing money record is unknown, not proof of zero coins.
    money=[b.get("money") for b in buckets if count(b,"opened")>0]
    money_complete=bool(money) and all(isinstance(m,dict) and type(m.get("copper")) is int and m["copper"]>=0 for m in money)
    copper=round(factor*sum(m["copper"] for m in money)/opened,6) if money_complete else None
    result = {"kills": kills, "opened": opened, "items": rows, "money_per_kill_copper": copper}
    if not money_complete:
        return result

    if all(type(m.get("drops")) is int and m["drops"] >= 0 for m in money):
        drops = sum(m["drops"] for m in money)
        if drops <= opened:
            result["money_drops"] = drops
    paid = [m for m in money if m["copper"] > 0]
    if paid and all(type(m.get("min")) is int and type(m.get("max")) is int
                    and 0 < m["min"] <= m["max"] <= m["copper"] for m in paid):
        result["money_drop_range_copper"] = [min(m["min"] for m in paid), max(m["max"] for m in paid)]
    return result

def skin(d):
    n=count(d,"skinned")
    if n<MIN:return None
    rows=[]
    for k,v in d.get("items",{}).items():
        drops=count(v,"drops");qty=count(v,"qty")
        if k.isdigit() and 0<drops<=n and qty>=drops:
            rows.append([int(k),round(drops/n,6),round(qty/n,6),drops])
    return {"opened":n,"items":rows}

def main():
    req=urllib.request.Request(URL,headers={"User-Agent":"ForeverGoldLab/1.0"})
    with urllib.request.urlopen(req,timeout=60) as r:
        raw=r.read(30*1024*1024)
    d=json.loads(raw)
    if not isinstance(d.get("mobs"),dict):raise ValueError("Unexpected drop schema")
    if "cc by sa" not in str(d.get("license","")).lower().replace("-"," ").replace("_"," "):raise ValueError("Upstream license must be checked")
    mobs=[]
    for k,m in d["mobs"].items():
        if not k.isdigit():continue
        buckets=m.get("buckets",{})
        solo=loot([buckets.get("1",{})])
        duo=loot([buckets.get("2",{})])
        skins=skin(m.get("skins",{}))
        # Blackthornes-only observations do not contain actual coin records.
        contributors=m.get("from") or {}
        if solo and contributors and all(str(key).startswith("blackthornes") for key in contributors):
            solo["money_per_kill_copper"]=None
            solo.pop("money_drops", None)
            solo.pop("money_drop_range_copper", None)
        if not any([solo,duo,skins]):continue
        maps=m.get("maps",{})
        mapid=max(maps,key=maps.get) if maps else None
        spots=m.get("spots",{}).get(str(mapid),{})
        xy=None
        if isinstance(spots,dict) and spots:
            cell=int(max(spots,key=spots.get))
            if 0<=cell<2500:xy=[round((cell//50+.5)*2,1),round((cell%50+.5)*2,1)]
        # Keep the upstream's bounded, weighted observation cells on every map.
        # These are observed locations, not simultaneous spawn counts.
        map_spots={}
        for mid,cells in (m.get("spots") or {}).items():
            if not str(mid).isdigit() or not isinstance(cells,dict):continue
            valid=[]
            for cell,n in cells.items():
                if not str(cell).isdigit() or not isinstance(n,(int,float)) or n<=0:continue
                c=int(cell)
                if 0<=c<2500:valid.append([round((c//50+.5)*2,1),round((c%50+.5)*2,1),round(n,3)])
            if valid:map_spots[str(mid)]=sorted(valid,key=lambda a:-a[2])[:40]
        mobs.append({"id":int(k),"name":m.get("name"),"minLevel":m.get("minLevel"),"maxLevel":m.get("maxLevel"),"map":mapid,"xy":xy,"spots":map_spots,"solo":solo,"duo":duo,"skin":skins})
    if len(mobs)<100:raise ValueError("Unexpectedly small observation dataset")
    out={"source":"Forever Drop Tables contributors","source_url":"https://github.com/valcheffnet/DropTables","license":"CC BY-SA 4.0","license_url":"https://creativecommons.org/licenses/by-sa/4.0/","built":d.get("built"),"fetched_at":datetime.now(timezone.utc).isoformat(),"min_opened":MIN,"mobs":mobs}
    OUT.parent.mkdir(parents=True,exist_ok=True)
    tmp=OUT.with_suffix(".tmp")
    tmp.write_text(json.dumps(out,ensure_ascii=False,separators=(",",":")),encoding="utf-8")
    tmp.replace(OUT)
    print("Drop observations:",len(mobs),"mobs;",sum(bool(m["solo"]) for m in mobs),"solo;",sum(bool(m["duo"]) for m in mobs),"duo;",sum(bool(m["skin"]) for m in mobs),"skinning")

    try:
        reference = collect_everloot({m["id"] for m in mobs})
        tmp = EVERLOOT_OUT.with_suffix(".tmp")
        tmp.write_text(json.dumps(reference, separators=(",", ":")) + "\n", encoding="utf-8")
        tmp.replace(EVERLOOT_OUT)
        print("Everloot reference:", len(reference["mobs"]), "mobs")
    except (OSError, ValueError, KeyError, subprocess.CalledProcessError) as error:
        print("Everloot refresh skipped; keeping existing data:", error)

if __name__=="__main__":
    assert loot([{"kills":100,"opened":80,"lootable":80,"items":{"1":{"drops":20,"qty":40}}}])["items"][0]==[1,.2,.4,20]
    main()
