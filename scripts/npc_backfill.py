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
CLASSIC_SOURCE="https://github.com/shagu/pfQuest"
CLASSIC_REVISION="104f35678ca39ab1fb78b655f815cc7016f5e0c8"
CLASSIC_TYPE="pfquest-classic-koKR"
MAX_BUILDS=36
MAX_BYTES=20*1024*1024

def fetch_text(url):
    request=urllib.request.Request(url,headers={"User-Agent":"ForeverGoldLab/1.0"})
    with urllib.request.urlopen(request,timeout=20) as response:
        body=response.read(MAX_BYTES+1)
    if len(body)>MAX_BYTES:raise ValueError("Dataset exceeds bound")
    return body.decode("utf-8")

def fetch(path):
    return json.loads(fetch_text(BASE+path))

def pfquest_units(text):
    pattern=r"""^\s*\[(\d+)\]\s*=\s*"((?:[^"\\\r\n]|\\["'\\])*)",?\s*$"""
    return {
        key:re.sub(r"""\\(["'\\])""",r"\1",name)
        for key,name in re.findall(pattern,text,re.M)
    }

def classic_names(mobs,names,sources,english_builds,errors):
    base=f"https://raw.githubusercontent.com/shagu/pfQuest/{CLASSIC_REVISION}/db/"
    english=pfquest_units(fetch_text(base+"enUS/units.lua"))
    korean=pfquest_units(fetch_text(base+"koKR/units.lua"))
    if not english or not korean:
        raise ValueError("Unexpected pfQuest NPC lookup")
    added=0
    missing_english={}
    for mob in mobs:
        key=str(mob["id"])
        name=korean.get(key,"")
        original=mob.get("name")
        if key in names or key not in english or not re.search(r"[가-힣]",name):
            continue
        if not original:
            missing_english[key]=name
            continue
        if original.casefold()!=english[key].casefold():
            continue
        names[key]=name
        sources[key]={"type":CLASSIC_TYPE}
        added+=1
    for build in english_builds:
        if not missing_english:
            break
        try:
            rows=fetch(f"wowf/{build}/creature_details.enUS.json")["creatures"]
            if not isinstance(rows,dict):
                raise ValueError("Unexpected creature details")
        except (OSError,ValueError,KeyError,TypeError) as e:
            errors.append({"build":build,"locale":"enUS","error":type(e).__name__})
            continue
        for key in missing_english.keys() & rows.keys():
            original=(rows[key] or {}).get("name")
            if not isinstance(original,str) or not original:
                continue
            name=missing_english.pop(key)
            if original.casefold()!=english[key].casefold():
                continue
            names[key]=name
            sources[key]={"type":CLASSIC_TYPE,"english_build":build}
            added+=1
    return added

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
    pending={i for i in ids if i not in names or sources.get(i,{}).get("type")==CLASSIC_TYPE}
    for build in candidates[:MAX_BUILDS]:
        if not pending:break
        try:
            data=fetch(f"wowf/{build}/creature_details.koKR.json")
            rows=data["creatures"]
            if not isinstance(rows,dict):raise ValueError("Unexpected creature details")
            scanned.append(build)
            added=0
            resolved=[]
            for i in pending:
                name=(rows.get(i) or {}).get("name")
                if not isinstance(name,str) or not re.search(r"[가-힣]",name):continue
                names[i]=name
                sources[i]={"type":"eg-link-koKR","build":build}
                added+=1
                resolved.append(i)
            pending.difference_update(resolved)
            print(build,"added",added,"coverage",len(ids & names.keys()),flush=True)
        except (OSError,ValueError,KeyError,TypeError) as e:
            errors.append({"build":build,"error":type(e).__name__})
    if not scanned and not ids.issubset(names):raise RuntimeError("No Korean server-cache dataset available")
    try:
        english_builds=[build for build in scanned if "creature_details.enUS" in builds[build]]
        print("Classic matching names added:",classic_names(mobs,names,sources,english_builds,errors),flush=True)
    except (OSError,ValueError) as e:
        errors.append({"source":"pfQuest","error":type(e).__name__})
    save(OUT,{**prev,"classic":{"source":CLASSIC_SOURCE,"revision":CLASSIC_REVISION,"license":"MIT","notice":"licenses/pfquest-MIT.txt"},"source":"Blizzard API and EG Link Korean server-cache observations","locale":"ko_KR","namespace":"static-forever-kr","updated_at":datetime.now(timezone.utc).isoformat(),"names":names,"sources":sources,"fallback":{"source":SOURCE,"license":"CC BY 4.0","builds":scanned,"attribution":"Data from Efficient Games (https://efficient.games), licensed under CC BY 4.0. Extracted NPC names by ID; Blizzard game content is included for reference."}})
    print(json.dumps({"total":len(ids),"before":before,"after":len(ids & names.keys()),"unresolved":len(ids-names.keys()),"added":len(ids & names.keys())-before,"errors":errors},ensure_ascii=False),flush=True)

if __name__=="__main__":main()
