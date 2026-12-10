/* Regional recommendations from observed map cells, not a spawn-density database. */
(function(root){
"use strict";
function buildFarmRegions(rows,zones,selectedZone="all",radius=6){
  const maps=new Map(),eligible=[];
  for(const row of rows){
    if(!Number.isFinite(row.mixedPersonal)||row.mixedPersonal<=0)continue;
    const m=row.m,places=[];
    const full=m.spots&&Object.keys(m.spots).length>0;
    const source=full?m.spots:(m.map&&m.xy?{[m.map]:[[...m.xy,null]]}:{});
    for(const [map,cells] of Object.entries(source)){
      if(!zones[map]||(selectedZone!=="all"&&map!==selectedZone)||!Array.isArray(cells))continue;
      for(const c of cells){
        if(!Array.isArray(c)||!Number.isFinite(c[0])||!Number.isFinite(c[1])||c[0]<0||c[0]>100||c[1]<0||c[1]>100)continue;
        places.push({map,x:c[0],y:c[1],weight:Number.isFinite(c[2])?c[2]:null,row});
      }
    }
    if(places.length)eligible.push({row,places});
  }
  const values=eligible.map(r=>r.row.mixedPersonal).sort((a,b)=>a-b);
  const median=values.length?values[Math.floor((values.length-1)/2)]:0;
  for(const e of eligible){
    if(e.row.mixedPersonal<median)continue;
    for(const p of e.places){
      if(!maps.has(p.map))maps.set(p.map,new Map());
      const cells=maps.get(p.map),key=p.x+","+p.y;
      if(!cells.has(key))cells.set(key,[]);
      cells.get(key).push(p);
    }
  }
  const candidates=[];
  for(const [map,cells] of maps){
    for(const anchor of cells.values()){
      const {x,y}=anchor[0],members=new Map();
      for(let dx=-radius;dx<=radius;dx+=2)for(let dy=-radius;dy<=radius;dy+=2){
        if(Math.hypot(dx,dy)>radius)continue;
        for(const p of cells.get((x+dx)+","+(y+dy))||[]){
          const id=p.row.m.id,prev=members.get(id);
          if(!prev||((p.weight??0)>(prev.weight??0)))members.set(id,p);
        }
      }
      if(members.size<2)continue;
      const mobs=[...members.values()].sort((a,b)=>b.row.mixedPersonal-a.row.mixedPersonal);
      const mean=mobs.reduce((s,p)=>s+p.row.mixedPersonal,0)/mobs.length;
      candidates.push({map,x,y,mobs,mean});
    }
  }
  candidates.sort((a,b)=>b.mean-a.mean||b.mobs.length-a.mobs.length||a.map.localeCompare(b.map)||a.x-b.x||a.y-b.y);
  const regions=[];
  for(const c of candidates){
    if(regions.some(r=>r.map===c.map&&Math.hypot(r.x-c.x,r.y-c.y)<=radius*2))continue;
    regions.push(c);
  }
  return {regions,median,eligible:eligible.length};
}
function groupFarmRegions(regions){
  const groups=new Map();
  for(const r of regions){
    if(!groups.has(r.map))groups.set(r.map,[]);
    groups.get(r.map).push(r);
  }
  return [...groups.entries()].map(([map,spots])=>({map,spots}));
}
function averageKnown(mobs,key){
  const vals=mobs.map(p=>p.row[key]);
  const known=vals.filter(Number.isFinite);
  return {value:known.length?known.reduce((a,b)=>a+b,0)/mobs.length:null,known:known.length,total:mobs.length};
}
function renderFarmRegions(container,rows,options){
  const {el,zones,zone,k,koName,rankNames,number,fmtGold,page,onPage,activeRegion,onRegion}=options;
  const {regions,median,eligible}=buildFarmRegions(rows,zones,zone);
  const groups=groupFarmRegions(regions);
  const selected=groups.find(g=>g.map===activeRegion)||groups[0];
  const visible=selected?.spots||[];
  const size=10,pages=Math.max(1,Math.ceil(visible.length/size)),current=Math.max(1,Math.min(page,pages));
  const wrap=el("div",undefined,"region-results");
  wrap.append(el("p",regions.length+"곳 · 좌표 확인 "+eligible+"종 · 기대값 상위 절반(기준 "+fmtGold(median*k)+"/h) · 지도 좌표 반경 6 이내 서로 다른 몬스터 2종 이상","sub"));
  wrap.append(el("p","추천 수익은 각 몬스터를 같은 비율로 사냥한다고 가정한 1인당 시간당 기대 매출입니다. 종별 수익을 더하지 않습니다. 혼합 판매에는 상점가와 동전이 이미 포함되어 있으며, 경매장·상점+동전 수익을 다시 더하지 않습니다. 확인되지 않은 값은 제외되어 일부 합계가 과소 추정될 수 있습니다. 좌표는 관측 위치이며 실제 젠 밀도·리젠 시간·경쟁 여부는 미확인입니다.","sub"));
  const tabs=el("div",undefined,"region-tabs");
  tabs.setAttribute("role","group");tabs.setAttribute("aria-label","추천 사냥터 지역 선택");
  for(const g of groups){
    const b=el("button",zones[g.map]+" ("+g.spots.length+")");
    b.type="button";b.classList.toggle("active",g.map===selected?.map);
    b.setAttribute("aria-pressed",String(g.map===selected?.map));
    b.onclick=()=>onRegion(g.map);tabs.append(b);
  }
  if(groups.length)wrap.append(tabs,el("p",zones[selected.map]+" · 추천 사냥터 "+visible.length+"곳","region-zone-title"));
  function metrics(entries){
    const grid=el("div",undefined,"region-metrics");
    for(const [label,data] of entries){
      const cell=el("div",undefined,"region-metric");
      cell.append(el("span",label,"sub"),el("strong",data.value===null?"—":fmtGold(data.value*k)+"/h"));
      if(data.known<data.total)cell.append(el("span","일부 확인 "+data.known+"/"+data.total,"sub"));
      grid.append(cell);
    }
    return grid;
  }
  const fields=[["경매장 판매","personal"],["상점 판매","vendorPersonal"],["직접 동전","coinPersonal"],["상점+동전","cashPersonal"]];
  for(const [i,r] of visible.slice((current-1)*size,current*size).entries()){
    const card=el("section",undefined,"region-card"),head=el("div",undefined,"region-head");
    const title=el("div");title.append(el("h3",((current-1)*size+i+1)+". "+zones[r.map]+" · ("+r.x+", "+r.y+")"),el("p","주변 고수익 몬스터 "+r.mobs.length+"종 · 관측 좌표 반경 6","sub"));
    const score=el("div",undefined,"region-score");score.append(el("strong",fmtGold(r.mean*k)+"/h"),el("span","1인당 혼합 기대 매출","sub"));head.append(title,score);card.append(head,metrics(fields.map(([label,key])=>[label,averageKnown(r.mobs,key)])));
    const mobs=el("div",undefined,"region-mobs");
    for(const p of r.mobs){
      const a=p.row,m=a.m,box=el("article",undefined,"region-mob"),top=el("div",undefined,"region-mob-top");
      const link=el("a",koName(m)||m.name||"NPC #"+m.id);link.href="https://www.wowhead.com/forever/npc="+m.id;link.target="_blank";link.rel="noopener noreferrer";
      top.append(link,el("strong",fmtGold(a.mixedPersonal*k)+"/h","gold"));box.append(top);
      if(koName(m)&&m.name&&koName(m)!==m.name)box.append(el("span",m.name,"sub"));
      box.append(el("p",(m.minLevel==null?"레벨 미확인":m.minLevel+"–"+(m.maxLevel??m.minLevel)+"레벨")+" · "+(rankNames[a.rnk]||"등급 미확인")+" · 체력 "+(a.hp?number.format(a.hp.min)+(a.hp.max!==a.hp.min?"–"+number.format(a.hp.max):""):"미확인")+" · 표본 "+number.format(a.b.opened),"sub"));
      box.append(el("p","관측 좌표 "+p.x+", "+p.y+" · "+(p.weight===null?"대표 좌표만 확보":"보정 관측량 "+number.format(p.weight)),"sub"));
      box.append(metrics(fields.map(([label,key])=>[label,{value:Number.isFinite(a[key])?a[key]:null,known:Number.isFinite(a[key])?1:0,total:1}])));
      const items=new Map();
      for(const item of a.parts){const key=item.id+":"+item.kind;items.set(key,{...item,auction:item.price,vendor:null});}
      for(const item of a.vendorParts){const key=item.id+":"+item.kind,old=items.get(key);items.set(key,old?{...old,vendor:item.price,ev:Math.max(old.ev,item.ev)}:{...item,auction:null,vendor:item.price});}
      const loot=[...items.values()].sort((a,b)=>b.ev-a.ev);
      const preview=loot.slice(0,3).map(x=>x.name).join(" · ");
      box.append(el("p",preview||"가격 확인된 전리품 없음","region-loot"));
      if(loot.length){
        const detail=el("details");detail.append(el("summary","드랍 정보 "+loot.length+"종"));
        for(const item of loot){
          const line=el("div",undefined,"region-drop");
          line.append(el("strong",item.name+" · "+(item.ch*100).toFixed(1)+"%"),el("span","평균 "+item.qty.toFixed(3)+"개/회 · "+item.kind+" · 경매장 "+fmtGold(item.auction)+" · 상점 "+fmtGold(item.vendor),"sub"));detail.append(line);
        }
        box.append(detail);
      }
      box.append(el("span","상점가 미확인 "+a.vendorMissing+"종 · 직접 동전 "+fmtGold(a.coinPersonal==null?null:a.coinPersonal*k)+"/h","sub"));mobs.append(box);
    }
    card.append(mobs);wrap.append(card);
  }
  if(!regions.length)wrap.append(el("div","현재 조건에서 가까운 고수익 몬스터 2종 이상이 관측된 지역이 없습니다. 레벨·표본·지역 조건을 완화하거나 몬스터별 보기로 확인하세요.","empty"));
  const pag=el("div",undefined,"pager"),prev=el("button","이전"),next=el("button","다음");
  prev.disabled=current<=1;next.disabled=current>=pages;prev.onclick=()=>onPage(current-1);next.onclick=()=>onPage(current+1);pag.append(prev,el("span",visible.length+"곳 · "+current+" / "+pages),next);wrap.append(pag);container.replaceChildren(wrap);
  return current;
}
root.buildFarmRegions=buildFarmRegions;root.groupFarmRegions=groupFarmRegions;root.averageKnown=averageKnown;root.renderFarmRegions=renderFarmRegions;
})(typeof module!=="undefined"&&module.exports?module.exports:window);
