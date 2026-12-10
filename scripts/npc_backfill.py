"""Backfill missing Korean NPC names using licensed observed Forever server caches."""
import json
import re
import urllib.request
import urllib.error
from datetime import datetime, timezone
from pathlib import Path
from npc_names import read, save, OUT, DROPS

BASE="https://raw.githubusercontent.com/JIVESCORP/eg-link-output-wowf/main/data/"
SOURCE="https://github.com/JIVESCORP/eg-link-output-wowf"
MAX_BUILDS=36
MAX_BYTES=20*1024*1024

def fetch(path):
    request=urllib.request.Request(BASE+path,headers={"User-Agent":"ForeverGoldLab/1.0"})
    with urllib.request.urlopen(request,timeout=20) as response:
        body=response.read(MAX_BYTES+1)
    if len(body)>MAX_BYTES:raise ValueError("Dataset exceeds bound")
    return json.loads(body)

def main():
    mobs=read(DROPS,{})["mobs"]
    ids={str(m["id"]) for m in mobs}
    prev=read(OUT,{})
    names=prev.get("names",{})
    sources=prev.get("sources",{k:{"type":"blizzard-api"} for k in names})
    before=len(ids & names.keys())
    index=fetch("index.json")
    if index.get("license")!="CC BY 4.0":raise ValueError("Check upstream license")
    builds=index["products"]["wowf"]
    candidates=sorted([b for b,v in builds.items() if re.fullmatch(r"1\.60\.\d+\.\d+",b) and "creature_details.koKR" in v],key=lambda b:tuple(map(int,b.split("."))),reverse=True)
    errors=[]; scanned=[]
    for build in candidates[:MAX_BUILDS]:
        if ids.issubset(names):break
        try:
            data=fetch(f"wowf/{build}/creature_details.koKR.json")
            rows=data["creatures"]
            if not isinstance(rows,dict):raise ValueError("Unexpected creature details")
            scanned.append(build)
            added=0
            for i in ids-names.keys():
                name=(rows.get(i) or {}).get("name")
                if not isinstance(name,str) or not re.search(r"[가-힣]",name):continue
                names[i]=name
                sources[i]={"type":"eg-link-koKR","build":build}
                added+=1
            print(build,"added",added,"coverage",len(ids & names.keys()),flush=True)
        except (OSError,ValueError,KeyError,TypeError) as e:
            errors.append({"build":build,"error":type(e).__name__})
    if not scanned and not ids.issubset(names):raise RuntimeError("No Korean server-cache dataset available")
    save(OUT,{**prev,"source":"Blizzard API and EG Link Korean server-cache observations","locale":"ko_KR","namespace":"static-forever-kr","updated_at":datetime.now(timezone.utc).isoformat(),"names":names,"sources":sources,"fallback":{"source":SOURCE,"license":"CC BY 4.0","builds":scanned,"attribution":"Data from Efficient Games (https://efficient.games), licensed under CC BY 4.0. Extracted NPC names by ID; Blizzard game content is included for reference."}})
    print(json.dumps({"total":len(ids),"before":before,"after":len(ids & names.keys()),"unresolved":len(ids-names.keys()),"added":len(ids & names.keys())-before,"errors":errors},ensure_ascii=False),flush=True)

if __name__=="__main__":main()
