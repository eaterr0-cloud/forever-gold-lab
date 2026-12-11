(function(root){
"use strict";

const metrics = [
  ["혼합 기대 매출", "mixedPersonal"],
  ["직접 동전", "coinPersonal"],
  ["상점 판매", "vendorPersonal"],
  ["경매장 판매", "personal"],
];

function sumDungeonRoute(rows, counts){
  let kills = 0;
  const totals = Object.fromEntries(metrics.map(([,key])=>[key,{copper:0,known:0}]));
  for(const row of rows){
    const count = counts.get(row.m.id) || 0;
    kills += count;
    for(const [,key] of metrics){
      if(!Number.isFinite(row[key]))continue;
      totals[key].copper += row[key] * count;
      totals[key].known += count;
    }
  }
  return {kills,totals};
}

function renderDungeonRoute(container,rows,options){
  const {el,koName,plan,query,page,onPage,number} = options;
  const gold = (copper,unit)=>(copper/10000).toFixed(2)+" "+unit;
  const cards = el("div",undefined,"region-metrics");
  const status = el("p","","sub");
  const entries = metrics.map(([label,key])=>{
    const card = el("div",undefined,"region-metric");
    const total = el("strong","—"), hourly = el("span","","sub"), coverage = el("span","","sub");
    card.append(el("span",label,"sub"),total,hourly,coverage);
    cards.append(card);
    return {key,total,hourly,coverage};
  });
  function refreshTotals(){
    const {kills,totals}=sumDungeonRoute(rows,plan.counts);
    const minutes=Number(plan.minutes);
    status.textContent=kills?number.format(kills)+"마리 · "+(minutes>0?minutes+"분 / 1회":"소요 시간을 입력하면 시간당 수익을 표시합니다."):
      "몬스터별 처치 수를 입력하세요.";
    for(const {key,total,hourly,coverage} of entries){
      const {copper,known}=totals[key];
      total.textContent=known?gold(copper,"G/회"):"—";
      hourly.textContent=known&&minutes>0?gold(copper*60/minutes,"G/h"):"";
      coverage.textContent=kills&&known<kills?"계산 가능 "+number.format(known)+"/"+number.format(kills)+"마리":"";
    }
  }
  const visible=rows.filter(r=>!query||String(r.m.id).includes(query)||
    (koName(r.m)||"").toLowerCase().includes(query)||(r.m.name||"").toLowerCase().includes(query));
  const pages=Math.max(1,Math.ceil(visible.length/10));
  const current=Math.min(page,pages);
  const table=el("table",undefined,"farm-table");
  const headings=["몬스터","포에버 루팅","혼합 G/마리","처치 수"];
  const head=el("thead"),header=el("tr");
  headings.forEach(label=>header.append(el("th",label)));
  head.append(header);
  const body=el("tbody");
  for(const row of visible.slice((current-1)*10,current*10)){
    const {m,b}=row;
    const name=koName(m)||m.name||"NPC #"+m.id;
    const tr=el("tr"),cell=el("td",undefined,"item");
    const link=el("a",name);
    link.href="https://www.wowhead.com/forever/npc="+m.id;
    link.target="_blank";
    link.rel="noopener noreferrer";
    cell.append(link,el("span","NPC #"+m.id,"sub"));
    const count=el("input");
    count.type="number";
    count.min="0";
    count.step="1";
    count.inputMode="numeric";
    count.value=plan.counts.get(m.id)||"";
    count.placeholder="0";
    count.setAttribute("aria-label",name+" 처치 수 ("+m.id+")");
    count.oninput=()=>{
      const n=count.valueAsNumber;
      if(Number.isSafeInteger(n)&&n>0)plan.counts.set(m.id,n);
      else plan.counts.delete(m.id);
      refreshTotals();
    };
    const last=el("td");last.append(count);
    tr.append(cell,el("td",b?number.format(b.opened)+"회"+(b.opened<20?" ⚠":""):"미확인"),
      el("td",Number.isFinite(row.mixedPersonal)?(row.mixedPersonal/10000).toFixed(4)+" G":"—"),last);
    Array.from(tr.children).forEach((td,i)=>td.setAttribute("data-label",headings[i]));
    body.append(tr);
  }
  table.append(head,body);
  const pager=el("div",undefined,"pager"),prev=el("button","이전"),next=el("button","다음");
  prev.disabled=current<=1;
  next.disabled=current>=pages;
  prev.onclick=()=>onPage(current-1);
  next.onclick=()=>onPage(current+1);
  pager.append(prev,el("span",visible.length+"종 · "+current+" / "+pages),next);
  const duration=el("input");
  duration.type="number";
  duration.min="0.1";
  duration.step="any";
  duration.value=plan.minutes;
  duration.setAttribute("aria-label","한 바퀴 소요 시간 (분)");
  duration.oninput=()=>{plan.minutes=duration.value;refreshTotals();};
  const timing=el("label","한 바퀴 소요 시간 (분)");timing.append(duration);
  const controls=el("div",undefined,"filters");controls.append(timing);
  container.replaceChildren(controls,cards,status);
  if(visible.length)container.append(table,pager);
  else container.append(el("p","검색 조건에 맞는 몬스터가 없습니다.","empty"));
  refreshTotals();
  return current;
}

root.sumDungeonRoute=sumDungeonRoute;
root.renderDungeonRoute=renderDungeonRoute;
})(typeof module!=="undefined"&&module.exports?module.exports:window);
