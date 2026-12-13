"use strict";
const $=id=>document.getElementById(id);
const state={server:"pvp",faction:"horde",tab:"market",page:1,market:null,other:null,seq:0};
const names={alliance:"얼라이언스",horde:"호드",neutral:"고블린"};
const categories={0:"소비용품",1:"가방",2:"무기",3:"보석",4:"방어구",5:"시약",6:"투사체",7:"거래용 재료",8:"아이템 강화",9:"도안",11:"화살통",12:"퀘스트",13:"열쇠",15:"기타"};
const tabs={dungeon:["던전 몰이 수익","몬스터별 처치 수와 한 바퀴 소요 시간으로 기대 매출을 계산합니다."],market:["전체 경매장","공식 API 등록 매물의 개당 최저 즉시구매가입니다."],rare:["희소 재료 탐색","최저가 1골드 이상, 총 등록 수량 100개 이하인 거래용 재료. 판매 속도가 확인된 것은 아닙니다."],rise:["가격 변동","24시간 전후 실제 수집 기록이 확보된 아이템을 비교합니다."],compare:["진영별 가격 비교","같은 서버의 세 경매장 개당 최저가 비교입니다. 수수료 및 이동 비용은 포함하지 않습니다."],recommend:["오늘의 앵벌 추천","선택한 경매장 시세와 전리품 기록으로 필드 몬스터별 기대 수익을 비교합니다. 기본 조건은 45~60레벨 필드 몬스터(정예 포함), 솔플, 최소 표본 5회입니다."],farm:["골드 파밍","포에버 실측 드랍 표본과 현재 경매장 가격을 결합해 거래용 재료의 기대 수익을 계산합니다."]};
const pageSize=10;
const nf=new Intl.NumberFormat("ko-KR");
const dateFmt=new Intl.DateTimeFormat("ko-KR",{timeZone:"Asia/Seoul",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
function el(tag,value,cls){const n=document.createElement(tag);if(value!==undefined)n.textContent=value;if(cls)n.className=cls;return n}
const fmt=v=>v==null?"—":nf.format(v);
const money=v=>v==null?"—":(v/10000).toLocaleString("ko-KR",{minimumFractionDigits:2,maximumFractionDigits:4})+" G";
const dt=v=>v?dateFmt.format(new Date(v)):"—";
function catName(r){return r.class_id==null?"미분류":categories[r.class_id]||r.category||"기타";}
let koreanItemNames={},englishItemNames={},itemNamesRequest;
function resolvedItemName(id,primary,secondary){
  const names=[primary,secondary].filter(value=>typeof value==="string"&&value.trim()&&!/^(?:아이템|item)\s*#\s*\d+$/i.test(value.trim()));
  return names.find(value=>/[가-힣]/.test(value))||koreanItemNames[id]||names[0]||englishItemNames[id];
}
function itemLabel(id,primary,secondary){return resolvedItemName(id,primary,secondary)||"아이템 #"+id;}
function name(r){return itemLabel(r.id,r.name);}
function searchKey(value){return String(value??"").normalize("NFKC").toLowerCase().replace(/\s+/g,"");}
function matchesItem(r,q){
  return [name(r),r.name,englishItemNames[r.id],r.id].some(value=>searchKey(value).includes(q));
}
let marketSearchCache=new Map(),searchVersion=0;
async function showOtherMarkets(q,version){
  const keys=["pvp","normal"].flatMap(server=>Object.keys(names).map(faction=>[server,faction]))
    .filter(([server,faction])=>server!==state.server||faction!==state.faction);
  showMessage("선택한 경매장에 일치하는 매물이 없어 다른 경매장을 확인 중입니다.");
  const snapshots=await Promise.allSettled(keys.map(([server,faction])=>{
    const key=server+"-"+faction;
    if(!marketSearchCache.has(key)){
      const cache=marketSearchCache;
      cache.set(key,get(key).catch(error=>{cache.delete(key);throw error;}));
    }
    return marketSearchCache.get(key);
  }));
  if(version!==searchVersion)return;
  const matches=[];
  snapshots.forEach((result,index)=>{
    if(result.status!=="fulfilled")return;
    const [server,faction]=keys[index];
    for(const r of result.value.rows){
      if((!$("knownOnly").checked||resolvedItemName(r.id,r.name))&&matchesItem(r,q))matches.push({r,market:(server==="pvp"?"PvP":"일반")+" "+names[faction]});
    }
  });
  const incomplete=snapshots.some(result=>result.status==="rejected");
  if(!matches.length){
    const known=Object.entries({...englishItemNames,...koreanItemNames}).find(([id,label])=>searchKey(label)===q||id===q);
    showMessage((known?known[1]+" (#"+known[0]+") · ":"")+"조회한 경매장에 일치하는 매물이 없습니다."+(incomplete?" 일부 경매장은 조회하지 못했습니다.":""));
    return;
  }
  const pages=Math.ceil(matches.length/pageSize);
  state.page=Math.min(state.page,pages);
  $("pageInfo").textContent="다른 경매장 "+matches.length+"건 · "+state.page+" / "+pages;
  $("prev").disabled=state.page<=1;$("next").disabled=state.page>=pages;$("pager").hidden=pages===1;
  table(["아이템","매물이 있는 경매장","개당 최저 즉시구매가","등록 수량"],matches.slice((state.page-1)*pageSize,state.page*pageSize),({r,market})=>[
    itemCell(r),el("td",market),el("td",r.price==null?"즉시구매가 없음":money(r.price)),el("td",fmt(r.qty))
  ]);
  $("results").prepend(el("p","선택한 경매장에는 매물이 없습니다. 다른 경매장의 검색 결과입니다."+(incomplete?" 일부 경매장은 조회하지 못했습니다.":""),"sub"));
}
function showMessage(s){$("results").replaceChildren(el("div",s,"empty"));}
async function get(key,options){const r=await fetch("data/"+key+".json?refresh="+Math.floor(Date.now()/60000),{cache:"no-store",...options});if(!r.ok)throw Error("HTTP "+r.status);return r.json();}
function loadItemNames(){
  return itemNamesRequest??=get("item-names-ko",{signal:AbortSignal.timeout?.(5000)}).then(data=>{
    if(data.locale!=="ko_KR")return;
    koreanItemNames=data.names||{};
    englishItemNames=data.english_names||{};
  }).catch(()=>{itemNamesRequest=null;});
}
function syncOptions(){
  const old=$("category").value;const rows=state.market?.rows||[];
  const keys=[...new Set(rows.map(r=>r.class_id==null?"unknown":String(r.class_id)))].sort((a,b)=>a.localeCompare(b,"ko",{numeric:true}));
  $("category").replaceChildren(new Option("전체","all"),...keys.map(k=>new Option(k==="unknown"?"미분류":categories[k]||rows.find(r=>String(r.class_id)===k)?.category||"기타",k)));
  $("category").value=keys.includes(old)?old:"all";
  syncSub();
}
function syncSub(){
  const old=$("subcategory").value;const cat=$("category").value;
  const subs=[...new Set((state.market?.rows||[]).filter(r=>cat==="all"||String(r.class_id??"unknown")===cat).map(r=>r.subclass).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"ko"));
  $("subcategory").replaceChildren(new Option("전체","all"),...subs.map(s=>new Option(s,s)));
  $("subcategory").value=subs.includes(old)?old:"all";
}
async function load(){
  searchVersion++;marketSearchCache=new Map();
  const seq=++state.seq;state.market=null;state.other=null;$("status").textContent="데이터 연결 중";showMessage("경매장 데이터를 불러오는 중입니다.");
  for(const id of ["statListings","statItems","statNames","statTime"])$(id).textContent="—";
  try{
    const [market]=await Promise.all([get(state.server+"-"+state.faction),loadItemNames()]);
    if(seq!==state.seq)return;
    state.market=market;
    const itemNames=market.rows.map(r=>resolvedItemName(r.id,r.name));
    market.named_items=itemNames.filter(Boolean).length;
    const koreanNames=itemNames.filter(value=>value&&/[가-힣]/.test(value)).length;
    $("statListings").textContent=fmt(market.listings);$("statItems").textContent=fmt(market.items);$("statNames").textContent=fmt(koreanNames)+" / "+fmt(market.items);$("statTime").textContent=dt(market.source_at);
    $("status").textContent=(Date.now()-new Date(market.source_at)>3*3600000?"원본 갱신 지연 · ":"공식 데이터 · ")+dt(market.source_at);
    syncOptions();render();
    if(state.tab==="compare")await loadComparison(seq);
  }catch(e){if(seq!==state.seq)return;$("status").textContent="데이터 미연결";showMessage("아직 수집 데이터가 없거나 연결에 실패했습니다. 잠시 후 새로고침해 주세요.");$("pager").hidden=true;}
}
async function loadComparison(seq=state.seq){
  try{
    const entries=await Promise.all(Object.keys(names).map(async f=>[f,f===state.faction?state.market:await get(state.server+"-"+f)]));
    if(seq!==state.seq)return;
    state.other=Object.fromEntries(entries);if(state.tab==="compare")render();
  }catch(e){if(seq===state.seq&&state.tab==="compare")showMessage("다른 경매장 데이터 조회에 실패했습니다.");}
}
function pct(v){return el("span",v==null?"—":(v>0?"+":"")+v.toFixed(1)+"%",v==null?"":v>0?"up":v<0?"down":"");}
function table(headers,rows,draw){
  const t=el("table"),head=el("thead"),hr=el("tr");headers.forEach(h=>hr.append(el("th",h)));head.append(hr);t.append(head);
  const b=el("tbody");rows.forEach(r=>{const tr=el("tr");draw(r).forEach(c=>tr.append(c));b.append(tr);});t.append(b);$("results").replaceChildren(t);
}
function itemCell(r){const td=el("td",undefined,"item");const a=el("a",name(r));a.href="https://www.wowhead.com/forever/item="+encodeURIComponent(r.id);a.target="_blank";a.rel="noopener noreferrer";a.style.color="inherit";td.append(a,el("span",catName(r)+(r.subclass?" · "+r.subclass:"")+" · #"+r.id,"sub"));return td;}
function changeCell(v){const td=el("td");td.append(pct(v));return td;}
function render(){
  const version=++searchVersion;
  $("sectionTitle").textContent=tabs[state.tab][0];$("sectionDesc").textContent=tabs[state.tab][1];
  const isFarm=state.tab==="farm"||state.tab==="recommend"||state.tab==="dungeon";$("marketControls").hidden=isFarm;$("knownOnly").parentElement.parentElement.hidden=isFarm;$("pager").hidden=true;
  if(isFarm){window.renderFarm($("results"),state.market,el,state.tab==="recommend",state.tab==="dungeon");return;}
  if(!state.market)return;
  $("catalogHint").textContent="이름 확인 "+fmt(state.market.named_items)+" / "+fmt(state.market.items)+"종 · 미확인 아이템은 ID로 표시됩니다.";
  if(state.tab==="compare"&&!state.other){showMessage("진영별 가격을 불러오는 중입니다.");return;}
  const q=searchKey($("search").value),cat=$("category").value,sub=$("subcategory").value;
  const min=Number($("minPrice").value||0)*10000,max=$("maxQty").value===""?Infinity:Number($("maxQty").value);
  let rows=state.market.rows;
  let maps;
  if(state.tab==="compare"){
    maps=Object.fromEntries(Object.entries(state.other).map(([f,m])=>[f,new Map(m.rows.map(r=>[r.id,r]))]));
    const union=new Map();for(const f of Object.keys(names))for(const r of state.other[f].rows){if(!union.has(r.id)||f===state.faction)union.set(r.id,r);}
    rows=[...union.values()];
  }
  rows=rows.filter(r=>(!$("knownOnly").checked||resolvedItemName(r.id,r.name))&&(!q||matchesItem(r,q))&&(cat==="all"||String(r.class_id??"unknown")===cat)&&(sub==="all"||r.subclass===sub)&&(min===0||(r.price!=null&&r.price>=min))&&r.qty<=max);
  if(state.tab==="rare")rows=rows.filter(r=>r.class_id===7&&r.price>=10000&&r.qty<=100);
  if(state.tab==="rise")rows=rows.filter(r=>r.change24!=null);
  const sort=$("sort").value;
  const cmp={name:(a,b)=>name(a).localeCompare(name(b),"ko"),high:(a,b)=>(b.price??-1)-(a.price??-1),low:(a,b)=>(a.price??Infinity)-(b.price??Infinity),qty:(a,b)=>a.qty-b.qty,listings:(a,b)=>b.listings-a.listings,up:(a,b)=>(b.change24??-Infinity)-(a.change24??-Infinity),down:(a,b)=>(a.change24??Infinity)-(b.change24??Infinity)}[sort];
  rows=[...rows].sort(cmp);
  const pages=Math.max(1,Math.ceil(rows.length/pageSize));state.page=Math.min(state.page,pages);
  $("pageInfo").textContent=fmt(rows.length)+"종 · "+state.page+" / "+pages;$("prev").disabled=state.page<=1;$("next").disabled=state.page>=pages;
  if(!rows.length&&state.tab==="market"&&q&&cat==="all"&&sub==="all"&&min===0&&max===Infinity){showOtherMarkets(q,version);return;}
  if(!rows.length){showMessage(state.tab==="rise"?"24시간 기준 데이터가 아직 없거나 검색 결과가 없습니다.":"조건에 맞는 아이템이 없습니다.");return;}
  const page=rows.slice((state.page-1)*pageSize,state.page*pageSize);$("pager").hidden=false;
  if(state.tab==="compare")table(["아이템","얼라이언스","호드","고블린","가격 차이"],page,r=>{
    const values=Object.keys(names).map(f=>maps[f].get(r.id)?.price??null);const valid=values.filter(v=>v!=null);return [itemCell(r),...values.map(v=>el("td",money(v),"gold")),el("td",valid.length>=2?money(Math.max(...valid)-Math.min(...valid)):"—")];
  });
  else table(["아이템","개당 최저가","등록 수량","매물 수","1시간","24시간","7일","24h 수량 변화"],page,r=>[itemCell(r),el("td",money(r.price),"gold"),el("td",fmt(r.qty)),el("td",fmt(r.listings)),changeCell(r.change1),changeCell(r.change24),changeCell(r.change7),el("td",r.qty_change24==null?"—":(r.qty_change24>0?"+":"")+fmt(r.qty_change24))]);
}
$("server").addEventListener("change",e=>{state.server=e.target.value;state.page=1;load();});
$("factions").addEventListener("click",e=>{const b=e.target.closest("button[data-faction]");if(!b)return;state.faction=b.dataset.faction;document.querySelectorAll("#factions button").forEach(x=>x.classList.toggle("active",x===b));state.page=1;load();});
$("tabs").addEventListener("click",e=>{const b=e.target.closest("button[data-tab]");if(!b)return;state.tab=b.dataset.tab;document.querySelectorAll("#tabs button").forEach(x=>x.classList.toggle("active",x===b));state.page=1;$("sort").value=state.tab==="rare"?"qty":state.tab==="rise"?"up":"name";render();if(state.tab==="compare"&&state.market&&!state.other)loadComparison();});
for(const id of ["search","sort","subcategory","minPrice","maxQty","knownOnly"])$(id).addEventListener("input",()=>{state.page=1;render();});
$("category").addEventListener("change",()=>{syncSub();state.page=1;render();});
$("prev").addEventListener("click",()=>{state.page--;render();});$("next").addEventListener("click",()=>{state.page++;render();});$("refresh").addEventListener("click",load);
load();
