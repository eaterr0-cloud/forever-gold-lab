"""Prepare compact public market data and rolling history from official snapshots."""
import json
from datetime import datetime, timezone, timedelta
from email.utils import parsedate_to_datetime
from pathlib import Path

STATE=Path("state/history")
PUBLIC=Path("site/data")

def save(path,data):
    path.parent.mkdir(parents=True,exist_ok=True)
    tmp=path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data,ensure_ascii=False,separators=(",",":")),encoding="utf-8")
    tmp.replace(path)

def timestamp(s):
    return datetime.fromisoformat(s.replace("Z","+00:00"))

def source_time(m):
    dates=[parsedate_to_datetime(x) for x in m.get("source_last_modified",[]) if x]
    if not dates: raise ValueError("Missing source timestamp")
    return max(dates).astimezone(timezone.utc)

def compare(now,then):
    if now is None or then is None or then<=0: return None
    return round((now/then-1)*100,2)

def baseline(history, target, tolerance):
    choices=[(abs((timestamp(s["at"])-target).total_seconds()),s) for s in history if timestamp(s["at"])<=target+tolerance]
    if not choices: return None
    distance,s=min(choices,key=lambda x:x[0])
    return s if distance<=tolerance.total_seconds() else None

def main():
    snap=json.loads(Path("output/snapshot.json").read_text(encoding="utf-8"))
    manifest={"region":"kr","collected_at":snap["collected_at"],"markets":{},"source":"Blizzard Game Data API"}
    for key,m in snap["markets"].items():
        now=source_time(m)
        directory=STATE/key
        history=[]
        for p in directory.glob("*.json"):
            history.append(json.loads(p.read_text(encoding="utf-8")))
        h24=baseline(history,now-timedelta(days=1),timedelta(hours=2))
        h7=baseline(history,now-timedelta(days=7),timedelta(hours=12))
        prior=baseline([s for s in history if timestamp(s["at"])<now],now-timedelta(hours=1),timedelta(minutes=45))
        rows=[]
        compact={}
        for a in m["items"]:
            i=str(a["id"]);meta=snap["items"].get(i,{})
            price=a["min_unit_copper"];qty=a["quantity"]
            compact[i]=[price,qty]
            def old(h):
                return h["rows"].get(i,[None,None]) if h else [None,None]
            p1,q1=old(prior);p24,q24=old(h24);p7,q7=old(h7)
            rows.append({"id":a["id"],"name":meta.get("name"),"class_id":meta.get("class_id"),"category":meta.get("class"),"subclass":meta.get("subclass"),"quality":meta.get("quality_id"),"price":price,"qty":qty,"listings":a["listings"],"buyout_qty":a["buyout_quantity"],"change1":compare(price,p1),"change24":compare(price,p24),"change7":compare(price,p7),"qty_change24":None if q24 is None else qty-q24})
        # Only retain one snapshot per source hour; no duplicate history from stale upstream.
        path=directory/(now.strftime("%Y%m%dT%H")+".json")
        if not path.exists(): save(path,{"at":now.isoformat(),"rows":compact})
        # Keep all hourly samples for 26 hours and one per UTC day for older dates.
        keep_days={}
        for p in sorted(directory.glob("*.json"),reverse=True):
            dt=datetime.strptime(p.stem,"%Y%m%dT%H").replace(tzinfo=timezone.utc)
            age=now-dt
            if age>timedelta(days=8) or (age>timedelta(hours=26) and dt.date() in keep_days):
                p.unlink()
            elif age>timedelta(hours=26):
                keep_days[dt.date()]=True
        coverage=sum(bool(x["name"]) for x in rows)
        info={"source_at":now.isoformat(),"source_last_modified":m["source_last_modified"],"house_id":m["house_id"],"items":len(rows),"named_items":coverage,"listings":sum(x["listings"] for x in rows),"baseline1":prior["at"] if prior else None,"baseline24":h24["at"] if h24 else None,"baseline7":h7["at"] if h7 else None}
        save(PUBLIC/(key+".json"),{"market":key,**info,"rows":rows})
        manifest["markets"][key]=info
    save(PUBLIC/"manifest.json",manifest)
    print("Built six public aggregate market files; no raw auction identifiers.")
    print(json.dumps(manifest,ensure_ascii=False,indent=2))

if __name__=="__main__":
    assert compare(120,100)==20 and compare(10,None) is None
    main()
