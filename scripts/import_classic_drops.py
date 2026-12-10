"""Build the Classic 1.12 fallback from WhatItDrops' CMaNGOS-derived data."""

import json
import re
import subprocess
import sys
from pathlib import Path

SOURCE = "https://github.com/SokratisV/WhatItDrops"
REVISION = "ff06b10922e339236f43a30eec96c9664a0c6ab1"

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
