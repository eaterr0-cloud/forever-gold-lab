/* Market prices and CC BY-SA drop observations are combined only in the browser. */
window.renderFarm=function(container,market,el){
  const panel=el("div");const form=el("div",undefined,"filters");
  const controls={};
  function input(key,label,type,value){const l=el("label",label);const e=el("input");e.type=type;e.value=value;if(type==="number"){e.min="0";e.step="any"}l.append(e);form.append(l);controls[key]=e;return e;}
  input("q","몬스터·재료 검색","search","");input("level","최소 레벨","number",0);input("maxLevel","최대 레벨","number",62);input("sample","최소 표본","number",30);input("kills","시간당 처치 수 (가정)","number",60);input("minPrice","고가 재료 기준(G)","number",1);
  const group=el("select");group.append(new Option("솔플 실측","solo"),new Option("2인 실측","duo"));const groupLabel=el("label","사냥 방식");groupLabel.append(group);form.append(groupLabel);
  const skin=el("input");skin.type="checkbox";skin.style.width="auto";const sl=el("label","무두질 포함 ");sl.append(skin);form.append(sl);
  const rare=el("input");rare.type="checkbox";rare.style.width="auto";const rl=el("label","고가 재료 2종 이상 ");rl.append(rare);form.append(rl);
  const order=el("select");order.append(new Option("마리당 기대 수익","value"),new Option("고가 재료 종류","count"),new Option("실측 표본","sample"));const ol=el("label","정렬");ol.append(order);form.append(ol);
  const info=el("p","데이터 연결 중"),result=el("div",undefined,"table-wrap");
  const credits=el("p","");const a=el("a","Forever Drop Tables contributors");a.href="https://github.com/valcheffnet/DropTables";a.target="_blank";a.rel="noopener noreferrer";const l=el("a","CC BY-SA 4.0 · 전체 출처 및 라이선스");l.href="licenses/drop-data.txt";l.target="_blank";credits.append("드랍 데이터: ",a," · ",l,". 표본은 원본의 보정된 집계이며 던전 드랍률은 과대 추정될 수 있습니다.");
  panel.append(form,info,result,credits);container.replaceChildren(panel);
  if(!market){info.textContent="경매장 데이터를 먼저 불러와 주세요.";return}
  const priceMap=new Map(market.rows.map(r=>[r.id,r]));
  const fmtGold=n=>(n/10000).toFixed(2)+" G";
  let data,page=1;
  function draw(){
    if(!data)return;
    const min=Number(controls.minPrice.value)*10000,minSample=Math.max(20,Number(controls.sample.value)||20),k=Math.max(0,Number(controls.kills.value)||0),q=controls.q.value.toLowerCase().trim(),g=group.value,n=g==="duo"?2:1;
    let rows=[];
    for(const m of data.mobs){
      if(Number(controls.level.value)>0&&(m.minLevel==null||m.minLevel<Number(controls.level.value)))continue;
      if(m.maxLevel!=null&&m.maxLevel>Number(controls.maxLevel.value))continue;
      const b=m[g];if(!b||b.opened<minSample)continue;
      const parts=[];let value=0;const high=new Set();
      function add(bucket,kind){for(const [id,ch,qty,drops] of bucket.items){const p=priceMap.get(id);if(!p||p.price==null||p.class_id!==7)continue;const ev=p.price*qty;value+=ev;if(p.price>=min)high.add(id);parts.push({id,name:p.name||"아이템 #"+id,ch,qty,drops,price:p.price,ev,kind,stock:p.qty});}}
      add(b,"전리품");if(skin.checked&&m.skin&&m.skin.opened>=minSample)add(m.skin,"무두질");
      if(!parts.length||value<=0||rare.checked&&high.size<2)continue;
      if(q&&!((m.name||"").toLowerCase().includes(q)||String(m.id).includes(q)||parts.some(p=>p.name.toLowerCase().includes(q)||String(p.id).includes(q))))continue;
      parts.sort((a,b)=>b.ev-a.ev);rows.push({m,b,parts,value,count:high.size});
    }
    rows.sort((a,b)=>order.value==="count"?b.count-a.count||b.value-a.value:order.value==="sample"?b.b.opened-a.b.opened:b.value-a.value);
    info.textContent=rows.length+"종 · "+(g==="solo"?"솔플":"2인") +" 표본 기준 · 원본 경매장 가격 적용 · 시간당 처치 수 및 2인 균등 분배는 가정 · 관측 전리품을 전체 획득량으로 간주 · 체력 데이터 미확보";
    const t=el("table"),head=el("thead"),hr=el("tr");["몬스터 / 위치","레벨","표본","고가 재료","마리당 기대값","1인당 기대 G/h","주요 재료"].forEach(x=>hr.append(el("th",x)));head.append(hr);t.append(head);const body=el("tbody");
    const pages=Math.max(1,Math.ceil(rows.length/40));page=Math.min(page,pages);
    for(const r of rows.slice((page-1)*40,page*40)){
      const tr=el("tr"),first=el("td",undefined,"item");const link=el("a",r.m.name||"NPC #"+r.m.id);link.href="https://www.wowhead.com/forever/npc="+r.m.id;link.target="_blank";link.rel="noopener noreferrer";link.style.color="inherit";first.append(link,el("span","NPC #"+r.m.id+(r.m.map?" · 지도 ID "+r.m.map:"")+(r.m.xy?" · "+r.m.xy.join(", "):""),"sub"));tr.append(first,el("td",r.m.minLevel==null?"—":r.m.minLevel+"–"+(r.m.maxLevel??r.m.minLevel)),el("td",String(r.b.opened)),el("td",String(r.count)),el("td",fmtGold(r.value),"gold"),el("td",fmtGold(r.value*k/n),"gold"));
      const drops=el("td",undefined,"item");const details=el("details"),summary=el("summary",r.parts.slice(0,2).map(p=>p.name).join(" · "));details.append(summary);for(const p of r.parts){details.append(el("div",p.name+" · "+(p.ch*100).toFixed(1)+"% · "+fmtGold(p.price)+" · "+p.stock+"개 · "+p.kind,"sub"));}drops.append(details);tr.append(drops);body.append(tr);
    }t.append(body);result.replaceChildren(t);
    if(!rows.length)result.append(el("p","조건에 맞는 관측 데이터가 없습니다.","empty"));
    const pag=el("div",undefined,"pager"),prev=el("button","이전"),next=el("button","다음");prev.disabled=page<=1;next.disabled=page>=pages;prev.onclick=()=>{page--;draw()};next.onclick=()=>{page++;draw()};pag.append(prev,el("span",page+" / "+pages),next);result.append(pag);
  }
  for(const c of Object.values(controls).concat([group,skin,rare,order]))c.addEventListener("input",()=>{page=1;draw()});
  fetch("data/drops.json?refresh="+Math.floor(Date.now()/60000),{cache:"no-store"}).then(r=>{if(!r.ok)throw Error("HTTP "+r.status);return r.json()}).then(d=>{data=d;draw()}).catch(()=>{info.textContent="드랍 관측 데이터가 아직 배포되지 않았거나 연결에 실패했습니다."});
};
