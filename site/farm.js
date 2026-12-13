/* Market prices and CC BY-SA drop observations are combined only in the browser. */
window.renderFarm=function(container,market,el,recommend=false,dungeonView=false){
  const panel=el("div");const form=el("div",undefined,"filters");
  const controls={};
  // Classic UiMapID identifiers retained by Forever; unverified maps retain their IDs.
  const zones={1411:"듀로타",1412:"멀고어",1413:"불모의 땅",1416:"알터랙 산맥",1417:"아라시 고원",1418:"황야의 땅",1419:"저주받은 땅",1420:"티리스팔 숲",1421:"은빛소나무 숲",1422:"서부 역병지대",1423:"동부 역병지대",1424:"힐스브래드 구릉지",1425:"동부 내륙지",1426:"던 모로",1427:"이글거리는 협곡",1428:"불타는 평원",1429:"엘윈 숲",1431:"그늘숲",1432:"모단 호수",1433:"붉은마루 산맥",1434:"가시덤불 골짜기",1435:"슬픔의 늪",1436:"서부 몰락지대",1437:"저습지",1438:"텔드랏실",1439:"어둠해안",1440:"잿빛 골짜기",1441:"버섯구름 봉우리",1442:"돌발톱 산맥",1443:"잊혀진 땅",1444:"페랄라스",1445:"먼지진흙 습지대",1446:"타나리스",1447:"아즈샤라",1448:"악령의 숲",1449:"운고로 분화구",1450:"달의 숲",1451:"실리더스",1452:"여명의 설원",2482:"하이잘 산"};
  const zoneName=id=>zones[id]||(id?"지도 ID "+id:"위치 미확인");
  function input(key,label,type,value){const l=el("label",label);const e=el("input");e.type=type;e.value=value;if(type==="number"){e.min="0";e.step="any"}l.append(e);form.append(l);controls[key]=e;return e;}
  input("q","몬스터·재료 검색","search","");input("level","최소 레벨","number",0);input("maxLevel","최대 레벨","number",62);input("sample","최소 표본 (20 미만 주의)","number",5);input("kills","시간당 총 처치 수 (파티 합계)","number",60);input("minPrice","고가 재료 기준(G)","number",1);input("maxStock","재료별 최대 등록 수량 (빈칸=전체)","number","");
  input("maxHP","최대 체력 (빈칸=전체)","number","");
  const rank=el("select");rank.append(new Option("전체","all"),new Option("일반 몬스터만","normal"),new Option("정예·희귀정예","elite"),new Option("희귀","rare"),new Option("등급 미확인","unknown"));const rkl=el("label","몬스터 등급");rkl.append(rank);form.append(rkl);
  const zone=el("select");zone.append(new Option("전체 지역","all"));const zl=el("label","사냥 지역");zl.append(zone);form.append(zl);
  const group=el("select");group.append(new Option("솔플 실측","solo"),new Option("2인 추정 (솔플 드랍 균등 분배)","estimate"),new Option("2인 개인 전리품 관측","duo"));const groupLabel=el("label","사냥 방식");groupLabel.append(group);form.append(groupLabel);
  if(dungeonView)group.append(new Option("5인 추정 (솔플 드랍 균등 분배)","estimate5"));
  const dungeonSelect=el("select");
  const dungeonFilters=el("div",undefined,"filters");
  let dungeonRosters=[];
  const dungeonPlans=window.farmDungeonPlans||(window.farmDungeonPlans=new Map());
  const skin=el("input");skin.type="checkbox";skin.style.width="auto";const sl=el("label","무두질 포함 (매번 가능하다고 가정) ");sl.append(skin);form.append(sl);
  const rare=el("input");rare.type="checkbox";rare.style.width="auto";const rl=el("label","가격·물량 조건 충족 재료 2종 이상 ");rl.append(rare);form.append(rl);
  const order=el("select");
  order.append(new Option("경매장 기대 수익","value"),new Option(recommend?"총 기대 수익":"혼합 판매 기대 수익","mixed"));
  if(!recommend)order.append(new Option("혼합 수익 / 체력 1,000","mixedhp"));
  order.append(new Option("상점 판매 기대 수익","vendor"),new Option("직접 드랍 동전순","coin"));
  if(!recommend)order.append(new Option("상점 수익 / 체력 1,000","vendorhp"),new Option("체력 1,000당 기대 수익","hpvalue"),new Option("낮은 체력순","lowhp"),new Option("고가 재료 종류","count"),new Option("실측 표본","sample"));
  const ol=el("label","정렬");ol.append(order);form.append(ol);
  const fieldOnly=el("input");fieldOnly.type="checkbox";fieldOnly.style.width="auto";const fl=el("label","확인된 필드 지역만 ");fl.append(fieldOnly);form.append(fl);
  const info=el("p","데이터 연결 중"),result=el("div",undefined,"table-wrap farm-results");
  const credits=el("p","");const a=el("a","Forever Drop Tables contributors");a.href="https://github.com/valcheffnet/DropTables";a.target="_blank";a.rel="noopener noreferrer";const l=el("a","CC BY-SA 4.0 · 전체 출처 및 라이선스");l.href="licenses/drop-data.txt";l.target="_blank";credits.append("드랍 데이터: ",a," · ",l,". 표본은 원본의 보정된 집계이며 던전 드랍률은 과대 추정될 수 있습니다.");const eg=el("a","Efficient Games (EG Link), CC BY 4.0");eg.href="https://github.com/JIVESCORP/eg-link-output-wowf";eg.target="_blank";eg.rel="noopener noreferrer";credits.append(el("br"),"한국어 명칭: ID별 포에버 DB 대조, 블리자드 API 및 ",eg,"의 한국어 게임 서버 캐시 및 전투 기록의 NPC ID별 명칭·등급·체력 범위. 체력당 수익은 처치 속도, 방어력, 이동 및 재생성을 반영하지 않습니다. 게임 콘텐츠의 권리는 Blizzard에 있습니다. 상점 판매가는 블리자드 API sell_price를 사용합니다. 직접 동전은 Forever Drop Tables의 포에버 루팅 기록입니다. 마리당 평균은 동전이 없는 처치까지 반영하며, 관측 범위는 동전이 나온 기록만 집계합니다.");
  const pfQuest=el("a","pfQuest 한국어 이름 (MIT)");
  pfQuest.href="https://github.com/shagu/pfQuest";
  const pfQuestLicense=el("a","라이선스");pfQuestLicense.href="licenses/pfquest-MIT.txt";
  credits.append(el("br"),"클래식 한국어 참고 이름: ",pfQuest," · ",pfQuestLicense,". 포에버 NPC ID와 영문명이 모두 일치한 경우만 표시합니다.");
  const presets=el("div",undefined,"farm-presets");
  const presetLabel=el("span","빠른 검색","sub");
  const classicCredit=el("a","CMaNGOS Classic DB / WhatItDrops (GPL-3.0)");
  classicCredit.href="https://github.com/SokratisV/WhatItDrops";
  const classicLicense=el("a","라이선스");classicLicense.href="licenses/classic-drops-GPL-3.0.txt";
  credits.append(el("br"),"클래식 1.12 참고값: ",classicCredit," · ",classicLicense,". 필드 위치가 확인된 몬스터의 포에버 루팅이 20회 미만일 때만 일반 전리품을 보완합니다. 수량 데이터가 없어 드랍당 1개로 가정하며, 직접 동전과 무두질에는 포에버 관측값을 사용합니다.");
  credits.append(el("br"),"드랍 분류는 관측 자료 기준입니다. 장비·가방·제조법의 3개 이상 필드 지역 관측은 월드 드랍 후보로, 충분한 표본에서 처치당 5% 이하인 아이템은 희귀 드랍으로 표시합니다. 반복 관측이 부족한 장비·가방·제조법도 획득 가능으로만 표시합니다.");
  const enableRegionRecommendations=false;
  const showRegionControls=recommend&&enableRegionRecommendations;
  let regionView=showRegionControls,activeRegion=null,revenueUnit=window.farmRevenueUnit==="kill"?"kill":"hour";
  const units=el("div",undefined,"farm-unit-switch");
  const hourButton=el("button","시간당 수익"),killButton=el("button","마리당 수익");
  for(const b of [hourButton,killButton])b.type="button";
  units.setAttribute("role","group");units.setAttribute("aria-label","수익 표시 단위");units.append(hourButton,killButton);
  const regionToggle=el("button","추천 지역"),mobToggle=el("button","몬스터별 보기");
  const rarePreset=el("button","고가 재료 중복");
  const resetPreset=el("button","조건 초기화");
  const vendorPreset=el("button","상점 판매 앵벌");
  const coverage=el("p","드랍·체력 데이터 확인 중","sub");
  const recNote=el("p","총 기대 수익은 아이템별로 반영 기준을 충족한 경매장 최저가와 상점가 중 높은 쪽을 한 번만 적용하고 직접 드랍 동전을 더한 금액입니다. 월드·희귀 드랍은 수익에서 제외합니다. 미확인 가격과 판매 지연에 주의하세요. 수수료 차감 전 기대 매출입니다.","sub");
  if(showRegionControls)presets.append(regionToggle,mobToggle);
  presets.append(presetLabel,rarePreset,vendorPreset,resetPreset);
  if(dungeonView){
    const choice=el("label","던전");choice.append(dungeonSelect);
    const search=el("label","던전 몬스터 검색");search.append(controls.q);
    dungeonFilters.append(choice,groupLabel,search,sl);
    panel.append(dungeonFilters,info);
    const rosterSource=el("a","CMaNGOS / WhatItDrops");
    rosterSource.href="https://github.com/SokratisV/WhatItDrops";
    credits.append(el("br"),"던전 몬스터 목록: ",rosterSource," · ",classicLicense.cloneNode(true),
      ". 클래식 일반 몬스터 기준이며 포에버 전용 던전과 분류된 보스는 제외됩니다.");
  }else{
    panel.append(presets,units,form,coverage,info,recNote);
    recNote.hidden=!recommend;
  }
  panel.append(result,credits);container.replaceChildren(panel);
  if(!market){info.textContent="경매장 데이터를 먼저 불러와 주세요.";return}
  const priceMap=new Map(market.rows.map(r=>[r.id,r]));
  const fmtGold=n=>n==null?"—":(n/10000).toFixed(4)+" G";
  let data,mobsById,everloot,classicDrops,page=1,npcNames={},npcEnglishNames={},npcSources={},npcStats={},vendorItems={},vendorLoaded=false;
  const rankNames={normal:"일반",elite:"정예",rareelite:"희귀 정예",worldboss:"월드 보스",rare:"희귀",trivial:"하급",minus:"하급",mixed:"혼합"};
  const number=new Intl.NumberFormat("ko-KR");
  const minLootSample=20,minMarketDrops=5,rareDropRate=0.05;
  let worldDrops=new Set();
  function indexWorldDrops(mobs){
    const sources=new Map();
    for(const mob of mobs){
      if(!zones[mob.map])continue;
      const ids=new Set([...(mob.solo?.items||[]),...(mob.duo?.items||[])].map(([id])=>id));
      for(const id of ids){
        if(!sources.has(id))sources.set(id,new Set());
        sources.get(id).add(String(mob.map));
      }
    }
    return new Set([...sources].filter(([,maps])=>maps.size>=3).map(([id])=>id));
  }
  function lootNotice(id,ch,opened,drops){
    const itemClass=priceMap.get(id)?.class_id??vendorItems[String(id)]?.class_id;
    const gearOrRecipe=[1,2,4,9].includes(itemClass);
    if(gearOrRecipe&&worldDrops.has(id))return "월드 드랍 가능";
    if(id===15772||(opened>=minLootSample&&ch<=rareDropRate)||(gearOrRecipe&&drops<minMarketDrops))return "희귀 드랍 가능";
    return null;
  }
  function dropObservation(item){
    if(item.classic)return "클래식 1.12 참고 "+(item.ch*100).toFixed(1)+"% · 드랍당 1개 가정";
    const count="관측 "+number.format(item.drops)+" / "+number.format(item.sample)+"회";
    if(item.sample<20)return count+" · 표본 부족";
    const rate=item.ch>0&&item.ch<0.001?"0.1% 미만":(item.ch*100).toFixed(1)+"%";
    return "관측 기반 "+(item.kind==="무두질"?"무두질당 ":"처치당 ")+rate+" · "+count;
  }
  function everlootDetails(row){
    const records=everloot?.mobs[String(row.m.id)]?.filter(([, ,opened])=>opened>row.b.opened);
    if(!records?.length)return null;
    const detail=el("details",undefined,"everloot-drops");
    detail.append(el("summary","Everloot 참고 드랍률 "+records.length+"종"));
    const credit=el("a",everloot.credit);credit.href="https://everloot.app";
    detail.append(el("p","루팅 창 기준 · 솔플/파티 미구분 · 수익 계산 미반영","sub"),credit);
    for(const [id,drops,opened,reporters] of records){
      const name=itemLabel(id,priceMap.get(id)?.name,vendorItems[String(id)]?.name);
      const notice=lootNotice(id,drops/opened,opened,drops);
      if(notice){
        detail.append(el("div",name+" · "+notice,"sub"));
        continue;
      }
      const rate=drops/opened*100;
      detail.append(el("div",name+" · "+(rate<0.1?"0.1% 미만":rate.toFixed(1)+"%")+" · "+number.format(drops)+" / "+number.format(opened)+"회 · 제보 "+number.format(reporters)+"명","sub"));
    }
    return detail;
  }
  function observedHP(m){const levels=Object.entries(npcStats[String(m.id)]?.health||{}).filter(([l,v])=>Number.isFinite(v.max)&&v.max>0&&(m.minLevel==null||Number(l)>=m.minLevel)&&(m.maxLevel==null||Number(l)<=m.maxLevel));if(!levels.length)return null;return {min:Math.min(...levels.map(([l,v])=>v.min)),max:Math.max(...levels.map(([l,v])=>v.max)),levels:levels.map(([l,v])=>l+"레벨: "+number.format(v.min)+(v.max!==v.min?"–"+number.format(v.max):"")+" (빌드 "+v.build+")").join("\n")};}
  const englishName=m=>m.name||npcEnglishNames[m.id]?.name||"";
  const koName=m=>npcNames[String(m.id)]||null;
  function draw(){
    if(!data)return;
    const dungeon=dungeonView?dungeonRosters.find(d=>d.id===dungeonSelect.value):null;
    if(dungeonView&&!dungeon)return;
    const total=data.mobs.length;
    const hpCount=data.mobs.filter(m=>observedHP(m)).length;
    const rankCount=data.mobs.filter(m=>npcStats[String(m.id)]?.rank).length;
    const namedCount=data.mobs.filter(m=>koName(m)).length;
    coverage.textContent="전체 "+number.format(total)+"종 · 한국어 명칭 "+number.format(namedCount)+"종 · 등급 "+number.format(rankCount)+"종 · 레벨 일치 체력 관측 "+number.format(hpCount)+"종"+(controls.maxHP.value!==""||["hpvalue","lowhp","vendorhp","mixedhp"].includes(order.value)?" · 체력 미관측 몬스터는 검색에서 제외됩니다.":"");

    const maxStock=controls.maxStock.value===""?Infinity:Math.max(0,Number(controls.maxStock.value)),min=Number(controls.minPrice.value)*10000,minSample=Math.max(1,Number(controls.sample.value)||1),k=Math.max(0,Number(controls.kills.value)||0),q=controls.q.value.toLowerCase().trim(),g=group.value,share=g==="estimate5"?0.2:g==="estimate"?0.5:1,bucketKey=share<1?"solo":g;
    let rows=[];
    const perKill=revenueUnit==="kill",factor=perKill?1:k,unit=perKill?"G/마리":"G/h";
    const fmtRevenue=n=>n==null?"—":(n*factor/10000).toFixed(perKill?4:2)+" "+unit;
    controls.kills.disabled=perKill;
    fl.hidden=!perKill||regionView;
    hourButton.classList.toggle("active",!perKill);killButton.classList.toggle("active",perKill);
    hourButton.setAttribute("aria-pressed",String(!perKill));killButton.setAttribute("aria-pressed",String(perKill));
    ol.hidden=regionView;regionToggle.classList.toggle("active",regionView);mobToggle.classList.toggle("active",!regionView);
    function coinDetails(row){
      if(row.coinPersonal===null)return "동전 기록 미확인";
      function currency(copper){
        const n=Math.round(copper);
        const units=[Math.floor(n/10000),Math.floor(n/100)%100,n%100];
        return units.map((v,i)=>v?number.format(v)+["골드","실버","코퍼"][i]:"").filter(Boolean).join(" ")||"0코퍼";
      }
      const {money_drops:count,money_drop_range_copper:range,opened}=row.b;
      const avg="마리당 평균 "+currency(row.coinPersonal);
      const sample=Number.isFinite(count)?" · 동전 "+number.format(count)+"/"+number.format(opened)+"회":"";
      const share=g==="estimate"?0.5:1;
      const bounds=range?" · 나온 경우 "+range.map(n=>currency(n*share)).join("~"):"";
      return avg+sample+bounds;
    }
    const coinMode=!regionView&&order.value==="coin";const vendorMode=!regionView&&["vendor","vendorhp"].includes(order.value),mixedMode=regionView||["mixed","mixedhp"].includes(order.value);const showMixed=mixedMode&&!recommend;recNote.hidden=!(recommend||showMixed);
    const alternatives={one:0,uncapped:0,stock500:0};
    const candidates=dungeon?dungeon.mobs.map(id=>mobsById.get(id)||{id}):data.mobs;
    for(const m of candidates){
      const hp=dungeon?null:observedHP(m),rnk=npcStats[String(m.id)]?.rank||"unknown";
      const observedMaps=Object.keys(m.spots||{}).filter(id=>zones[id]&&m.spots[id]?.length);const hasField=observedMaps.length>0||Boolean(zones[m.map]&&m.xy);
      const fieldFarm=hasField&&rnk!=="worldboss";
      if(dungeon&&rnk==="worldboss")continue;
      if(!dungeon&&(regionView||!perKill)&&!fieldFarm)continue;
      if(perKill&&fieldOnly.checked&&!hasField)continue;
      if(controls.maxHP.value!==""&&(!hp||hp.max>Number(controls.maxHP.value)))continue;
      if(rank.value!=="all"&&(rank.value==="elite"?!["elite","rareelite","rareElite"].includes(rnk):rnk!==rank.value))continue;
      if(!regionView&&["hpvalue","lowhp","vendorhp","mixedhp"].includes(order.value)&&!hp)continue;
      if(zone.value!=="all"&&String(m.map??"unknown")!==zone.value&&!(regionView&&observedMaps.includes(zone.value)))continue;
      if(Number(controls.level.value)>0&&(m.minLevel==null||m.minLevel<Number(controls.level.value)))continue;
      if(m.maxLevel!=null&&m.maxLevel>Number(controls.maxLevel.value))continue;
      const b=m[bucketKey];
      if(dungeon&&!b){rows.push({m,b:null});continue;}
      if(!b||(!dungeon&&b.opened<minSample))continue;
      const parts=[],vendorParts=[],lootPlan=[];let value=0,vendorValue=0,mixedValue=0,mixedKnown=0;const high=new Set(),vendorKnown=new Set(),vendorMissing=new Set();
      function add(bucket,kind,classic=false){for(const [id,ch,qty,drops] of bucket.items){
        const p=priceMap.get(id),v=vendorItems[String(id)];
        const notice=lootNotice(id,ch,classic?minLootSample:bucket.opened,classic?minMarketDrops:drops);
        const name=itemLabel(id,p?.name,v?.name);
        if(notice){
          lootPlan.push({id,name,notice,expected:null,included:false});
          continue;
        }
        const marketPrice=p&&Number.isFinite(p.price)&&p.price>0?p.price:null;
        const vendorPrice=v&&Number.isInteger(v.price)&&v.price>=0?v.price:null;
        const enoughSamples=classic||bucket.opened>=minLootSample;
        const marketExcluded=marketPrice!==null&&(!enoughSamples||(!classic&&drops<minMarketDrops));
        const e=window.farmLootValue(qty,marketExcluded?null:marketPrice,vendorPrice,g,kind==="무두질");
        const included=(!regionView&&!dungeon)||enoughSamples;
        lootPlan.push({id,name,ch,qty:e.qty,drops,kind,sample:bucket.opened,classic,auction:marketPrice,vendor:vendorPrice,channel:e.channel,expected:included?e.mixed:null,included,marketExcluded});
        if(!included)continue;
        if(e.mixed!==null){mixedValue+=e.mixed;mixedKnown++;}
        if(e.vendor!==null){vendorKnown.add(id);vendorValue+=e.vendor;
          if(vendorPrice>0)vendorParts.push({id,name,price:vendorPrice,qty:e.qty,ch,ev:e.vendor,kind});
        }else vendorMissing.add(id);
        if(marketPrice===null)continue;
        value+=e.auction??0;
        const material=(p.class_id??v?.class_id)===7;
        if(material&&marketPrice>=min&&p.qty<=maxStock)high.add(id);
        parts.push({id,name,ch,qty:e.qty,drops,price:marketPrice,ev:e.auction,kind,stock:p.qty,material});
      }}
      const fallback=!dungeon&&fieldFarm&&g!=="duo"&&b.opened<minLootSample?classicDrops?.mobs[String(m.id)]:null;
      if(fallback?.length){
        const fallbackIds=new Set(fallback.map(([id])=>id));
        add({...b,items:b.items.filter(([id])=>!fallbackIds.has(id))},"전리품");
        add({...b,items:fallback.map(([id,rate])=>[id,rate/100,rate/100,null])},"전리품",true);
      }else add(b,"전리품");
      if(skin.checked&&m.skin&&m.skin.opened>=(dungeon?1:minSample))add(m.skin,"무두질");
      const coin=Number.isFinite(b.money_per_kill_copper)?b.money_per_kill_copper:null;
      const vendorPersonal=vendorKnown.size?vendorValue:null;
      const coinPersonal=coin===null?null:coin*share;
      const mixedPersonal=mixedKnown||coinPersonal!==null?mixedValue+(coinPersonal??0):null;
      if(dungeon){
        rows.push({m,b,mixedPersonal,coinPersonal,vendorPersonal,personal:parts.some(p=>p.ev!==null)?value:null});
        continue;
      }
      if(coinMode?coinPersonal===null:mixedMode?mixedPersonal===null:vendorMode?vendorPersonal===null:(mixedPersonal===null&&!lootPlan.some(item=>item.notice)))continue;
      if(q&&!((koName(m)||"").toLowerCase().includes(q)||englishName(m).toLowerCase().includes(q)||String(m.id).includes(q)||zoneName(m.map).includes(q)||(regionView&&observedMaps.some(id=>zoneName(id).includes(q)))||lootPlan.some(p=>p.name.toLowerCase().includes(q)||String(p.id).includes(q))))continue;
      const countAt=cap=>new Set(parts.filter(p=>p.material&&p.price>=min&&p.stock<=cap).map(p=>p.id)).size;
      const required=rare.checked?2:1;
      if(high.size>=1)alternatives.one++;
      if(countAt(Infinity)>=required)alternatives.uncapped++;
      if(countAt(500)>=required)alternatives.stock500++;
      if((rare.checked&&high.size<2)||(maxStock!==Infinity&&high.size===0))continue;
      parts.sort((a,b)=>(b.ev??0)-(a.ev??0));rows.push({m,b,parts,value,hp,rnk,vendorParts,lootPlan,vendorPersonal,coinPersonal,mixedPersonal,vendorKnown:vendorKnown.size,vendorMissing:vendorMissing.size,count:high.size,personal:parts.some(p=>p.ev!==null)?value:null});
    }
    if(dungeon){
      rows.sort((a,b)=>Number(Boolean(b.b))-Number(Boolean(a.b))||
        (koName(a.m)||englishName(a.m)||String(a.m.id)).localeCompare(koName(b.m)||englishName(b.m)||String(b.m.id),"ko"));
      if(!dungeonPlans.has(dungeon.id))dungeonPlans.set(dungeon.id,{minutes:"",counts:new Map()});
      info.textContent="1인 기준 추정치 · 리셋/재입장 시간을 포함해 입력하세요. 혼합은 경매장·상점 중 높은 판매가와 직접 동전을 반영합니다. 표본 20회 미만의 아이템 수익과 희귀·월드 드랍은 제외합니다.";
      page=window.renderDungeonRoute(result,rows,{el,koName,plan:dungeonPlans.get(dungeon.id),query:q,page,number,onPage:p=>{page=p;draw()}});
      return;
    }
    rows.sort((a,b)=>order.value==="coin"?(b.coinPersonal??-1)-(a.coinPersonal??-1):order.value==="mixed"?b.mixedPersonal-a.mixedPersonal:order.value==="mixedhp"?b.mixedPersonal/b.hp.max-a.mixedPersonal/a.hp.max:order.value==="vendor"?b.vendorPersonal-a.vendorPersonal:order.value==="vendorhp"?b.vendorPersonal/b.hp.max-a.vendorPersonal/a.hp.max:order.value==="hpvalue"?(b.personal??-1)/b.hp.max-(a.personal??-1)/a.hp.max:order.value==="lowhp"?a.hp.max-b.hp.max:order.value==="count"?b.count-a.count||b.value-a.value:order.value==="sample"?b.b.opened-a.b.opened:(b.personal??-1)-(a.personal??-1));
    info.textContent=rows.length+"종 · "+(g==="estimate"?"솔플 기록을 2인이 균등 분배 (표시 수익은 1인당)":g==="duo"?"2인 파티의 개인 전리품 기록 (무두질은 균등 분배 가정)":"솔플 관측 기록")+" · 경매장 수익은 루팅 "+minLootSample+"회 이상 및 해당 아이템 드랍 "+minMarketDrops+"회 이상 반영 (클래식 참고 항목 별도 표기) · 월드·희귀 드랍은 수익 제외 · 처치 속도는 입력 가정 · 체력은 전투 기록 관측 범위, 상한 기준 비교 · "+(perKill?"마리당 수익은 1인 기준":"시간당 수익은 위치가 확인된 필드 몬스터만 표시 (월드 보스 제외, 1인 기준)")+" · ⚠ 표본 20회 미만의 몬스터별 상점 수익은 참고값 · 경매장 수수료 제외 · 상점/동전은 별도 집계 · 미확인 가격 및 동전 제외 · 한국어 명칭 "+data.mobs.filter(m=>koName(m)).length+"/"+data.mobs.length+"종";
    if((vendorMode||mixedMode)&&!vendorLoaded)info.textContent+=" · 상점 가격 데이터 연결 대기 중";
    if(regionView&&typeof window.renderFarmRegions==="function"){page=window.renderFarmRegions(result,rows,{el,zones,zone:zone.value,k,fmtRevenue,perKill,koName,rankNames,number,fmtGold,dropObservation,everlootDetails,coinDetails,page,activeRegion,onRegion:map=>{activeRegion=map;page=1;draw()},onPage:p=>{page=p;draw()}});return;}
    const t=el("table",undefined,"farm-table"),head=el("thead"),hr=el("tr");["몬스터 / 위치","레벨 / 등급","관측 체력","표본","고가 재료","경매장 "+unit,"상점 "+unit,"직접 동전 "+unit,...(showMixed?["혼합 "+unit]:[]),"주요 전리품"].forEach(x=>hr.append(el("th",x)));head.append(hr);t.append(head);const body=el("tbody");
    const pageSize=10;const pages=Math.max(1,Math.ceil(rows.length/pageSize));page=Math.min(page,pages);
    for(const r of rows.slice((page-1)*pageSize,page*pageSize)){
      const tr=el("tr"),first=el("td",undefined,"item");const korean=koName(r.m);const link=el("a",korean||englishName(r.m)||"NPC #"+r.m.id);link.href="https://www.wowhead.com/forever/npc="+r.m.id;link.target="_blank";link.rel="noopener noreferrer";link.style.color="inherit";first.append(link);
      if(recommend){
        const total=el("div",undefined,"farm-total");
        total.append(el("span","총 기대 수익","sub"),el("strong",fmtRevenue(r.mixedPersonal),"gold"));
        first.append(total);
      }
      if(korean&&englishName(r.m)&&korean!==englishName(r.m))first.append(el("span",englishName(r.m),"sub"));if(korean){const source=npcSources[String(r.m.id)]?.type;link.title=source==="eg-link-koKR"?"한국어 게임 서버 캐시 관측 (EG Link)":source==="forever-db-reference"?"포에버 DB에서 NPC ID 대조":source==="pfquest-classic-koKR"?"클래식 한국어 참고 (NPC ID와 영문명 일치)":"블리자드 공식 API";}if(!korean)first.append(el("span","한국어 명칭 미확인","sub"));if(npcSources[String(r.m.id)]?.type==="pfquest-classic-koKR")first.append(el("span","클래식 한국어 참고","sub"));first.append(el("span","NPC #"+r.m.id+" · "+zoneName(r.m.map)+(r.m.xy?" · "+r.m.xy.join(", "):""),"sub"));const levelCell=el("td",r.m.minLevel==null?"—":r.m.minLevel+"–"+(r.m.maxLevel??r.m.minLevel));levelCell.append(el("span",rankNames[r.rnk]||"등급 미확인","sub"));const hpCell=el("td",r.hp?number.format(r.hp.min)+(r.hp.max!==r.hp.min?"–"+number.format(r.hp.max):""):"—");if(r.hp)hpCell.title=r.hp.levels;tr.append(first,levelCell,hpCell,el("td",String(r.b.opened)+(r.b.opened<20?" ⚠":"")),el("td",String(r.count)),el("td",fmtRevenue(r.personal),"gold"));const vs=el("td",fmtRevenue(r.vendorPersonal),"gold");vs.append(el("span",r.vendorKnown+"종 확인 · "+r.vendorMissing+"종 미확인","sub"));const coins=el("td",fmtRevenue(r.coinPersonal));coins.append(el("span",coinDetails(r),"sub"));tr.append(vs,coins);if(showMixed)tr.append(el("td",fmtRevenue(r.mixedPersonal),"gold"));
      const drops=el("td",undefined,"item");const details=el("details"),loot=[...r.lootPlan].sort((a,b)=>(b.expected??0)-(a.expected??0));details.append(el("summary",loot.slice(0,2).map(p=>p.name).join(" · ")||"전리품 없음"));for(const p of loot){if(p.notice){details.append(el("div",p.name+" · "+p.notice,"sub"));continue;}details.append(el("div",p.name+" · "+dropObservation(p)+(p.classic?" · 계산 평균 ":" · 관측 기반 평균 ")+p.qty.toFixed(4)+"개/마리(1인) · 경매장 "+fmtGold(p.auction)+" · 상점 "+fmtGold(p.vendor)+" · "+(p.channel||(p.marketExcluded?"반영 가능한 판매가 없음":"가격 미확인"))+" 기대 "+fmtRevenue(p.expected)+(p.marketExcluded?" · 표본 부족으로 경매장 수익 제외":"")+" · "+p.kind,"sub"));}drops.append(details);const reference=everlootDetails(r);if(reference)drops.append(reference);tr.append(drops);Array.from(tr.children).forEach((cell,i)=>cell.setAttribute("data-label",hr.children[i].textContent));body.append(tr);
    }t.append(body);result.replaceChildren(t);
    if(!rows.length){
      const empty=el("div",undefined,"empty");
      empty.append(el("p","현재 검색 조건을 동시에 만족하는 몬스터가 없습니다."),el("p","가격·물량 조건은 거래용 재료에만 적용됩니다. 미분류 아이템도 경매장 가격이 확인되면 전체 수익에는 포함합니다.","sub"));
      const actions=el("div",undefined,"farm-presets");
      actions.style.justifyContent="center";
      function alternative(label,n,change){
        if(!n)return;
        const b=el("button",label+" · "+number.format(n)+"종");
        b.onclick=()=>{change();page=1;draw();};
        actions.append(b);
      }
      if(rare.checked)alternative("재료 2종 조건 해제",alternatives.one,()=>{rare.checked=false;});
      if(maxStock<500)alternative("최대 물량 500개",alternatives.stock500,()=>{controls.maxStock.value=500;});
      if(maxStock!==Infinity)alternative("물량 제한 해제",alternatives.uncapped,()=>{controls.maxStock.value="";});
      if(actions.children.length)empty.append(actions);
      result.append(empty);
    }
    const pag=el("div",undefined,"pager"),prev=el("button","이전"),next=el("button","다음");prev.disabled=page<=1;next.disabled=page>=pages;prev.onclick=()=>{page--;draw()};next.onclick=()=>{page++;draw()};pag.append(prev,el("span",number.format(rows.length)+"종 · "+page+" / "+pages),next);result.append(pag);
  }
  const defaults={q:"",level:0,maxLevel:62,sample:5,kills:60,minPrice:1,maxStock:"",maxHP:""};
  function applyPreset(values,options){
    for(const [key,value] of Object.entries({...defaults,...values}))controls[key].value=value;
    activeRegion=null;zone.value="all";rank.value=options.rank||"all";group.value=options.group||"solo";order.value=options.order||"value";
    rare.checked=Boolean(options.rare);skin.checked=Boolean(options.skin);fieldOnly.checked=Boolean(options.field);
    page=1;draw();
  }
  function setRevenueUnit(value){revenueUnit=value;window.farmRevenueUnit=value;draw();}
  hourButton.onclick=()=>setRevenueUnit("hour");killButton.onclick=()=>setRevenueUnit("kill");
  regionToggle.onclick=()=>{regionView=true;order.value="mixed";page=1;draw();};
  mobToggle.onclick=()=>{regionView=false;page=1;draw();};
  rarePreset.onclick=()=>{regionView=false;applyPreset({minPrice:1,maxStock:100},{rare:true,order:recommend?"mixed":"count"});};
  vendorPreset.onclick=()=>{regionView=false;applyPreset({},{order:"vendor"});};
  resetPreset.onclick=()=>{regionView=showRegionControls;recommend?applyPreset({level:45,maxLevel:60,sample:5},{rank:"all",group:"solo",order:"mixed",field:true}):applyPreset({},{});};
  if(recommend)applyPreset({level:45,maxLevel:60,sample:5},{rank:"all",group:"solo",order:"mixed",field:true});
  for(const c of Object.values(controls).concat([group,skin,rare,order,zone,rank,fieldOnly]))c.addEventListener("input",()=>{if(c===zone)activeRegion=null;page=1;draw()});
  if(dungeonView){
    dungeonSelect.onchange=()=>{window.farmDungeonId=dungeonSelect.value;page=1;draw();};
    fetch("data/dungeon-rosters.json").then(r=>r.ok?r.json():null).then(d=>{
      if(!d?.dungeons?.length)throw Error("No dungeon rosters");
      dungeonRosters=d.dungeons;
      for(const x of dungeonRosters)dungeonSelect.append(new Option(x.name,x.id));
      if(dungeonRosters.some(x=>x.id===window.farmDungeonId))dungeonSelect.value=window.farmDungeonId;
      draw();
    }).catch(()=>{info.textContent="던전 몬스터 목록을 불러오지 못했습니다.";});
  }
  fetch("data/classic-drops.json").then(r=>r.ok?r.json():null).then(d=>{if(d?.mobs){classicDrops=d;draw()}}).catch(()=>{});
  fetch("data/everloot-drops.json?refresh="+Math.floor(Date.now()/60000),{cache:"no-store"}).then(r=>r.ok?r.json():null).then(d=>{if(d?.mobs&&d.credit){everloot=d;draw()}}).catch(()=>{});
  fetch("data/vendor-prices.json?refresh="+Math.floor(Date.now()/60000),{cache:"no-store"}).then(r=>r.ok?r.json():null).then(d=>{if(d&&d.items){vendorItems=d.items;vendorLoaded=true;draw()}}).catch(()=>{});
  fetch("data/npc-stats.json?refresh="+Math.floor(Date.now()/60000),{cache:"no-store"}).then(r=>r.ok?r.json():null).then(d=>{if(d&&d.stats){npcStats=d.stats;draw()}}).catch(()=>{});
  fetch("data/npc-names-ko.json?refresh="+Math.floor(Date.now()/60000),{cache:"no-store"}).then(r=>r.ok?r.json():null).then(d=>{if(d&&d.locale==="ko_KR"){npcNames=d.names||{};npcEnglishNames=d.english_names||{};npcSources=d.sources||{};draw()}}).catch(()=>{});
  fetch("data/drops.json?refresh="+Math.floor(Date.now()/60000),{cache:"no-store"}).then(r=>{if(!r.ok)throw Error("HTTP "+r.status);return r.json()}).then(d=>{data=d;mobsById=new Map(data.mobs.map(m=>[m.id,m]));worldDrops=indexWorldDrops(data.mobs);const ids=[...new Set(data.mobs.flatMap(m=>[String(m.map??"unknown"),...Object.keys(m.spots||{}).filter(id=>zones[id])]))];ids.sort((a,b)=>zoneName(a==="unknown"?null:a).localeCompare(zoneName(b==="unknown"?null:b),"ko"));for(const id of ids)zone.append(new Option(zoneName(id==="unknown"?null:id),id));draw()}).catch(()=>{info.textContent="드랍 관측 데이터가 아직 배포되지 않았거나 연결에 실패했습니다."});
};
