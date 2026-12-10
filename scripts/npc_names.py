"""Resolve Korean NPC names by exact ID through Blizzard's Forever Game Data API."""
import json
import re
import time
import urllib.request
import urllib.parse
import urllib.error
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from collections import Counter
from datetime import datetime, timezone
from collect import authenticate, ROOT

DROPS=Path("site/data/drops.json")
OUT=Path("site/data/npc-names-ko.json")
RETRY=Path("state/npc-name-retries.json")
PRIORITY=[6521,11739,5858,6520,7107,11738,7132]
MAX_REQUESTS=180
BUDGET=140

def read(path,default):
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else default

def save(path,obj):
    path.parent.mkdir(parents=True,exist_ok=True)
    tmp=path.with_suffix(".tmp")
    tmp.write_text(json.dumps(obj,ensure_ascii=False,separators=(",",":")),encoding="utf-8")
    tmp.replace(path)

def lookup(npc,headers):
    query=urllib.parse.urlencode({"namespace":"static-forever-kr","locale":"ko_KR"})
    url=ROOT+f"/data/wow/creature/{npc}?"+query
    try:
        with urllib.request.urlopen(urllib.request.Request(url,headers=headers),timeout=8) as r:
            data=json.load(r)
        name=data.get("name")
        if isinstance(name,dict): name=name.get("ko_KR")
        if data.get("id")!=npc or not isinstance(name,str) or not re.search(r"[가-힣]",name):
            return npc,None,"missing_korean"
        return npc,name,None
    except urllib.error.HTTPError as e:
        return npc,None,f"http_{e.code}"
    except (OSError,ValueError,TimeoutError):
        return npc,None,"network_or_parse"

def main():
    if not DROPS.exists():
        print("No drop dataset yet.");return
    mobs=read(DROPS,{})["mobs"]
    previous=read(OUT,{})
    names=previous.get("names",{})
    sources=previous.get("sources",{k:{"type":"blizzard-api"} for k in names})
    retry=read(RETRY,{})
    now=time.time()
    retry={k:v for k,v in retry.items() if v>now and k not in names}
    ids={m["id"] for m in mobs}
    priority={v:i for i,v in enumerate(PRIORITY)}
    ordered=sorted(mobs,key=lambda m:(priority.get(m["id"],100),-int(m.get("maxLevel") or 0),-int((m.get("solo") or {}).get("opened") or 0)))
    pending=[m["id"] for m in ordered if str(m["id"]) not in names and str(m["id"]) not in retry][:MAX_REQUESTS]
    errors=Counter()
    attempted=0
    added=0
    if pending:
        headers=authenticate()
        deadline=time.monotonic()+BUDGET
        with ThreadPoolExecutor(max_workers=3) as pool:
            for start in range(0,len(pending),3):
                if time.monotonic()>=deadline:break
                for npc,name,error in pool.map(lambda i:lookup(i,headers),pending[start:start+3]):
                    attempted+=1
                    key=str(npc)
                    if name:
                        names[key]=name
                        sources[key]={"type":"blizzard-api"}
                        added+=1
                        retry.pop(key,None)
                    else:
                        errors[error]+=1
                        retry[key]=time.time()+(7*86400 if error in ("http_404","missing_korean") else 3600)
                if any(errors[x] for x in ("http_401","http_403","http_429")):break
                time.sleep(.2)
    if added or not OUT.exists():
        save(OUT,{**previous,"source":previous.get("source","Blizzard Game Data API"),"locale":"ko_KR","namespace":"static-forever-kr","updated_at":datetime.now(timezone.utc).isoformat(),"names":names,"sources":sources})
    save(RETRY,retry)
    print(json.dumps({"npc_count":len(ids),"named":sum(str(i) in names for i in ids),"attempted":attempted,"added":added,"errors":dict(errors),"priority_names":{str(i):names.get(str(i)) for i in PRIORITY}},ensure_ascii=False))

if __name__=="__main__":
    main()
