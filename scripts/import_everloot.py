"""Collect public Everloot NPC rates without combining overlapping observations."""

import json
import subprocess
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor

URL = "https://everloot.app/api/rollups/drops"
PAGE_SIZE = 500

def page(offset):
    response = subprocess.check_output([
        "curl", "--fail", "--silent", "--show-error", "--max-time", "20",
        f"{URL}?limit={PAGE_SIZE}&offset={offset}",
    ])
    result = json.loads(response)
    if result.get("unreachable") or result.get("offset") != offset:
        raise ValueError("Everloot page unavailable")
    return result

def collect(mob_ids):
    first = page(0)
    total = first["total"]
    if not 0 < total <= PAGE_SIZE * 30 or not first.get("dataAsOf"):
        raise ValueError("Unexpected Everloot dataset bounds")
    with ThreadPoolExecutor(max_workers=4) as workers:
        pages = [first, *workers.map(page, range(PAGE_SIZE, total, PAGE_SIZE))]
    if any(p["dataAsOf"] != first["dataAsOf"] or p["total"] != total for p in pages):
        raise ValueError("Everloot snapshot changed during download")

    rates = [row for p in pages for row in p["rates"]]
    if len(rates) != first["totalRates"]:
        raise ValueError("Incomplete Everloot snapshot")
    mobs = defaultdict(list)
    seen = set()
    for row in rates:
        npc, item = row.get("sourceNpcId"), row["itemId"]
        if npc not in mob_ids or row.get("tier") != "confirmed":
            continue
        opened, drops, reporters = row["kills"], row["drops"], row["reporters"]
        if not 20 <= opened or not 0 < drops <= opened or reporters < 3:
            continue
        pair = (npc, item)
        if pair in seen:
            raise ValueError("Duplicate Everloot NPC and item")
        seen.add(pair)
        mobs[str(npc)].append([item, drops, opened, reporters])

    return {
        "dataAsOf": first["dataAsOf"],
        "credit": first["attribution"]["credit"],
        "mobs": {npc: sorted(items, key=lambda x: (-x[1] / x[2], x[0])) for npc, items in mobs.items()},
    }
