// 맞후임 — 내 카드 · 혜택 찾기 ("카드 추천" 탭 아래쪽과 금액 없는 검색 결과)
// ① 카드별 테마 (여행·카페·쇼핑…) ② 카드별 혜택을 짧게 한눈에 + 실적·남은 한도·지난달 실적 고치기
// ③ "카페"처럼 금액 없이 검색하면 내 카드들의 혜택 모아 보기 (금액을 말하면 ui.js 추천 화면으로)
// 혜택 데이터(DATA.benefits)에서 바로 계산해요. 새 카드가 추가돼도 따로 손댈 곳이 없어요.
// 보여주는 건 "가진 카드"뿐이에요. 새 카드 가입을 권하지 않아요.

// ---------- 테마: 혜택 분류(cat)를 사람이 보는 묶음으로 ----------
// 새 분류(cat)가 데이터에 생기면 여기 어느 테마에 넣을지만 정하면 돼요. (안 넣으면 "기타")
const THEMES = [
  {id:"군 복지",   icon:"🎖️", ico:"shield", cats:["PX","군복지"]},
  {id:"여행",      icon:"✈️", ico:"plane", cats:["여행·레저","해외","면세점"]},
  {id:"카페",      icon:"☕", ico:"cup", cats:["커피"]},
  {id:"외식·배달", icon:"🍽️", ico:"utensils", cats:["외식","배달","패스트푸드"]},
  {id:"쇼핑",      icon:"🛍️", ico:"bag", cats:["온라인쇼핑","백화점","패션","뷰티","쇼핑","홈쇼핑","가전","문구","쿠폰","간편결제"]},
  {id:"마트·편의점",icon:"🏪", ico:"store", cats:["대형마트","편의점"]},
  {id:"교통",      icon:"🚌", ico:"bus", cats:["대중교통","기차·버스","택시","주차"]},
  {id:"주유·차량", icon:"⛽", ico:"fuel", cats:["주유","차량"]},
  {id:"통신·구독", icon:"📱", ico:"phone", cats:["통신","알뜰폰","OTT","음악","콘텐츠","앱스토어","멤버십","생활요금"]},
  {id:"문화·여가", icon:"🎬", ico:"film", cats:["영화","놀이공원","운동"]},
  {id:"교육·도서", icon:"📚", ico:"book", cats:["교육","도서","도서·어학","독서실"]},
  {id:"의료·보험", icon:"💊", ico:"med", cats:["병원·약국","반려동물","보험"]},
  {id:"전 가맹점", icon:"💳", ico:"card", cats:["전체"]},   // 모든 가맹점 혜택(b.all)도 여기
];
const THEME_ETC = {id:"기타", icon:"•", ico:"dot", cats:[]};
// 줄 앞에 붙는 아이콘 (테마 아이콘보다 더 구체적으로 보여주고 싶은 분류만)
const CAT_ICON = {"커피":"☕","편의점":"🏪","대형마트":"🛒","배달":"🛵","외식":"🍽️","패스트푸드":"🍔","OTT":"📺","음악":"🎵","영화":"🎬",
  "통신":"📱","알뜰폰":"📱","반려동물":"🐾","대중교통":"🚌","택시":"🚕","기차·버스":"🚆","주차":"🅿️","해외":"🌏","면세점":"🛍️","여행·레저":"✈️","놀이공원":"🎢","운동":"🏋️",
  "뷰티":"💄","패션":"👕","온라인쇼핑":"📦","도서":"📚","교육":"✏️","병원·약국":"💊","주유":"⛽","PX":"🎖️","앱스토어":"📲","생활요금":"🧾",
  "백화점":"🏬","차량":"🔧","바우처":"🎁","금융":"🏦","보험":"🛡️"};
// 분류(cat)만으로는 어색한 경우 가맹점 이름으로 바로잡아요. (예: 데이터에서 PC방·노래방은 "여행·레저" 분류)
const THEME_BY_MERCH = [[/PC방|노래방|홈경기|볼링|당구/, "문화·여가"]];
function themeOf(b){
  if(b.all) return THEMES.find(t=>t.id==="전 가맹점");
  const m=String(b.merch||""), o=THEME_BY_MERCH.find(([re])=>re.test(m));
  if(o && !/,/.test(m.replace(/\s*\(.*?\)/g,""))) return THEMES.find(t=>t.id===o[1]);   // 가맹점이 그것 하나뿐일 때만
  if(o && THEMES.find(t=>t.cats.includes(b.cat))?.id==="여행" && !/항공|호텔|여행|면세|해외|NOL|야놀자|숙박/.test(m)) return THEMES.find(t=>t.id===o[1]);
  return THEMES.find(t=>t.cats.includes(b.cat)) || THEME_ETC;
}
const iconOf = b => b.all ? "💳" : (CAT_ICON[b.cat] || themeOf(b).icon);

// ---------- 혜택 줄 만들기 ----------
// 같은 카드·같은 가맹점·같은 분류·같은 서비스 묶음의 혜택은 한 줄로 합쳐요.
// 예: KB 나라사랑 PX 5%/10%/20%(금액 구간별) → "PX 5~20%"
// 서비스 묶음(grp)이 다르면 나눠요. 예: IBK 카카오T "현역병 우대 50% 연 1회"와 "All in One 10%"는 다른 혜택이에요.
// (단 "1구간·2구간"처럼 실적 구간만 다른 건 합쳐요.)
const merchKey = m => norm(String(m||"").replace(/\s*\(.*?\)/g,""));
const grpKey = g => String(g||"").replace(/\s*\d+\s*구간/,"").trim();
function groupBenefits(list){
  const map=new Map();
  for(const b of list){
    const k=b.card+"|"+b.cat+"|"+merchKey(b.merch)+"|"+grpKey(b.grp)+"|"+(NOT_CALC.has(b.typ)?b.typ:"");
    if(!map.has(k)) map.set(k,[]); map.get(k).push(b); }
  return [...map.values()];
}
// 지금 이 혜택을 받을 수 있는 상태인지 (실적·기간). 못 받으면 짧은 이유.
function stateOf(b){
  const d=today();
  if(b.until && iso(d)>b.until) return {ok:false, why:"기간 끝남"};
  if(b.from && iso(d)<b.from) return {ok:false, why:"기간 전"};
  const [ok,why]=checkPerf(b,d);
  if(ok) return {ok:true};
  if(/다른 구간/.test(why)) return {ok:false, why:"", higher:true};   // 실적이 더 높아 위 구간 혜택을 받는 경우
  if(/급여이체/.test(why)) return {ok:false, why:"급여이체 필요"};
  if(/현역병/.test(why)) return {ok:false, why:"현역병만"};
  // 실적 부족: "실적 부족"만 쓰지 않고 기준과 지난달 값을 같이 (2026-11 사용자 의견 "얼마나 채워야 쓸 수 있는지").
  //   예: "실적 10만↑부터 · 지난달 4만". 지난달 실적을 아직 안 넣었으면 "지난달 입력 전".
  //   "○원 더 쓰세요"는 쓰지 않아요 (CLAUDE.md "소비를 부추기지 않아요") — 기준과 지금 값만 나란히 적어요
  const m=String(b.perf||"").match(/(\d+)만원 이상/);
  if(!m) return {ok:false, why:"실적 부족", perf:true};
  const have=perfFor(b.card,d), before=typeof lastBadge==="function" && lastBadge(b.card)==="입력 전";
  return {ok:false, perf:true, why:`실적 ${m[1]}만↑부터 · 지난달 ${before?"입력 전":man(have)}`};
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
// 데이터에 실적 조건이 아직 "확인필요"(SH-21)인 줄은 다른 스티커와 같은 말 "실적 조건 확인 필요"로 (2026-11 통일성 점검: "확인필요"·"확인 필요" 두 가지가 보였어요)
const perfShort = p => { const m=String(p).match(/(\d+)만원 이상/); if(m) return `실적 ${m[1]}만↑`;
  return /^확인\s*필요$/.test(String(p).trim()) ? "실적 조건 확인 필요" : String(p).replace(/\(.*?\)/,"").trim(); };
// 가맹점 이름을 짧게: "스타벅스, 이디야, 메가커피 …" → "스타벅스·이디야 외 5곳", "커피전문점 업종" → "커피전문점 전체"
// theme(선택): 테마로 검색했을 때 그 테마와 상관없는 가맹점은 이름에서 빼요.
//   예) IBK "PC방 업종, NOL(야놀자), 쏘카" 혜택을 "여행"으로 찾으면 "PC방 전체"가 아니라 "NOL·쏘카"로 보여줘요.
//   PC방은 THEME_BY_MERCH 기준으로 "문화·여가"라서요. 줄을 누르면 원래 가맹점 목록이 다 나와요.
function targetOf(b, theme){
  if(b.all) return String(b.merch||"모든 가맹점").replace(/\s*\(.*?\)/g,"").trim();   // "국내 전 가맹점", "국내 온라인 가맹점"
  let items=String(b.merch||"").replace(/\s*\(.*?\)/g,"").split(",").map(s=>s.trim()).filter(Boolean)
    .map(s=>/업종/.test(s) ? s.replace(/\s*업종.*/,"")+" 전체" : s);
  if(theme){
    const other=s=>THEME_BY_MERCH.some(([re,id])=>re.test(s) && id!==theme.id);
    const keep=items.filter(s=>!other(s)); if(keep.length) items=keep;
  }
  // 업종 전체가 들어 있으면 그 업종을 앞에 둬요 ("커피전문점 전체"). 다른 가맹점이 더 있으면 "외 N곳"을 붙여요.
  // (예전에는 업종만 보여줬는데, "PC방 업종, NOL, 쏘카"처럼 다른 가게가 섞인 혜택에서 NOL·쏘카가 안 보였어요)
  const whole=items.find(s=>/ 전체$/.test(s));
  if(whole){ const rest=items.length-1; return rest ? `${whole} 외 ${rest}곳` : whole; }
  if(items.length<=2) return items.join("·");
  return items.slice(0,2).join("·")+` 외 ${items.length-2}곳`;
}
// 혜택 크기 대충 비교 (2만원 결제 기준). 정렬과 "실적 채우면 더 큰 구간" 판단에 써요.
const benefitSize = b => NOT_CALC.has(b.typ) ? 0 : b.rate ? Math.min(Math.max(20000,b.min||0)*b.rate, b.per_max||Infinity) : (b.fixed||0);
// 한 줄(그룹) = 아이콘 · 가맹점 · 큰 숫자 · 태그 3개. 누르면 원래 설명.
function benefitRow(vs, cardPerf, theme){
  const live=vs.filter(b=>stateOf(b).ok), show=live.length?live:vs.filter(b=>!stateOf(b).higher);
  const use=show.length?show:vs, b=use[0], st=live.length?{ok:true}:stateOf(b);
  // 실적을 더 채우면 받는 "더 큰" 구간만 (예: 지난달 30만원↑이면 더 큰 혜택). 더 작은 혜택을 "이면"으로 보여주지 않아요.
  const nowMax=Math.max(0,...live.map(benefitSize));
  const better = live.length ? vs.filter(x=>stateOf(x).perf && benefitSize(x)>nowMax) : [];
  let tags=tagsOf(use, cardPerf);
  // 실적 때문에 못 받으면 앞의 태그("실적 10만↑부터 · 지난달 4만")가 기준을 말하니, 같은 "실적 ○만↑" 태그는 빼요
  if(!st.ok && st.perf) tags=tags.filter(x=>!/^실적 \d+만↑$/.test(x.t));
  if(!st.ok && st.why) tags.unshift({t:st.why, off:true});
  if(better.length) tags.push({t:`${perfShort(better[0].perf)}이면 ${valueText(better)}`});
  const full=[...new Set(vs.map(x=>[x.merch, x.pay, x.etc, x.check?("확인 필요: "+x.check):"", x.stack].filter(Boolean).join(" · ")))];
  return `<details class="brow${st.ok?"":" off"}"><summary>
    <span class="bi" aria-hidden="true">${iconOf(b)}</span>
    <span class="bt"><b>${esc(targetOf(b, theme))}</b><span class="tags">${tags.slice(0,4).map(x=>`<i class="${x.off?"off":x.warn?"warn":x.app?"app":""}">${esc(x.t)}</i>`).join("")}</span></span>
    <span class="bv">${esc(valueText(use))}</span></summary>
    <div class="bfull">${full.map(x=>`<p>${esc(x)}</p>`).join("")}</div></details>`;
}

// ---------- 카드 테마 ----------
// 점수 = Σ(혜택 크기) × (그 테마가 얼마나 드문지)
//  - 혜택 크기: 할인율(%) 또는 정액(1,000원 ≈ 5%), 최대 30. 금액 계산이 안 되는 혜택(수수료 면제 등)은 3.
//  - 드문 정도: 거의 모든 카드에 있는 테마(통신·구독 등)는 낮게, 일부 카드만 주는 테마(군 복지·여행)는 높게.
//    그래서 "이 카드만의 특징"이 테마로 떠요. (검색에서 쓰는 TF-IDF와 같은 생각)
function themeRaw(c){
  const groups=groupBenefits(DATA.benefits.filter(b=>b.card===c.name));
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
// 카드 묶음이 테마를 직접 말하는 경우는 그 테마를 맨 앞에 (나라사랑카드 → 군 복지)
const THEME_HINTS = [[c=>c.group==="나라사랑","군 복지"]];
function cardThemes(c){
  const list=[...themeRaw(c)].map(([t,v])=>[t, v*themeIdf(t)]).sort((a,b)=>b[1]-a[1]);
  for(const [test,id] of THEME_HINTS){ const i=list.findIndex(([t])=>t.id===id); if(test(c) && i>0) list.unshift([list.splice(i,1)[0][0], Infinity]); }
  if(!list.length) return [];
  const top=list[0][1];
  return list.filter(([,v],i)=>i===0 || (i<2 && (top===Infinity || v>=top*0.5))).map(([t])=>t);
}
// 카드 전체에 공통인 실적 조건 (가장 많은 혜택이 쓰는 것). 줄마다 반복하지 않으려고요.
function cardPerfOf(c){
  const cnt={}; DATA.benefits.filter(b=>b.card===c.name).forEach(b=>{ const p=String(b.perf||"없음"); cnt[p]=(cnt[p]||0)+1; });
  const best=Object.entries(cnt).sort((a,b)=>b[1]-a[1])[0];
  return best && /\d+만원 이상/.test(best[0]) ? best[0] : null;
}

// ---------- 화면: 내 카드 (예전 "이번 달 현황"과 합쳤어요) ----------
// 카드마다: 테마 · 이번 달 실적 막대 · 남은 통합한도 · 지난달 실적(고치기) · 혜택 보기
// 카드가 몇 장만 돼도 목록이 너무 길어져서, 평소에는 카드 한 장 = 한 줄로 접어 둬요.
//   접힌 줄: 카드 색 · 이름 · 체크/신용 · 이번 달 실적 한 마디 · 얇은 실적 막대 (+ 지난달 실적 부족이면 경고)
//   줄을 누르면 펼쳐서 나머지(테마·통합한도·지난달 실적 고치기·혜택 모두 보기)를 보여줘요.
// 카드 수와 상관없이 처음엔 모두 접어 둬요. (예전엔 2장 이하면 펼쳐 뒀는데,
// 나라사랑카드처럼 1~2장만 쓰는 사람이 많아서 "안 접힌다"고 느꼈어요)
// open: "혜택 모두 보기"를 연 카드, exp: 사용자가 직접 펼친(true) 카드
const MC = {open:new Set(), exp:new Map()};
function renderMyCards(){
  const el=$("mycards"); if(!el) return;
  const mine=myCards(), d=today();
  el.innerHTML = mine.map(c=>{
    const th=cardThemes(c), perf=cardPerfOf(c);
    const have=S.last[c.name]||0, need=perf?+perf.match(/(\d+)만원/)[1]*10000:0;
    // 지난달 실적을 아직 안 넣었으면 카드마다 똑같이 "입력 전" (2026-11 "똑같이 안 넣었는데 IBK만 0원이라고 나와요").
    //   예전엔 카드 전체 실적 조건(cardPerfOf: 가장 많은 혜택이 쓰는 조건)이 있을 때만 경고해서, 실적 조건 없는 혜택이 더 많은
    //   IBK는 경고 없이 "실적 0원 / 8만원"이 나왔어요. 이제 실적 구간이 하나라도 있는 카드면 입력 전을 똑같이 보여줘요
    const th0 = perfThresholds(c.name)[0];
    const before = lastBadge(c.name)==="입력 전" && th0!=null;
    //   "부족"도 같은 기준으로: 지난달 실적이 가장 낮은 실적 구간보다 적으면 (2026-11 실적을 0원으로 넣었는데 IBK만 "실적 0원 / 8만원"으로 나왔어요.
    //   카드 전체 실적 조건(perf)만 봐서, 실적 조건 없는 혜택이 더 많은 IBK는 부족 경고가 안 떴어요)
    const lack = before || (th0!=null && have<th0) || (perf && have<need);
    // 이번 달 실적 막대 하나 (기록 기준 추정이라 "약"). 지난달 실적은 부족할 때만 한 줄.
    const ps=perfStatus(c.name,d);
    const perfLine = (ps ? `<div class="pbar" aria-hidden="true"><i style="width:${Math.min(100,ps.spend/(ps.next||ps.max)*100)}%;background:${c.color}"></i></div>
      <span>${ps.done ? `이번 달 실적 ✓ 다 채웠어요 (약 ${man(ps.spend)})` : `이번 달 실적 약 ${man(ps.spend)} / ${man(ps.next)} · <b>${man(ps.gap)} 남음</b>`}</span>` : `<span>실적 조건 없는 카드예요 · 이번 달 기록 ${man(monthSpend(c.name,d))}</span>`)
      + (lack ? warnTag(before?"지난달 실적 입력 전":"지난달 실적 부족", "지난달 실적이 기준보다 낮아서 이번 달에 못 받는 혜택이 있어요. 실제 실적이 더 많다면 아래에서 고쳐 주세요.") : "");
    let poolLine="";
    if(c.pool){ const lim=poolLimit(c.pool,have), used=usedOf("pool",c.pool,"month",d)[0];
      poolLine = lim ? `<span>이번 달 남은 혜택 한도 <b>${won(Math.max(lim-used,0))}원</b> / ${won(lim)}원</span>` : ""; }
    // 입력 전이면 위 노란 스티커(warnTag "지난달 실적 입력 전")와 같은 말이라 금액 옆 표시는 빼요 (2026-11 통일성 점검: 경고 모양 두 가지)
    const lastRow = `<div class="lastrow" data-lastrow="${esc(c.name)}">지난달 실적 <b>${won(have)}원</b>
        ${before ? "" : `<span class="badge ${lastConfirmed(c.name)?"ok":"est"}">${lastBadge(c.name)}</span>`}
        <button type="button" class="link" data-editlast="${esc(c.name)}">고치기</button></div>`;
    const groups=groupBenefits(DATA.benefits.filter(b=>b.card===c.name));
    // 테마 순서대로 줄 정렬: 카드의 대표 테마 먼저, "기타"는 맨 뒤
    const order=t=>{ if(t===THEME_ETC) return 99; const i=th.indexOf(t); return i<0 ? 10+THEMES.indexOf(t) : i; };
    groups.sort((a,b)=>order(themeOf(a[0]))-order(themeOf(b[0])));
    const note = c.note ? `<p class="bnote">${esc(c.note)}</p>` : "";
    // 접힌 줄에 보여줄 이번 달 실적 한 마디 + 얇은 막대
    const short = ps ? (ps.done ? "실적 ✓" : `실적 ${man(ps.spend)} / ${man(ps.next)}`) : "실적 조건 없음";
    const bar = ps ? `<span class="mcbar" aria-hidden="true"><i style="width:${Math.min(100,ps.spend/(ps.next||ps.max)*100)}%;background:${c.color}"></i></span>` : "";
    // 지난달 실적이 모자라면 접힌 줄에서도 경고. 아직 안 넣은 거면 "입력 전"이라고 (부족한 게 아닐 수 있어서)
    // 카드 줄을 누르면 접힌 상자가 아니라 화면 전체 창(뒤로가기로 닫혀요)이에요 (2026-11 사용자 의견, main.js PAGE_SEL "details.mcpage").
    //   열렸는지는 MC.exp에 기억해서, 창 안에서 실적을 고쳐 다시 그려도 창이 그대로 열려 있어요
    const ex = MC.exp.get(c.name)===true;
    const head = `<summary class="mch">
        <span class="mcsw" style="background:${c.color}"></span><b>${esc(c.short)}</b><span class="mck">${esc(c.kind||"")}</span>
        <span class="mcst">${lack?`<em class="warnc">⚠ ${before?"지난달 실적 입력 전":"지난달 실적 부족"}</em>`:esc(short)}</span><span class="mcarr" aria-hidden="true">›</span>
        ${bar}</summary>`;
    // 카드 줄을 왼쪽으로 밀면(스와이프) 뒤에 숨어 있던 빨간 "빼기" 버튼이 보여요 (bindSwipeRemove)
    const del = `<button type="button" class="mcdel" data-mcdel="${esc(c.name)}" aria-label="${esc(c.short)} 카드를 내 카드에서 빼기">빼기</button>`;
    return `<div class="mcwrap">${del}<article class="mc fold"><details class="mcpage" data-key="mc:${esc(c.name)}" data-mcname="${esc(c.name)}"${ex?" open":""}>${head}
      <div class="mcbody">
      <div class="themes">${th.length?th.map(t=>`<span class="theme">${esc(t.id)}</span>`).join(""):`<span class="theme">기타</span>`}</div>
      <div class="mcs">${perfLine}${poolLine}</div>
      ${lastRow}
      ${typeof perfTiersHtml==="function" ? perfTiersHtml(c.name, have, ps ? ps.spend : null) : ""}
      <h3 class="rsh">혜택 ${groups.length}개</h3>
      <div class="bens">${groups.map(g=>benefitRow(g, perf)).join("")}${note}</div>
      </div></details></article></div>`;
  }).join("") || `<p class="empty">아직 고른 카드가 없어요. 설정에서 카드를 골라 주세요.</p>`;
  // 창이 열리고 닫히는 걸 기억 (뒤로가기로 닫혀도 toggle이 와요)
  el.querySelectorAll("details.mcpage").forEach(d=>d.addEventListener("toggle", ()=>MC.exp.set(d.dataset.mcname, d.open)));
  bindLastEdit(el);
  bindSwipeRemove(el);
  // 빠른 검색 칩: 내 카드들의 테마 (많이 나오는 순서). 누르면 금액 없이 혜택 모아 보기
  const cnt=new Map(); mine.forEach(c=>cardThemes(c).forEach(t=>cnt.set(t,(cnt.get(t)||0)+1)));
  const chips=[...cnt.entries()].sort((a,b)=>b[1]-a[1]).map(([t])=>t).filter(t=>t.id!=="전 가맹점");
  //   (2026-11 "버튼들이 양옆으로 돌아가요, 한 화면에서 움직이는 게 없었으면"): 옆으로 미는 줄 대신 한 줄에 들어가는 만큼만
  //   보여주고, 못 들어간 분야는 맨 끝 "더 보기" 버튼 → 모든 분야가 한눈에 보이는 창 (chipFit, bsAllOpen)
  const bc=$("bschips");
  if(bc){ const pick=id=>{ $("q").value=id; syncClr(); hint(""); run(id,false); };
    bc.innerHTML=chips.map(t=>`<button type="button" class="ibchip" data-bs="${esc(t.id)}">${ico(t.ico)}${esc(t.id)}</button>`).join("")
      +`<button type="button" class="ibchip bsmore" id="bsMore">${ico("list")}더 보기</button>`;
    bc.querySelectorAll("[data-bs]").forEach(b=>b.onclick=()=>pick(b.dataset.bs));
    $("bsMore").onclick=()=>bsAllOpen(chips, pick);
    chipFit(bc, $("bsMore")); }
}
// 한 줄 버튼 줄 맞추기: 줄(row)에 다 안 들어가는 버튼은 숨기고, more(있으면)는 늘 맨 끝에 보이게. 다 들어가면 more를 숨겨요
//   줄이 아직 안 보일 때(숨은 탭)는 폭이 0이라 못 재요 → ResizeObserver가 보일 때(폭이 생길 때) 다시 맞춰요
function chipFit(row, more){
  if(!row) return;
  const fit=()=>{
    const btns=[...row.children].filter(b=>b!==more);
    btns.forEach(b=>b.hidden=false); if(more) more.hidden=true;
    const W=row.clientWidth; if(!W) return;
    const over=()=>{ const last=[...row.children].filter(b=>!b.hidden).pop(); return last && last.offsetLeft+last.offsetWidth > W+1; };
    if(!over()) return;
    if(more) more.hidden=false;
    for(let i=btns.length-1; i>=0 && over(); i--) btns[i].hidden=true;
  };
  fit();
  if(typeof ResizeObserver!=="undefined" && !row.__fitObs){ let w=row.clientWidth; row.__fitObs=new ResizeObserver(()=>{ if(row.clientWidth!==w){ w=row.clientWidth; row.__fit(); } }); row.__fitObs.observe(row); }
  row.__fit=fit;
}
// 모든 분야 창 (더 보기)
function bsAllOpen(chips, pick){
  let d=$("bsdlg");
  if(!d){ d=document.createElement("dialog"); d.id="bsdlg"; d.className="bsdlg sheet"; document.body.appendChild(d);   // 바텀시트 (util.js sheetHead)
    d.addEventListener("click", e=>{ if(e.target===d) d.close(); }); }
  d.setAttribute("aria-label","분야 모두 보기");
  // 제목 없이 손잡이만: "더 보기"를 눌러 연 분야 목록이라 "어떤 분야예요?"는 당연한 말이에요 (2026-11 사용자 의견)
  d.innerHTML=`${sheetHead("")}<div class="bsgrid">${chips.map(t=>`<button type="button" data-bsall="${esc(t.id)}">${ico(t.ico)}<span>${esc(t.id)}</span></button>`).join("")}</div>
    <div class="sfoot"><button type="button" id="bsdlgClose">닫기</button></div>`;
  d.querySelectorAll("[data-bsall]").forEach(b=>b.onclick=()=>{ d.close(); pick(b.dataset.bsall); });
  $("bsdlgClose").onclick=()=>d.close();
  if(!d.open) d.showModal();
}
// ---------- 카드 줄 밀어서 빼기 ----------
// 휴대폰 앱에서 흔한 방식이에요: 카드 줄을 왼쪽으로 밀면 오른쪽에 빨간 "빼기" 버튼이 나오고, 그걸 눌러야 빠져요.
// (밀기만 해서 바로 빠지면 스크롤하다 실수로 뺄 수 있어서, 버튼을 한 번 더 누르게 했어요)
// - 위아래로 움직이는 건 화면 스크롤로 두고(touch-action: pan-y), 옆으로 더 많이 움직일 때만 밀기로 봐요.
// - 민 뒤에 손을 떼면 손가락이 닿았던 버튼(펼치기 등)이 눌리지 않게 click을 한 번 막아요.
// - 한 번에 한 줄만 열려 있어요. 다른 곳을 누르면 닫혀요.
// - 키보드로 Tab을 눌러 "빼기" 버튼에 오면 줄이 열려서 버튼이 보여요 (손가락 없이도 쓸 수 있게).
// 카드를 빼도 결제 기록·지난달 실적은 지우지 않아요. 설정 > 카드 고르기에서 다시 넣으면 그대로 이어져요.
const SWIPE_W = 84;   // 열렸을 때 카드 줄이 왼쪽으로 밀리는 거리(px) = 빼기 버튼 너비
function bindSwipeRemove(root){
  const closeAll=except=>root.querySelectorAll(".mcwrap.open").forEach(w=>{ if(w!==except){ w.classList.remove("open"); w.querySelector(".mc").style.transform=""; } });
  root.querySelectorAll(".mcwrap").forEach(w=>{
    const card=w.querySelector(".mc"), del=w.querySelector(".mcdel");
    let x0=0, y0=0, dx=0, base=0, mode=null, pid=null, swipedAt=0;   // swipedAt: 마지막으로 밀기를 끝낸 시각   // mode: null(아직 모름) · "x"(옆으로 밀기) · "y"(스크롤)
    card.addEventListener("pointerdown",e=>{
      if(e.pointerType==="mouse" && e.button!==0) return;
      // 입력칸·고르기 상자 안에서 시작한 건 밀기로 안 봐요 (글자 고르기·값 바꾸기 방해 안 하게)
      if(e.target.closest("input,select,textarea")) return;
      x0=e.clientX; y0=e.clientY; dx=0; mode=null; pid=e.pointerId;
      base = w.classList.contains("open") ? -SWIPE_W : 0;
    });
    card.addEventListener("pointermove",e=>{
      if(e.pointerId!==pid) return;
      const mx=e.clientX-x0, my=e.clientY-y0;
      if(!mode){ if(Math.abs(mx)<8 && Math.abs(my)<8) return; mode = Math.abs(mx)>Math.abs(my) ? "x" : "y";
        if(mode==="x"){ closeAll(w); card.classList.add("drag"); w.classList.add("moving"); try{ card.setPointerCapture(pid); }catch(err){} } }
      if(mode!=="x") return;
      dx=mx; e.preventDefault();
      card.style.transform=`translateX(${Math.min(0,Math.max(-SWIPE_W*1.3, base+dx))}px)`;
    });
    const end=e=>{
      if(e.pointerId!==pid) return; pid=null;
      if(mode!=="x") return;
      card.classList.remove("drag"); w.classList.remove("moving");
      // 절반 넘게 밀었으면 열고, 아니면 닫아요
      const open = base+dx < -SWIPE_W/2;
      w.classList.toggle("open",open); card.style.transform = open ? `translateX(${-SWIPE_W}px)` : "";
      swipedAt=Date.now(); mode=null;
    };
    card.addEventListener("pointerup",end);
    card.addEventListener("pointercancel",end);
    // 민 직후 바로 따라오는 click은 무시해요 (펼치기 버튼이 같이 눌리지 않게).
    // 열린 줄은 카드 부분을 누르면 닫기만 해요 (펼치기는 다시 눌렀을 때)
    card.addEventListener("click",ev=>{
      if(Date.now()-swipedAt<400){ ev.stopPropagation(); ev.preventDefault(); return; }
      if(w.classList.contains("open")){ ev.stopPropagation(); ev.preventDefault(); closeAll(); }
    },true);
    del.addEventListener("focus",()=>{ closeAll(w); w.classList.add("open"); card.style.transform=`translateX(${-SWIPE_W}px)`; });
    del.addEventListener("blur",()=>{ setTimeout(()=>{ if(!w.contains(document.activeElement)){ w.classList.remove("open"); card.style.transform=""; } },0); });
    del.onclick=()=>removeMyCard(del.dataset.mcdel);
  });
  // 카드 목록 바깥을 누르면 열린 줄을 닫아요 (한 번만 걸어 두면 돼요)
  if(!root.dataset.swipeOutside){ root.dataset.swipeOutside="1";
    document.addEventListener("pointerdown",e=>{ if(!e.target.closest(".mcwrap.open")) root.querySelectorAll(".mcwrap.open").forEach(w=>{ w.classList.remove("open"); w.querySelector(".mc").style.transform=""; }); }); }
}
// 내 카드에서 한 장 빼기. 마지막 한 장은 못 빼요
// (myCards()는 고른 카드가 0장이면 나라사랑카드를 대신 보여줘서, 빼도 다른 카드가 생긴 것처럼 보여요)
function removeMyCard(name){
  const mine=myCards().map(c=>c.name);
  if(!mine.includes(name)) return;
  const c=CARDS.find(x=>x.name===name)||{};
  if(mine.length<=1){ hint("카드가 한 장은 있어야 해요. 다른 카드로 바꾸려면 설정 > 카드 고르기에서 바꿔 주세요.",true); renderMyCards(); return; }
  S.myCards=mine.filter(n=>n!==name);
  MC.open.delete(name); MC.exp.delete(name);
  changed();   // 저장 + 추천·가계부 화면 다시 그리기
  hint(`${c.short||name} 카드를 내 카드에서 뺐어요. 결제 기록은 그대로 있고, 설정 > 카드 고르기에서 다시 넣을 수 있어요.`);
}

// "고치기": 그 자리에서 지난달 실적 입력칸으로 바꾸기
function bindLastEdit(root){
  root.querySelectorAll("[data-editlast]").forEach(b=>b.onclick=()=>{
    const card=b.dataset.editlast, row=b.closest(".lastrow");
    row.innerHTML=`지난달 실적 <input type="number" inputmode="numeric" min="0" step="1000" value="${S.last[card]||0}" aria-label="지난달 실적">원
      <button type="button" class="link" data-savelast>저장</button>`;
    const inp=row.querySelector("input"); inp.focus(); inp.select();
    const done=()=>{ setLast(card, inp.value, "user"); changed(); hint(`${(CARDS.find(c=>c.name===card)||{}).short} 지난달 실적을 저장했어요.`); };
    row.querySelector("[data-savelast]").onclick=done;
    inp.onkeydown=e=>{ if(e.key==="Enter") done(); };
  });
}

// ---------- 혜택 찾기 (금액 없이 물어볼 때) ----------
// "카페" → 내 카드들의 커피 혜택, "스타벅스" → 스타벅스 + 커피전문점 업종 혜택, "여행" → 여행 테마 전체
function searchBenefits(q){
  const qn=norm(q); if(!qn) return null;
  const mine=new Set(myCards().map(c=>c.name));
  let list, label, cat=null;
  const theme = THEMES.find(t=>norm(t.id)===qn) || (DATA.categories[qn] ? null : THEMES.find(t=>t.id.split("·").some(x=>norm(x)===qn)));
  if(theme && theme.id!=="전 가맹점"){ list=DATA.benefits.filter(b=>!b.all && themeOf(b)===theme); label=theme.id; }
  else {
    const f=findBenefits(q);
    if(!f.list && !f.known) return {label:q, cards:[], unknown:true, anywhere:anywhere(mine,inferCat(q))};
    list=[...(f.list||[]), ...(f.branded||[])]; label=f.label||q; cat=inferCat(q);
  }
  list=list.filter(b=>mine.has(b.card) && !b.all);
  const by=new Map(); for(const b of list){ if(!by.has(b.card)) by.set(b.card,[]); by.get(b.card).push(b); }
  // 지금 받을 수 있는 혜택이 있는 카드 먼저, 그다음 혜택이 큰 순서 (2만원 결제 기준으로 대충 비교)
  const cards=[...by.entries()].map(([name,vs])=>({c:CARDS.find(x=>x.name===name), groups:groupBenefits(vs), live:vs.some(b=>stateOf(b).ok), s:Math.max(...vs.map(benefitSize))}))
    .filter(x=>x.groups.length).sort((a,b)=>(b.live-a.live)||(b.s-a.s));
  return {label, cards, theme:!!theme && theme.id!=="전 가맹점", themeObj: theme && theme.id!=="전 가맹점" ? theme : null, anywhere:anywhere(mine,cat)};
}
// 어디서나 받는 기본 혜택 (전 가맹점 1% 등)은 카드마다 반복하지 않고 아래에 한 줄로
function anywhere(mine, cat){
  return [...mine].flatMap(n=>universalFor(n,cat)).filter(b=>stateOf(b).ok && !NOT_CALC.has(b.typ));
}
// 검색 결과 본문 (카드별 혜택 줄 + 어디서나 받는 혜택). 추천 화면의 "혜택 조건 모두 보기"에도 같이 써요.
function searchHTML(r){
  const any = r.anywhere.length ? `<div class="bany">💳 어디서나: ${r.anywhere.map(b=>`${esc((CARDS.find(c=>c.name===b.card)||{}).short)} ${valueText([b])}`).join(" · ")}</div>` : "";
  if(r.unknown || !r.cards.length) return {html:any, n:0};
  return {n:r.cards.length, html: r.cards.map(x=>{ const perf=cardPerfOf(x.c);
      return `<div class="bscard${x.live?"":" off"}"><div class="mch"><span class="mcsw" style="background:${x.c.color}"></span><b>${esc(x.c.short)}</b></div>${x.groups.map(g=>benefitRow(g,perf,r.themeObj)).join("")}</div>`; }).join("")+any};
}
// 금액 없이 물어봤을 때 "카드 추천" 결과 자리에 보여줘요. 금액 버튼을 누르면 바로 계산 추천으로 넘어가요.
// 🎖️ 이번 달 PX 남은 혜택 한 줄 (2026-11): "하나 5,000원 · IBK 3회·1만원 · KB 2회·2,000원 · 신한 오늘 1회"
//   장병이 가장 자주 쓰는 곳이라, 계산대 앞에서 "이번 달 어느 카드 혜택이 남았지?"를 한눈에 보게 했어요.
//   카드마다 평소 PX 결제(건당 최소 금액이 없거나 가장 낮은 줄)를 기준으로, 지금 실적·날짜로 받을 수 있는 줄만 봐요.
//   남은 횟수(오늘·이번 달)와 남은 금액(혜택 줄 월 한도·통합한도 중 작은 것, 5만원 이상이면 사실상 넉넉해서 생략)을 적어요.
//   "더 쓰세요"가 아니라 "쓸 일이 있으면 어느 카드가 남았는지"만 알려줘요. 계산은 calc.js의 usedOf·countIds 그대로예요
function pxLeftParts(d){
  d=d||today();
  const out=[];
  for(const c of myCards()){
    const lines=DATA.benefits.filter(b=>b.card===c.name && b.cat==="PX" && !NOT_CALC.has(b.typ) && checkPerf(b,d)[0] && checkDate(b,d));
    if(!lines.length) continue;
    const minOf=b=>b.min||0, low=Math.min(...lines.map(minOf));
    const cand=lines.filter(b=>minOf(b)===low);
    // 같은 구간에 줄이 여럿이면(신한 평소 20% + 10일 50%) 오늘 쓸 수 있는 것 중 할인율이 큰 줄
    const b=cand.sort((x,y)=>(y.rate||0)-(x.rate||0))[0];
    const sal=salaryAt(b), bits=[];
    let out0=false, endWord="이번 달 끝";
    for(const [period,f,word] of [["day","day_cnt","오늘 "],["month","mon_cnt",""]]){
      let lim=b[f]; if(sal && b[f+"_sal"]!=null) lim=b[f+"_sal"];
      if(!lim || lim>=9999) continue;
      const used=b.cnt_ids ? countIds(b.cnt_ids,period,d) : usedOf("id",b.id,period,d)[1], left=Math.max(0,lim-used);
      if(!left){ out0=true; if(period==="day") endWord="오늘 끝"; }
      bits.push(`${word}${left}회`); break;   // 하루 횟수가 있으면 그것만 (더 자주 걸려서)
    }
    // 남은 금액: 월 한도·통합한도와 하루 한도(하나 PX 일 5천원, 2026-11 상품설명서) 중 가장 작은 것.
    //   하루 한도가 가장 작으면 "오늘 5,000원"처럼 앞에 "오늘"을 붙여요
    const money=[];
    if(b.mon_lim) money.push({left:b.mon_lim-usedOf("id",b.id,"month",d)[0], day:false});
    if(b.pool){ const lim=poolLimit(b.pool, perfFor(b.card,d)); if(lim) money.push({left:lim-usedOf("pool",b.pool,"month",d)[0], day:false}); }
    if(b.day_lim) money.push({left:b.day_lim-usedOf("id",b.id,"day",d)[0], day:true});
    const mm=money.length ? money.reduce((a,c)=>c.left<a.left?c:a) : null;
    const m=mm ? Math.max(0, mm.left) : Infinity;
    if(m<50000) bits.push(`${mm.day?"오늘 ":""}${won(m)}원`);
    if(m<=0){ out0=true; endWord = mm.day ? "오늘 끝" : "이번 달 끝"; }
    if(bits.length) out.push({card:c, text: out0 ? endWord : bits.join("·"), done:out0});
  }
  return out;
}
function pxLeftHtml(d){
  const p=pxLeftParts(d); if(!p.length) return "";
  return `<p class="pxleft">PX 남은 혜택 · ${p.map(x=>`<span class="${x.done?"done":""}">${esc(x.card.short.replace(/ ?나라사랑/,""))} ${esc(x.text)}</span>`).join(" · ")}</p>`;
}
function renderSearch(q, el){
  el=el||$("result");
  if(!q){ el.innerHTML=""; return null; }
  const r=searchBenefits(q), body=searchHTML(r);
  // 가게·업종 이름이면 금액 버튼 (테마 묶음 "여행"·"쇼핑"은 가게가 여러 곳이라 금액 계산 대신 목록만)
  const amts = !r.theme && !r.unknown ? `<div class="amtq"><span>얼마 쓰세요?</span>
      <div class="chips">${[5000,10000,20000,50000].map(a=>`<button type="button" data-amt="${a}">${man(a)}</button>`).join("")}</div></div>` : "";
  // 카드 추천 탭(#result)에선 혜택 목록을 "새 창"(rsfold)에 넣어서 한 화면에 맞춰요 (2026-11 "한 화면에서 움직이는 게 없었으면")
  const inReco = el.id==="result";
  const wrap=(title, html)=> inReco ? `<details class="rsfold" data-key="rs-search"><summary><b>${title}</b></summary>${html}</details>` : html;
  // 카드마다 한 줄 미리 보기 (카드 이름 · 받을 수 있는 혜택 하나 · 외 ○개). 전체 조건은 "모두 보기" 창에서
  const preview = !inReco || !body.n ? "" : `<div class="bsprev">${r.cards.map(x=>{
      const g=x.groups.find(vs=>vs.some(b=>stateOf(b).ok)) || x.groups[0], b=g[0];
      const what=String(b.merch||"").replace(/\s*\(.*?\)/g,"").split(/[,·]/)[0].trim();
      return `<div class="${x.live?"":"off"}"><span class="mcsw" style="background:${x.c.color}"></span><b>${esc(x.c.short)}</b><span>${esc(what)} ${esc(valueText(g))}</span>${x.groups.length>1?`<small>외 ${x.groups.length-1}개</small>`:""}</div>`; }).join("")}</div>`;
  if(!body.n){
    el.innerHTML=`<p class="bshead">"${esc(q)}"에서 내 카드로 받는 전용 혜택은 없어요</p>${body.html?wrap("혜택 보기", body.html):""}${amts}`;
  } else {
    el.innerHTML=`<p class="bshead"><b>${esc(r.label)}</b> 혜택 · 내 카드 ${body.n}장</p>${preview}${amts}${wrap(`${esc(r.label)} 혜택 모두 보기`, (r.label==="PX"?pxLeftHtml():"")+body.html)}
`;
  }
  el.querySelectorAll("[data-amt]").forEach(b=>b.onclick=()=>{ const t=`${r.label} ${b.dataset.amt}원`; $("q").value=t; syncClr(); hint(""); run(t,false); });
  return r;
}
