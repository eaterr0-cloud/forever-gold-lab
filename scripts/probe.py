"""Read-only Forever API probe. No secrets or raw auctions are printed."""
import os, json, base64, urllib.request, urllib.parse, urllib.error
from datetime import datetime, timezone

def request(url, headers=None, data=None):
    req = urllib.request.Request(url, data=data, headers=headers or {})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return json.load(r), r.headers.get('Last-Modified'), r.status
    except urllib.error.HTTPError as e:
        return {}, None, e.code

def main():
    cid = os.environ.get('BLIZZARD_CLIENT_ID','').strip()
    secret = os.environ.get('BLIZZARD_CLIENT_SECRET','').strip()
    if not cid or not secret:
        raise SystemExit('Missing BLIZZARD_CLIENT_ID or BLIZZARD_CLIENT_SECRET in repository secrets.')
    auth = base64.b64encode(f'{cid}:{secret}'.encode()).decode()
    token, _, status = request('https://oauth.battle.net/token', {'Authorization': 'Basic '+auth, 'Content-Type':'application/x-www-form-urlencoded'}, b'grant_type=client_credentials')
    if status != 200 or not token.get('access_token'):
        raise SystemExit(f'OAuth failed: HTTP {status}. Check credentials.')
    headers = {'Authorization':'Bearer '+token['access_token']}
    def get(path, namespace='dynamic-forever-kr'):
        query=urllib.parse.urlencode({'namespace':namespace,'locale':'ko_KR'})
        return request('https://kr.api.blizzard.com'+path+'?'+query,headers)
    report={'checked_at_utc':datetime.now(timezone.utc).isoformat(),'region':'kr','oauth_status':status,'rulesets':[]}
    rules, _, code = get('/data/wow/ruleset/index')
    report['ruleset_index_status']=code
    report['ruleset_index']= [{k:r.get(k) for k in ('id','name')} for r in rules.get('rulesets',[]) if isinstance(r,dict)]
    for ruleset in (1,2):
        base=f'/data/wow/ruleset/{ruleset}/auctions'
        info, _, info_status=get(f'/data/wow/ruleset/{ruleset}')
        index, _, status=get(base+'/')
        houses=index.get('auctions',index.get('auction_houses',[]))
        if not isinstance(houses,list): houses=[]
        row={'ruleset_id':ruleset,'ruleset_name':info.get('name'),'index_status':status,'index_keys':sorted(index.keys()),'houses':[]}
        for h in houses:
            if not isinstance(h,dict) or not isinstance(h.get('id'),int): continue
            hid=h['id']; entry={'id':hid,'name':h.get('name')}
            for kind, suffix in [('equipment',''),('commodities','/commodities')]:
                result, modified, code=get(f'{base}/{hid}{suffix}')
                listings=result.get('auctions',[])
                if not isinstance(listings,list): listings=[]
                entry[kind]={'http_status':code,'listing_count':len(listings),'last_modified':modified,'fields':sorted(listings[0].keys()) if listings and isinstance(listings[0],dict) else []}
            row['houses'].append(entry)
        report['rulesets'].append(row)
    item, _, status=get('/data/wow/item/7080','static-forever-kr')
    report['sample_item']={'id':7080,'http_status':status,'name':item.get('name'),'item_class':item.get('item_class'),'item_subclass':item.get('item_subclass')}
    with open('api-report.json','w',encoding='utf-8') as f: json.dump(report,f,ensure_ascii=False,indent=2)
    print(json.dumps(report,ensure_ascii=False,indent=2))
    if not all(r['index_status']==200 and r['houses'] for r in report['rulesets']): raise SystemExit('At least one auction index is unavailable. Review report.')

if __name__=='__main__': main()
