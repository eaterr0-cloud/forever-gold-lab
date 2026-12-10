"""Extract observed health and classification from attributed EG Link live Forever datasets."""
import json
import re
from datetime import datetime, timezone
from pathlib import Path
from npc_backfill import fetch, SOURCE
from npc_names import read, save, DROPS

OUT=Path("site/data/npc-stats.json")
CLASSES={0:"normal",1:"elite",2:"rareelite",3:"worldboss",4:"rare",5:"trivial",6:"minus"}

def valid_health(raw):
    result={}
    if not isinstance(raw,dict):return result
    for level,values in raw.items():
        if not str(level).isdigit() or not isinstance(values,list):continue
        clean=sorted({v for v in values if type(v) is int and 0<v<=100000000})
        if clean:result[str(level)]={"min":clean[0],"max":clean[-1],"distinct":len(clean)}
    return result

def main():
    ids={str(m["id"]) for m in read(DROPS,{})["mobs"]}
    index=fetch("index.json")
    if index.get("license")!="CC BY 4.0":raise ValueError("Check upstream license")
    builds=index["products"]["wowf"]
    ordered=sorted([b for b in builds if re.fullmatch(r"1\.60\.\d+\.\d+",b)],key=lambda b:tuple(map(int,b.split("."))),reverse=True)
    stats={i:{} for i in ids}; errors=[]
    for build in ordered[:36]:
        datasets=builds[build]
        for dataset in ("creatures","creature_details.koKR","creature_details.enUS"):
            if dataset not in datasets:continue
            if dataset!="creatures" and all("rank" in s for s in stats.values()):continue
            try:
                rows=fetch(f"wowf/{build}/{dataset}.json")["creatures"]
                if not isinstance(rows,dict):raise ValueError("Unexpected schema")
            except (OSError,ValueError,KeyError,TypeError) as e:
                errors.append([build,dataset,type(e).__name__]);continue
            for i in ids & rows.keys():
                r=rows[i];s=stats[i]
                if dataset=="creatures":
                    c=r.get("combatLog") or {}
                    # Use the newest observed build per level; do not merge pre-patch health.
                    health=valid_health(c.get("maxHealth"))
                    if health:
                        dest=s.setdefault("health",{})
                        for level,v in health.items():
                            if level not in dest:
                                dest[level]={**v,"build":build,"sources":c.get("sources")}
                    if "observedRank" not in s:
                        classes=r.get("classifications")
                        if isinstance(classes,list) and classes:
                            s["observedRank"]={"values":sorted(set(str(x) for x in classes)),"build":build}
                elif "rank" not in s and type(r.get("classification")) is int and r["classification"] in CLASSES:
                    s["rank"]=CLASSES[r["classification"]];s["rankBuild"]=build
        print(build,"health",sum(bool(x.get("health")) for x in stats.values()),"rank",sum("rank" in x or "observedRank" in x for x in stats.values()),flush=True)
    for s in stats.values():
        if "rank" not in s and s.get("observedRank"):
            values=s["observedRank"]["values"]
            if len(values)==1:
                s["rank"]=values[0];s["rankBuild"]=s["observedRank"]["build"]
            else:s["rank"]="mixed";s["rankBuild"]=s["observedRank"]["build"]
    stats={i:s for i,s in stats.items() if s}
    if not any(s.get("health") for s in stats.values()):raise RuntimeError("No health observations; keep previous dataset")
    save(OUT,{"source":SOURCE,"license":"CC BY 4.0","attribution":"Data from Efficient Games (https://efficient.games), licensed under CC BY 4.0. Filtered by NPC ID; newest observation per level, distinct values summarized as range.","updated_at":datetime.now(timezone.utc).isoformat(),"stats":stats})
    print(json.dumps({"total":len(ids),"health":sum(bool(x.get("health")) for x in stats.values()),"rank":sum("rank" in x for x in stats.values()),"errors":errors},ensure_ascii=False),flush=True)

if __name__=="__main__":
    assert valid_health({"55":[3000,3500,3000],"bad":[1],"56":[]})=={"55":{"min":3000,"max":3500,"distinct":2}}
    main()
