// 어떤 카드 낼까 — 내 카드
// ① 카드별 테마 (여행·카페·쇼핑…) ② 카드별 혜택을 짧게 한눈에 ③ "카페"처럼 검색하면 내 카드들의 혜택 모아 보기
// 혜택 데이터(DATA.benefits)에서 바로 계산해요. 새 카드가 추가돼도 따로 손댈 곳이 없어요.
// 보여주는 건 "가진 카드"뿐이에요. 새 카드 가입을 권하지 않아요.

// ---------- 테마: 혜택 분류(cat)를 사람이 보는 묶음으로 ----------
// 새 분류(cat)가 데이터에 생기면 여기 어느 테마에 넣을지만 정하면 돼요. (안 넣으면 "기타")
const THEMES = [
  {id:"군 복지",   icon:"🎖️", cats:["PX","군복지"]},
  {id:"여행",      icon:"✈️", cats:["여행·레저","해외","면세점"]},
  {id:"카페",      icon:"☕", cats:["커피"]},
  {id:"외식·배달", icon:"🍽️", cats:["외식","배달","패스트푸드"]},
  {id:"쇼핑",      icon:"🛍️", cats:["온라인쇼핑","패션","뷰티","쇼핑","홈쇼핑","가전","문구","쿠폰","간편결제"]},
  {id:"마트·편의점",icon:"🏪", cats:["대형마트","편의점"]},
  {id:"교통",      icon:"🚌", cats:["대중교통","기차·버스","택시","주차"]},
  {id:"주유",      icon:"⛽", cats:["주유"]},
  {id:"통신·구독", icon:"📱", cats:["통신","OTT","음악","콘텐츠","앱스토어","멤버십","생활요금"]},
  {id:"문화·여가", icon:"🎬", cats:["영화","놀이공원","운동"]},
  {id:"교육·도서", icon:"📚", cats:["교육","도서","도서·어학","독서실"]},
  {id:"의료·보험", icon:"💊", cats:["병원·약국","보험"]},
  {id:"전 가맹점", icon:"💳", cats:["전체"]},   // 모든 가맹점 혜택(b.all)도 여기
];
const THEME_ETC = {id:"기타", icon:"•", cats:[]};
// 줄 앞에 붙는 아이콘 (테마 아이콘보다 더 구체적으로 보여주고 싶은 분류만)
const CAT_ICON = {"커피":"☕","편의점":"🏪","대형마트":"🛒","배달":"🛵","외식":"🍽️","패스트푸드":"🍔","OTT":"📺","음악":"🎵","영화":"🎬",
  "통신":"📱","대중교통":"🚌","택시":"🚕","기차·버스":"🚆","주차":"🅿️","해외":"🌏","면세점":"🛍️","여행·레저":"✈️","놀이공원":"🎢","운동":"🏋️",
  "뷰티":"💄","패션":"👕","온라인쇼핑":"📦","도서":"📚","교육":"✏️","병원·약국":"💊","주유":"⛽","PX":"🎖️","앱스토어":"📲","생활요금":"🧾"};
// 분류(cat)만으로는 어색한 경우 가맹점 이름으로 바로잡아요. (예: 데이터에서 PC방·노래방은 "여행·레저" 분류)
const THEME_BY_MERCH = [[/PC방|노래방|홈경기|볼링|당구/, "문화·여가"]];
function themeOf(b){
  if(b.all) return THEMES.find(t=>t.id==="전 가맹점");
  const m=String(b.merch||""), o=THEME_BY_MERCH.find(([re])=>re.test(m));
  if(o && !/,/.test(m.replace(/\(.*?\)/g,""))) return THEMES.find(t=>t.id===o[1]);   // 가맹점이 그것 하나뿐일 때만
  if(o && THEMES.find(t=>t.cats.includes(b.cat))?.id==="여행" && !/항공|호텔|여행|면세|해외|NOL|야놀자|숙박/.test(m)) return THEMES.find(t=>t.id===o[1]);
  return THEMES.find(t=>t.cats.includes(b.cat)) || THEME_ETC;
}
const iconOf = b => b.all ? "💳" : (CAT_ICON[b.cat] || themeOf(b).icon);

// ---------- 혜택 줄 만들기 ----------
// 같은 카드·같은 가맹점·같은 분류의 혜택은 한 줄로 합쳐요.
// 예: KB 나라사랑 PX 5%/10%/20%(금액 구간별) → "PX 5~20%", 첵첵 1구간 1,000원/2구간 2,000원 → "1,000~2,000원"
const merchKey = m => norm(String(m||"").replace(/\(.*?\)/g,""));
function groupBenefits(list){
  const map=new Map();
  for(const b of list){ const k=b.card+"|"+b.cat+"|"+merchKey(b.merch)+"|"+(NOT_CALC.has(b.typ)?b.typ:"");
    if(!map.has(k)) map.set(k,[]); map.get(k).push(b); }
  return [...map.values()];
}
// 지금 이 혜택을 받을 수 있는 상태인지 (실적·팩·기간). 못 받으면 짧은 이유.
function stateOf(b){
  const d=today();
  if(b.pack && b.pack!==packOf(b.card)) return {ok:false, why:"선택 안 한 팩"};
  if(b.until && iso(d)>b.until) return {ok:false, why:"기간 끝남"};
  if(b.from && iso(d)<b.from) return {ok:false, why:"기간 전"};
  const [ok,why]=checkPerf(b,d);
  if(ok) return {ok:true};
  if(/다른 구간/.test(why)) return {ok:false, why:"", higher:true};   // 실적이 더 높아 위 구간 혜택을 받는 경우
  if(/급여이체/.test(why)) return {ok:false, why:"급여이체 필요"};
  if(/현역병/.test(why)) return {ok:false, why:"현역병 인정 필요"};
  return {ok:false, why:"실적 부족"};
}
const bPct = r => +(r*100).toFixed(1)+"%";
const bWon = n => n>=10000 ? man(n) : n>=1000 && n%1000===0 ? (n/1000)+"천원" : won(n)+"원";
function valueText(vs){
  const calc=vs.filter(b=>!NOT_CALC.has(b.typ));
  if(!calc.length){ const t=vs[0].typ; return {"수수료면제":"수수료 면제","무료제공":"무료","가격고정":"가격 고정","멤버십":"멤버십"}[t]||t; }
  const rates=calc.filter(b=>b.rate).map(b=>b.rate), fixed=calc.filter(b=>!b.rate && b.fixed).map(b=>b.fixed);
  const range=(a,f)=>{ const lo=Math.min(...a), hi=Math.max(...a); return lo===hi?f(lo):f(lo).replace(/[%원]$/,"")+"~"+f(hi); };
  if(rates.length && !fixed.length) return range(rates,bPct);
  if(fixed.length && !rates.length) return range(fixed,won)+"원";
  return "최대 "+bPct(Math.max(...rates));
}
// 짧은 조건 태그 (최대 3개). 긴 설명은 줄을 눌렀을 때만 보여줘요.
function tagsOf(vs, cardPerf){
  const b=vs[0], t=[];
  const same=k=>vs.every(x=>x[k]===b[k]);
  const app=appOf(b); if(app) t.push({t:`${app.name} 결제 시`, app:!usesApp(app.id)});
  if(b.date && same("date")) t.push({t: b.date==="10일 외" ? "10일 제외" : b.date});
  if(vs.length>1 && !(same("min") && same("under"))) t.push({t:"금액별 다름"});
  else { if(b.min) t.push({t:bWon(b.min)+"↑ 결제"}); if(b.under) t.push({t:bWon(b.under)+" 미만"}); }
  if(b.per_max && same("per_max")) t.push({t:"건당 "+bWon(b.per_max)+"까지"});
  else if(b.mon_lim && !b.pool && same("mon_lim")) t.push({t:"월 "+bWon(b.mon_lim)+"까지"});
  if(b.day_cnt) t.push({t:`하루 ${b.day_cnt}회`}); else if(b.mon_cnt && b.mon_cnt<9999 && same("mon_cnt")) t.push({t:`월 ${b.mon_cnt}회`});
  else if(b.yr_cnt) t.push({t:`연 ${b.yr_cnt}회`});
  const p=String(b.perf||"없음"); if(p!=="없음" && perfShort(p)!==perfShort(cardPerf||"") && same("perf")) t.push({t:perfShort(p)});
  if(b.check) t.push({t:"확인 필요", warn:true});
  return t.slice(0,3);
}
const perfShort = p => { const m=String(p).match(/(\d+)만원 이상/); return m ? `실적 ${m[1]}만↑` : String(p).replace(/\(.*?\)/,"").trim(); };
// 가맹점 이름을 짧게: "스타벅스, 이디야, 메가커피 …" → "스타벅스·이디야 외 5곳", "커피전문점 업종" → "커피전문점 전체"
function targetOf(b){
  if(b.all) return "모든 가맹점";
  const items=String(b.merch||"").replace(/\(.*?\)/g,"").split(",").map(s=>s.trim()).filter(Boolean)
    .map(s=>/업종/.test(s) ? s.replace(/\s*업종.*/,"")+" 전체" : s);
  // 업종 전체가 들어 있으면 나머지 가맹점은 그 안에 포함되니 업종만 보여줘요 ("커피전문점 전체")
  const whole=items.find(s=>/ 전체$/.test(s)); if(whole) return whole;
  if(items.length<=2) return items.join("·");
  return items.slice(0,2).join("·")+` 외 ${items.length-2}곳`;
}
// 한 줄(그룹) = 아이콘 · 가맹점 · 큰 숫자 · 태그 3개. 누르면 원래 설명.
function benefitRow(vs, cardPerf){
  const live=vs.filter(b=>stateOf(b).ok), show=live.length?live:vs.filter(b=>!stateOf(b).higher);
  const use=show.length?show:vs, b=use[0], st=live.length?{ok:true}:stateOf(b);
  // 실적을 더 채우면 받는 더 큰 구간 (예: 첵첵 60만원↑이면 2,000원)
  const better = live.length ? vs.filter(x=>stateOf(x).why==="실적 부족") : [];
  const tags=tagsOf(use, cardPerf);
  if(!st.ok && st.why) tags.unshift({t:st.why, off:true});
  if(better.length) tags.push({t:`${perfShort(better[0].perf)}이면 ${valueText(better)}`});
  const full=[...new Set(vs.map(x=>[x.merch, x.pay, x.etc, x.check?("확인 필요: "+x.check):"", x.stack].filter(Boolean).join(" · ")))];
  return `<details class="brow${st.ok?"":" off"}"><summary>
    <span class="bi" aria-hidden="true">${iconOf(b)}</span>
    <span class="bt"><b>${esc(targetOf(b))}</b><span class="tags">${tags.slice(0,4).map(x=>`<i class="${x.off?"off":x.warn?"warn":x.app?"app":""}">${esc(x.t)}</i>`).join("")}</span></span>
    <span class="bv">${esc(valueText(use))}</span></summary>
    <div class="bfull">${full.map(x=>`<p>${esc(x)}</p>`).join("")}</div></details>`;
}

// ---------- 카드 테마 ----------
// 점수 = Σ(혜택 크기) × (그 테마가 얼마나 드문지)
//  - 혜택 크기: 할인율(%) 또는 정액(1,000원 ≈ 5%), 최대 30. 금액 계산이 안 되는 혜택(수수료 면제 등)은 3.
//  - 드문 정도: 거의 모든 카드에 있는 테마(통신·구독 등)는 낮게, 일부 카드만 주는 테마(군 복지·여행)는 높게.
//    그래서 "이 카드만의 특징"이 테마로 떠요. (검색에서 쓰는 TF-IDF와 같은 생각)
function themeRaw(c){
  const groups=groupBenefits(DATA.benefits.filter(b=>b.card===c.name && (!b.pack || b.pack===packOf(c.name))));
  const sc=new Map();
  for(const g of groups){ const t=themeOf(g[0]); if(t===THEME_ETC) continue;
    // 모든 가맹점 1%는 어디서나 받으니 10배로 쳐요 (1% → 10점)
    const s=Math.max(...g.map(b=>NOT_CALC.has(b.typ)?3 : b.rate?Math.min(b.rate*100*(b.all?10:1),30) : Math.min((b.fixed||0)/200,30)));
    sc.set(t,(sc.get(t)||0)+s); }
  return sc;
}
let _idf=null;
function themeIdf(t){
  if(!_idf){ const n=new Map(); CARDS.forEach(c=>[...themeRaw(c).keys()].forEach(x=>n.set(x,(n.get(x)||0)+1)));
    _idf=new Map([...n].map(([x,k])=>[x, Math.log(1+CARDS.length/k)])); }
  return _idf.get(t)||1;
}
// 카드 이름·묶음이 테마를 직접 말하는 경우는 그 테마를 맨 앞에 (예: 나라사랑카드 → 군 복지, WE:SH Travel → 여행)
const THEME_HINTS = [[c=>c.group==="나라사랑","군 복지"], [c=>/travel|트래블/i.test(c.name),"여행"], [c=>/\bALL$/.test(c.name),"전 가맹점"]];
function cardThemes(c){
  const list=[...themeRaw(c)].map(([t,v])=>[t, v*themeIdf(t)]).sort((a,b)=>b[1]-a[1]);
  for(const [test,id] of THEME_HINTS){ const i=list.findIndex(([t])=>t.id===id); if(test(c) && i>0) list.unshift([list.splice(i,1)[0][0], Infinity]); }
  if(!list.length) return [];
  const top=list[0][1];
  return list.filter(([,v],i)=>i===0 || (i<2 && (top===Infinity || v>=top*0.5))).map(([t])=>t);
}
// 카드 전체에 공통인 실적 조건 (가장 많은 혜택이 쓰는 것). 줄마다 반복하지 않으려고요.
function cardPerfOf(c){
  const cnt={}; DATA.benefits.filter(b=>b.card===c.name && (!b.pack || b.pack===packOf(c.name))).forEach(b=>{ const p=String(b.perf||"없음"); cnt[p]=(cnt[p]||0)+1; });
  const best=Object.entries(cnt).sort((a,b)=>b[1]-a[1])[0];
  return best && /\d+만원 이상/.test(best[0]) ? best[0] : null;
}

// ---------- 화면: 내 카드 ----------
const MC = {open:new Set(), q:""};
function renderMyCards(){
  const el=$("mycards"); if(!el) return;
  const mine=myCards(), d=today();
  el.innerHTML = mine.map(c=>{
    const th=cardThemes(c), perf=cardPerfOf(c);
    const have=S.last[c.name]||0, need=perf?+perf.match(/(\d+)만원/)[1]*10000:0;
    // 이번 달 실적 막대 하나 (기록 기준 추정이라 "약"). 지난달 실적은 부족할 때만 한 줄.
    const ps=perfStatus(c.name,d);
    const perfLine = (ps ? `<div class="pbar" aria-hidden="true"><i style="width:${Math.min(100,ps.spend/(ps.next||ps.max)*100)}%;background:${c.color}"></i></div>
      <span>${ps.done ? `이번 달 실적 ✓ 다 채웠어요` : `이번 달 실적 약 ${man(ps.spend)} / ${man(ps.next)} · <b>${man(ps.gap)} 남음</b>`}</span>` : "")
      + (perf && have<need ? `<span class="warnc">지난달 실적 부족 · 이번 달 일부 혜택 없음</span>` : "");
    let poolLine="";
    if(c.pool){ const lim=poolLimit(c.pool,have), used=usedOf("pool",c.pool,"month",d)[0];
      poolLine = lim ? `<span>이번 달 남은 한도 <b>${won(Math.max(lim-used,0))}원</b> / ${won(lim)}원</span>` : ""; }
    const open=MC.open.has(c.name);
    const groups=groupBenefits(DATA.benefits.filter(b=>b.card===c.name && (!b.pack || b.pack===packOf(c.name))));
    // 테마 순서대로 줄 정렬: 카드의 대표 테마 먼저
    const order=t=>{ const i=th.indexOf(t); return i<0 ? 10+THEMES.indexOf(t) : i; };
    groups.sort((a,b)=>order(themeOf(a[0]))-order(themeOf(b[0])));
    const pack = c.packs ? `<label class="mcpack">서비스팩 <select data-pack="${esc(c.name)}">${c.packs.map(p=>`<option value="${esc(p.id)}" ${packOf(c.name)===p.id?"selected":""}>${esc(p.label)}</option>`).join("")}</select></label>` : "";
    return `<article class="mc">
      <div class="mch"><span class="mcsw" style="background:${c.color}"></span><b>${esc(c.short)}</b><span class="mck">${esc(c.kind||"")}</span></div>
      <div class="themes">${th.length?th.map(t=>`<span class="theme">${t.icon} ${esc(t.id)}</span>`).join(""):`<span class="theme">기타</span>`}</div>
      <div class="mcs">${perfLine}${poolLine}</div>
      <button type="button" class="mcopen" data-mcopen="${esc(c.name)}" aria-expanded="${open}">${open?"혜택 접기":`혜택 보기 (${groups.length})`}</button>
      ${open?`<div class="bens">${pack}${groups.map(g=>benefitRow(g, perf)).join("")}<p class="bnote">줄을 누르면 원래 조건을 볼 수 있어요. 혜택은 바뀔 수 있으니 결제 전 카드사 앱에서 최종 확인하세요.</p></div>`:""}
    </article>`;
  }).join("") || `<p class="empty">아직 고른 카드가 없어요. 설정에서 카드를 골라 주세요.</p>`;
  el.querySelectorAll("[data-mcopen]").forEach(b=>b.onclick=()=>{ const n=b.dataset.mcopen; MC.open.has(n)?MC.open.delete(n):MC.open.add(n); renderMyCards(); });
  bindPackSelects(el);
  // 빠른 검색 칩: 내 카드들의 테마 (많이 나오는 순서)
  const cnt=new Map(); mine.forEach(c=>cardThemes(c).forEach(t=>cnt.set(t,(cnt.get(t)||0)+1)));
  const chips=[...cnt.entries()].sort((a,b)=>b[1]-a[1]).map(([t])=>t).filter(t=>t.id!=="전 가맹점");
  $("bschips").innerHTML=chips.map(t=>`<button type="button" data-bs="${esc(t.id)}">${t.icon} ${esc(t.id)}</button>`).join("");
  $("bschips").querySelectorAll("[data-bs]").forEach(b=>b.onclick=()=>{ $("bsq").value=b.dataset.bs; renderSearch(b.dataset.bs); });
  if(MC.q) renderSearch(MC.q);
}

// ---------- 혜택 찾기 ----------
// "카페" → 내 카드들의 커피 혜택, "스타벅스" → 스타벅스 + 커피전문점 업종 혜택, "여행" → 여행 테마 전체
function searchBenefits(q){
  const qn=norm(q); if(!qn) return null;
  const mine=new Set(myCards().map(c=>c.name));
  let list, label, cat=null;
  const theme = THEMES.find(t=>norm(t.id)===qn) || (DATA.categories[qn] ? null : THEMES.find(t=>t.id.split("·").some(x=>norm(x)===qn)));
  if(theme && theme.id!=="전 가맹점"){ list=DATA.benefits.filter(b=>!b.all && themeOf(b)===theme); label=theme.id; }
  else {
    const f=findBenefits(q);
    if(!f.list && !f.known) return {label:q, cards:[], unknown:true, anywhere:anywhere(mine,null)};
    list=[...(f.list||[]), ...(f.branded||[])]; label=f.label||q; cat=inferCat(q);
  }
  list=list.filter(b=>mine.has(b.card) && !b.all && (!b.pack || b.pack===packOf(b.card)));
  const by=new Map(); for(const b of list){ if(!by.has(b.card)) by.set(b.card,[]); by.get(b.card).push(b); }
  // 지금 받을 수 있는 혜택이 있는 카드 먼저, 그다음 혜택이 큰 순서 (2만원 결제 기준으로 대충 비교)
  const strength=vs=>Math.max(...vs.map(b=>b.rate? Math.min(20000*b.rate, b.per_max||Infinity) : (b.fixed||0)));
  const cards=[...by.entries()].map(([name,vs])=>({c:CARDS.find(x=>x.name===name), groups:groupBenefits(vs), live:vs.some(b=>stateOf(b).ok), s:strength(vs)}))
    .sort((a,b)=>(b.live-a.live)||(b.s-a.s));
  return {label, cards, anywhere:anywhere(mine,cat)};
}
// 어디서나 받는 기본 혜택 (전 가맹점 1% 등)은 카드마다 반복하지 않고 아래에 한 줄로
function anywhere(mine, cat){
  return [...mine].flatMap(n=>universalFor(n,cat)).filter(b=>stateOf(b).ok && !NOT_CALC.has(b.typ));
}
function renderSearch(q){
  MC.q=q; const out=$("bsout");
  if(!q){ out.innerHTML=""; return; }
  const r=searchBenefits(q);
  const any = r.anywhere.length ? `<div class="bany">💳 어디서나: ${r.anywhere.map(b=>`${esc((CARDS.find(c=>c.name===b.card)||{}).short)} ${valueText([b])}${appOf(b)?` <small>(${esc(appOf(b).name)})</small>`:""}`).join(" · ")}</div>` : "";
  if(r.unknown || !r.cards.length){
    out.innerHTML=`<p class="bshead">"${esc(q)}"에서 내 카드로 받는 전용 혜택은 없어요</p>${any}`;
    return;
  }
  out.innerHTML=`<p class="bshead"><b>${esc(r.label)}</b> 혜택 · 내 카드 ${r.cards.length}장</p>`+
    r.cards.map(x=>{ const perf=cardPerfOf(x.c);
      return `<div class="bscard${x.live?"":" off"}"><div class="mch"><span class="mcsw" style="background:${x.c.color}"></span><b>${esc(x.c.short)}</b></div>${x.groups.map(g=>benefitRow(g,perf)).join("")}</div>`; }).join("")+any+
    `<p class="bnote">혜택 금액은 카드사 기준(업종 분류)에 따라 달라질 수 있어요. 결제할 때는 "카드 추천" 탭에서 금액과 함께 물어보면 한도까지 계산해 줘요.</p>`;
}
$("bsform").onsubmit=e=>{ e.preventDefault(); renderSearch($("bsq").value.trim()); $("bsq").blur(); };
