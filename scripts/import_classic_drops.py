"""Build the Classic 1.12 fallback from WhatItDrops' CMaNGOS-derived data."""

import json
import re
import subprocess
import sys
from pathlib import Path

SOURCE = "https://github.com/SokratisV/WhatItDrops"
REVISION = "ff06b10922e339236f43a30eec96c9664a0c6ab1"
DUNGEONS = {
    389: "성난불길 협곡", 36: "죽음의 폐광", 43: "통곡의 동굴", 33: "그림자송곳니 성채",
    48: "검은심연 나락", 34: "스톰윈드 지하감옥", 47: "가시덩굴 우리", 90: "놈리건",
    189: "붉은십자군 수도원", 129: "가시덩굴 구릉", 70: "울다만", 209: "줄파락",
    349: "마라우돈", 109: "가라앉은 사원", 230: "검은바위 나락", 229: "검은바위 첨탑",
    429: "혈투의 전장", 329: "스트라솔름", 289: "스칼로맨스",
}

def dungeon_rosters(source):
    path = source / "WhatItDrops/Data/Forever/WhatItDropsBosses.lua"
    boss_text, npc_text = path.read_text().split("WhatItDropsInstanceNpc = {", 1)
    def read_rows(text):
        return {int(map_id): set(map(int, ids.split(",")))
                for map_id, ids in re.findall(r"^\[(\d+)\]=\{([\d,]+)\},", text, re.M)}
    bosses, rosters = read_rows(boss_text), read_rows(npc_text)
    bosses.setdefault(389, set()).update({11517, 11518, 11519, 11520})
    return [{"id": str(i), "name": name, "mobs": sorted(rosters[i] - bosses.get(i, set()))}
            for i, name in DUNGEONS.items()]

def extract(source, npc_ids):
    revision = subprocess.check_output(["git", "-C", str(source), "rev-parse", "HEAD"], text=True).strip()
    if revision != REVISION:
        raise ValueError("Use the pinned WhatItDrops revision")
    quests_file = source / "WhatItDrops/Data/Forever/WhatItDropsQuestItems.lua"
    quests = {int(i) for i in re.findall(r"^\[(\d+)\]=1,", quests_file.read_text(), re.M)}
    output = {}
    for path in sorted(source.glob("WhatItDrops_*/*_Vanilla.lua")):
        text = path.read_text()
        measured = {int(i) for i in re.findall(r"^m\[(\d+)\]=", text, re.M)}
        for npc, raw in re.findall(r"^d\[(\d+)\]=\{([^}]+)\}", text, re.M):
            if int(npc) not in npc_ids or int(npc) in measured:
                continue
            count, *pairs = raw.split(",")
            specific = pairs[:2 * int(count)]
            items = [[int(item), float(rate)] for item, rate in zip(specific[::2], specific[1::2])
                     if int(item) not in quests and 5 < float(rate) <= 100]
            if items:
                output[npc] = items
    if not output or not quests:
        raise ValueError("Unexpected Classic loot export")
    return {"source": SOURCE, "revision": REVISION, "license": "GPL-3.0", "mobs": output}

if __name__ == "__main__":
    drops = json.loads(Path("site/data/drops.json").read_text())
    data = extract(Path(sys.argv[1]), {mob["id"] for mob in drops["mobs"]})
    Path("site/data/classic-drops.json").write_text(
        json.dumps(data, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Classic reference: {len(data['mobs'])} NPCs")
    roster = {"source": SOURCE, "revision": REVISION, "license": "GPL-3.0",
              "dungeons": dungeon_rosters(Path(sys.argv[1]))}
    Path("site/data/dungeon-rosters.json").write_text(
        json.dumps(roster, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
