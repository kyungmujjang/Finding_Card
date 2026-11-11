/* =====================================================================
 * 맞후임 — 이번 달 받을 수 있는 혜택 (plan.js)
 * ---------------------------------------------------------------------
 * "카드가 사람을 사용한다"는 방향의 기능이에요. 가계부 탭 맨 위와 가계부 달력에 쓰여요.
 *
 *   - planEvents(달)   : 달력에 표시할 날 (매월 10일 PX 50%, 국군의날·현충일, 캐시백 입금일, 혜택 끝나는 날)
 *   - planList(날짜)   : 안 쓰면 사라지는 월·분기·연 단위 혜택과 남은 횟수
 *   - renderBookBenefits(달) : 카드 추천 탭의 "이번 달 챙길 혜택" 상자 (book.js renderAll이 불러요)
 *     예전엔 따로 "이번 달 혜택" 탭이었는데, 탭이 너무 많아서 2026-11 카드 추천 탭으로 옮겼어요. 3줄만 보이고 나머지는 접어 둬요
 *
 * 문구 원칙: 소비를 부추기지 않아요. "지금 사세요"가 아니라 "어차피 살 거라면 이때·이 카드로".
 * 푸시 알림은 넣지 않았어요 (서버가 필요해서 보류). 앱을 열었을 때만 보여줘요.
 * ===================================================================== */

let planMonth=null;     // 달력에 보이는 달 "YYYY-MM" (null이면 이번 달)
let planDay=null;       // 달력에서 누른 날 "YYYY-MM-DD"
let planOpen=false;     // 카드 추천 탭의 "이번 달 챙길 혜택"을 펼쳐 뒀는지 (저장 안 해요)
const PLAN_SMALL_LIMIT=10000;   // "월 ○원까지" 혜택 중 목록에 넣을 최대 한도
const PLAN_END_DAYS=90;         // "곧 끝나는 혜택"에 넣을 기간 (오늘부터 며칠 안)

// ---------- 혜택 하나의 남은 양 ----------
// 이 혜택을 지금(d 기준) 받을 수 있는 사람인지: 가진 카드, 실적·급여·신분 조건, 기간
function planEligible(b, d){
  if(!myCards().some(c=>c.name===b.card)) return false;
  if(NOT_CALC.has(b.typ) || isEventItem(b)) return false;   // 금액 계산이 없거나 품목 조건(행사상품 등)이 있는 혜택은 제외
  if(b.until && iso(d)>b.until) return false;
  if(b.from && iso(d)<b.from) return false;
  return checkPerf(b,d)[0];
}
// 남은 횟수·금액. period: "month" | "quarter" | "year"
function planRemaining(b, d){
  const sal=salaryAt(b);
  for(const [period,f] of [["month","mon_cnt"],["quarter","q_cnt"],["year","yr_cnt"]]){
    let lim=b[f]; if(sal && b[f+"_sal"]!=null) lim=b[f+"_sal"];
    if(!lim || lim>=9999) continue;
    const used = b.cnt_ids ? countIds(b.cnt_ids,period,d) : usedOf("id",b.id,period,d)[1];
    return {period, lim, left:Math.max(0,lim-used)};
  }
  // 횟수 대신 "월 ○원까지"인 혜택은 한도가 작은 것(1만원 이하)만 목록에 넣어요.
  // PX처럼 월 5만~10만원 한도는 "깜빡하면 사라지는 혜택"이라기보다 평소 결제에 자연히 쓰이니까요.
  if(b.mon_lim && b.mon_lim<=PLAN_SMALL_LIMIT){
    const used=usedOf("id",b.id,"month",d)[0];
    return {period:"month", amount:true, lim:b.mon_lim, left:Math.max(0,b.mon_lim-used)};
  }
  return null;                             // 하루 단위나 통합한도만 있는 혜택은 목록에 안 넣어요
}
// 남은 혜택으로 "실제로 받을 만한" 금액
//   - 정액 혜택(예: 올리브영 3,000원)은 그 금액 그대로
//   - 정률 혜택은 2만원(또는 최소 결제금액) 결제를 가정해 계산하고 1회 최대 금액으로 자르기
//     → "최대 5만원"처럼 비현실적인 숫자 대신 평소 결제에서 받을 법한 금액으로 순서를 매겨요
function planPerUse(b){
  if(b.fixed) return b.fixed;
  if(!b.rate) return 0;
  const base=Math.max(b.min||0, 20000);
  return Math.floor(Math.min(b.per_max||Infinity, b.rate*base, b.mon_lim||Infinity));
}
function planMaxValue(b, r){
  if(r.amount) return Math.min(r.left, planPerUse(b)*3 || r.left);   // 금액 한도형은 평소 2~3번 쓸 만큼
  let v=planPerUse(b) * r.left;
  // 통합한도(pool)를 쓰는 혜택은 그 한도에 남은 금액을 넘을 수 없어요 (예: IBK PX 3만원 미만 월 1만원)
  if(b.pool){ const d=today(); v=Math.min(v, Math.max(0, poolLimit(b.pool, perfFor(b.card,d)) - usedOf("pool",b.pool,"month",d)[0])); }
  return v;
}
// 최근 60일 가계부에 이 혜택의 분류가 나온 적이 있으면 위로 (평소에 실제로 가는 곳)
function planUsual(b){
  const from=new Date(today()); from.setDate(from.getDate()-60); const f=iso(from);
  return S.usage.some(u=>u.date>=f && (u.cat===b.cat || String(b.merch).includes(u.place)));
}
// 화면용 이름: "신한 · 올리브영 3,000원"
function planName(b){
  const card=(CARDS.find(c=>c.name===b.card)||{short:b.card}).short;
  const merch=String(b.merch).replace(/\(.*?\)/g,"").split(/,\s*/).slice(0,3).join(", ").trim();
  const amt = b.fixed ? `${won(b.fixed)}원` : b.rate ? pct(b.rate) : "";
  return `${card} · ${merch} ${amt}`.trim();
}
// 조건 한 줄: "3천원 이상 결제 · 마이태그 필요"
function planCond(b){
  const c=[];
  if(b.min) c.push(`${man(b.min)} 이상 결제`);
  if(b.per_max && !b.fixed) c.push(`1회 최대 ${won(b.per_max)}원`);
  if(b.pay) c.push(String(b.pay).split(/[,(]/)[0].trim());
  return c.join(" · ");
}

// ---------- 남은 혜택 목록 만들기 ----------
function planList(d){
  const seen=new Set(), month=[], longer=[];
  let blockedByPerf=0;
  for(const b of DATA.benefits){
    if(!myCards().some(c=>c.name===b.card)) continue;
    const r0=planRemaining(b,d); if(!r0) continue;
    // 실적 조건 때문에 못 받는 혜택은 따로 세기 (지난달 실적이 확정 전이면 알려주려고)
    if(!planEligible(b,d)){ if(/만원 이상/.test(String(b.perf||"")) && !checkPerf(b,d)[0] && !lastConfirmed(b.card)) blockedByPerf++; continue; }
    // 횟수를 같이 쓰는 묶음(cnt_ids)은 한 줄로 (예: IBK PX 3만원 이상 3개 구간)
    const key = b.cnt_ids ? b.cnt_ids.join("|") : b.id;
    if(seen.has(key)) continue; seen.add(key);
    if(r0.left<=0) continue;
    const item={b, r:r0, value:planMaxValue(b,r0), usual:planUsual(b)};
    (r0.period==="month" ? month : longer).push(item);
  }
  // 정렬: 평소 가는 곳 먼저 → 정액 혜택(잊기 쉬운 쿠폰성) → 받을 만한 금액 큰 순
  const byValue=(a,c)=> (c.usual-a.usual) || ((c.b.fixed?1:0)-(a.b.fixed?1:0)) || (c.value-a.value);
  return {month:month.sort(byValue), longer:longer.sort(byValue), blockedByPerf};
}

// ---------- 달력에 표시할 날 ----------
// 돌려주는 값: { "2026-10-10": [{icon, text}], ... }
function planEvents(ym){
  const [y,m]=ym.split("-").map(Number), dim=new Date(y,m,0).getDate(), ev={};
  // cell:false 인 일정은 그날 보기에만 나오고 달력 칸 아이콘엔 안 그려요 (예: 🚫 휴가통제·훈련은 칸에 빗금이 있어서)
  const add=(day,icon,text,cell)=>{ (ev[day]=ev[day]||[]).push(cell===false?{icon,text,cell}:{icon,text}); };
  // ① 특정 날짜 혜택: 매월 10일, 국군의날·현충일 (b.date에 "외"가 없는 것만)
  for(const b of DATA.benefits){
    const t=String(b.date||"");
    if(!t || /외|주말|평일/.test(t)) continue;
    for(let dd=1; dd<=dim; dd++){
      const day=new Date(y,m-1,dd);
      if(checkDate(b,day) && planEligible(b,day)) add(iso(day),"🎯",planName(b));
    }
  }
  // ② 캐시백·환급 입금 예정일 (가계부 기록에서)
  const byDay={};
  S.usage.forEach(u=>breakdown(entryParts(u),u.date).cash.forEach(c=>{
    if(c.eta && c.eta.startsWith(ym)){ const k=c.eta+"|"+u.card; byDay[k]=(byDay[k]||0)+c.value; }
  }));
  // 지난 날은 "입금", 오늘은 "오늘 입금", 앞으로는 "입금 예정" (기록 목록 ui.js entryStatus와 같은 말)
  const tday=iso(today());
  Object.entries(byDay).forEach(([k,v])=>{ const [day,card]=k.split("|"); add(day,"💰",`${payName(card)} ${day<tday?"입금":day===tday?"오늘 입금":"입금 예정"} ${won(v)}원`); });
  // ③ 혜택이 끝나는 날 (가진 카드만, 같은 날 끝나는 건 묶어서)
  const ends={};
  DATA.benefits.forEach(b=>{ if(b.until && b.until.startsWith(ym) && myCards().some(c=>c.name===b.card)) (ends[b.until]=ends[b.until]||[]).push(b); });
  Object.entries(ends).forEach(([day,list])=>add(day,"⏳",`혜택 ${list.length}개 끝나는 날`));
  // ④ 진급 예정일 🎖️ · 전역일 🎉 (service.js, 입대일을 넣은 경우만)
  //    service.js는 plan.js보다 늦게 불러와서, 있는지 확인하고 써요 (정답 테스트는 service.js를 안 읽어요)
  if(typeof serviceEvents==="function") serviceEvents(ym).forEach(e=>add(e.day,e.icon,e.text,e.cell));
  // ⑤ 📱 통신비 자동납부 날 (book.js autopayEvents, 설정에 넣은 경우만)
  if(typeof autopayEvents==="function") autopayEvents(ym).forEach(e=>add(e.day,e.icon,e.text));
  return ev;
}

// ---------- "이번 달 혜택" 탭: 이번 달 받을 수 있는 혜택 ----------
// ym: 보여줄 달. 탭에서는 항상 이번 달을 넘겨요 (지난 달은 이미 지나간 혜택이라 안 보여줘요).
function renderBookBenefits(ym){
  const box=$("bk-benefits"), d=today();
  if(ym!==ymOf(d)){ box.hidden=true; return; }
  const L=planList(d);
  // ① 다가오는 날 (오늘 포함, 이번 달 안에서 3개)
  const ev=planEvents(ym);
  const soon=Object.keys(ev).filter(k=>k>=iso(d)).sort().flatMap(k=>ev[k].filter(e=>e.icon!=="💰").map(e=>({...e,day:k}))).slice(0,3);
  // ② 남은 혜택 한 줄
  const row=x=>{
    const r=x.r, per=r.period==="month"?"이번 달":r.period==="quarter"?"이번 분기":"올해";
    const left = r.amount ? `${per} ${won(r.left)}원 남음` : `${per} ${r.left}/${r.lim}회 남음`;
    const cond=planCond(x.b);
    return `<div class="pl"><div><b>${esc(planName(x.b))}</b><small>${esc(left)}${cond?` · ${esc(cond)}`:""}</small></div>${x.value?`<span>약 ${won(x.value)}원</span>`:""}</div>`;
  };
  const all=[...L.month, ...L.longer];
  const top=all.slice(0,3), more=all.slice(3);
  // ③ 곧 끝나는 혜택 (PLAN_END_DAYS일 안)
  const lim=new Date(d); lim.setDate(lim.getDate()+PLAN_END_DAYS); const limS=iso(lim); let endN=0, endDay=null;
  DATA.benefits.forEach(b=>{ if(b.until && b.until>=iso(d) && b.until<=limS && planEligible(b,d)){ endN++; if(!endDay||b.until<endDay) endDay=b.until; } });
  // 기본은 접어 둬요 (카드 추천 탭이 길어지지 않게). 펼친 상태는 앱이 켜져 있는 동안 기억해요 (planOpen)
  const cnt=soon.length+all.length;
  box.innerHTML=`<details class="bbfold" data-key="bb-plan"${planOpen?" open":""}>
    <summary class="bbh"><b>이번 달 챙길 혜택${cnt?` <em>${cnt}</em>`:""}</b></summary>
    ${soon.length?`<div class="bbsoon">${soon.map(e=>`<div>${e.icon} <b>${md(e.day)}</b> ${esc(e.text)}</div>`).join("")}</div>`:""}
    <div class="plist">${top.length?top.map(row).join(""):`<p class="empty">이번 달에 남은 횟수 제한 혜택이 없어요.</p>`}</div>
    ${more.length?`<details><summary>${more.length}개 더 보기</summary><div class="plist">${more.map(row).join("")}</div></details>`:""}
    ${endN?`<p class="bbend">⏳ ${md(endDay)}부터 혜택 ${endN}개가 차례로 끝나요.</p>`:""}
    ${L.blockedByPerf?warnTag(`실적 확인 전 · ${L.blockedByPerf}개 빠짐`, `지난달 실적이 확인 전이라 빠진 혜택이 ${L.blockedByPerf}개 있어요. 아래 "내 카드"에서 지난달 실적을 고쳐 주세요.`):""}</details>`;
  box.querySelector("details").ontoggle=e=>{ planOpen=e.target.open; };
  box.hidden=false;
}
