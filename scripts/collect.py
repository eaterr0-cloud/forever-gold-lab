"""Aggregate Korean Forever auction data without retaining seller or auction IDs."""
import json
import os
import base64
import urllib.request
import urllib.parse
import urllib.error
import time
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

# House mapping independently documented by community API research.
# https://auctionhouse.tk.gg/data/
# Ruleset route returns all house groups; house ID is the market discriminator.
MARKETS = {
    'pvp-alliance': (1,110), 'pvp-horde': (1,113), 'pvp-neutral': (1,116),
    'normal-alliance': (2,111), 'normal-horde': (2,114), 'normal-neutral': (2,117),
}
ROOT = 'https://kr.api.blizzard.com'
SAMPLE_ITEMS = (7080, 7082, 7078, 7076, 12809, 7191, 14047, 12808,  12811)

def get_json(url, headers=None, data=None):
    for attempt in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, data=data, headers=headers or {}), timeout=60) as r:
                return json.load(r), r.headers.get('Last-Modified')
        except urllib.error.HTTPError as e:
            if e.code not in (429,500,502,503,504) or attempt == 2:
                raise RuntimeError(f'HTTP {e.code}: {urllib.parse.urlsplit(url).path}') from None
            time.sleep(min(30, int(e.headers.get('Retry-After','2'))) if e.headers.get('Retry-After','2').isdigit() else 2**attempt)
        except (TimeoutError, urllib.error.URLError):
            if attempt == 2: raise RuntimeError('API connection failed') from None
            time.sleep(2**attempt)

def authenticate():
    cid=os.environ.get('BLIZZARD_CLIENT_ID','').strip()
    secret=os.environ.get('BLIZZARD_CLIENT_SECRET','').strip()
    if not cid or not secret: raise RuntimeError('Missing Blizzard repository secrets')
    basic=base64.b64encode(f'{cid}:{secret}'.encode()).decode()
    payload,_=get_json('https://oauth.battle.net/token', {'Authorization':'Basic '+basic,'Content-Type':'application/x-www-form-urlencoded'}, b'grant_type=client_credentials')
    return {'Authorization':'Bearer '+payload['access_token']}

def api(path, headers, namespace='dynamic-forever-kr'):
    return get_json(ROOT+path+'?'+urllib.parse.urlencode({'namespace':namespace,'locale':'ko_KR'}),headers)

def aggregate(ordinary, commodities):
    rows={}
    for mode, listings in [('ordinary',ordinary),('commodity',commodities)]:
        for a in listings:
            item_id=a.get('item',{}).get('id')
            qty=a.get('quantity')
            if not isinstance(item_id,int) or not isinstance(qty,int) or qty<=0: continue
            row=rows.setdefault(item_id,{'id':item_id,'quantity':0,'listings':0,'buyout_quantity':0,'min_unit_copper':None})
            row['quantity']+=qty
            row['listings']+=1
            price=a.get('unit_price') if mode=='commodity' else a.get('buyout')
            if not isinstance(price,int) or price<=0: continue
            unit=price if mode=='commodity' else (price+qty-1)//qty
            row['buyout_quantity']+=qty
            old=row['min_unit_copper']
            row['min_unit_copper']=unit if old is None else min(old,unit)
    return sorted(rows.values(),key=lambda x:x['id'])

def self_test():
    r=aggregate([{'item':{'id':1},'quantity':2,'buyout':1000},{'item':{'id':1},'quantity':1,'bid':9}],
                [{'item':{'id':1},'quantity':5,'unit_price':300}])
    assert r==[{'id':1,'quantity':8,'listings':3,'buyout_quantity':7,'min_unit_copper':300}],r
    assert aggregate([{'item':{'id':2},'quantity':1,'bid':50}],[])[0]['min_unit_copper'] is None
    print('Aggregation unit tests passed.')

def main():
    self_test()
    headers=authenticate()
    snapshot={'region':'kr','collected_at':datetime.now(timezone.utc).isoformat(),'markets':{},'items':{}}
    summary={}
    for key,(ruleset,house) in MARKETS.items():
        path=f'/data/wow/ruleset/{ruleset}/auctions/{house}'
        a,t1=api(path,headers)
        b,t2=api(path+'/commodities',headers)
        if not isinstance(a.get('auctions'),list) or not isinstance(b.get('auctions'),list):
            raise RuntimeError(f'Unexpected auction schema for {key}')
        rows=aggregate(a['auctions'],b['auctions'])
        snapshot['markets'][key]={'house_id':house,'ruleset_id':ruleset,'source_last_modified':[t1,t2],'items':rows}
        summary[key]={'house_id':house,'listings':len(a['auctions'])+len(b['auctions']),'distinct_items':len(rows),'source_last_modified':[t1,t2]}
        print(key,summary[key],flush=True)
    # Limit initial metadata probe. Full catalogue and persistent cache come next.
    for item_id in SAMPLE_ITEMS:
        try:
            d,_=api(f'/data/wow/item/{item_id}',headers,'static-forever-kr')
        except RuntimeError as e:
            if 'HTTP 404:' not in str(e): raise
            continue
        snapshot['items'][str(item_id)]={'name':d.get('name'),'class':d.get('item_class',{}).get('name'),'class_id':d.get('item_class',{}).get('id'),'subclass':d.get('item_subclass',{}).get('name')}
    Path('output').mkdir(exist_ok=True)
    Path('output/snapshot.json').write_text(json.dumps(snapshot,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
    report={'collected_at':snapshot['collected_at'],'markets':summary,'sample_items':snapshot['items']}
    Path('output/summary.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    print(json.dumps(report,ensure_ascii=False,indent=2))

if __name__=='__main__':
    main()
