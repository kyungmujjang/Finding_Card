// 맞후임 — 혜택 계산
// 혜택 하나(b)와 금액, 날짜를 받아 받을 수 있는 금액을 계산해요. 한도·횟수·전월실적·날짜 조건을 여기서 따져요.

// ---------- 혜택 계산 ----------
function inPeriod(date, period, d){
  const x=iso(d);
  if(period==="day") return date===x;
  if(period==="month") return date.slice(0,7)===x.slice(0,7);
  if(period==="quarter") return date.slice(0,4)===x.slice(0,4) && Math.floor((+date.slice(5,7)-1)/3)===Math.floor((+x.slice(5,7)-1)/3);
  return date.slice(0,4)===x.slice(0,4);
}
// 기간 비교를 빠르게: 기록마다 iso(d)를 다시 만들지 않고, 기간을 한 번만 글자로 바꿔 두고 비교해요 (2026-11 성능 점검:
//   기록 1천 건이면 usedOf·countIds가 한 번 기록할 때 수만 번 불려서 iso()가 가장 오래 걸렸어요). 결과는 inPeriod와 같아요
function periodTest(period, d){
  const x=iso(d);
  if(period==="day") return s=>s===x;
  if(period==="month"){ const m=x.slice(0,7); return s=>s.startsWith(m); }
  if(period==="quarter"){ const y=x.slice(0,4), q=Math.floor((+x.slice(5,7)-1)/3); return s=>s.startsWith(y) && Math.floor((+s.slice(5,7)-1)/3)===q; }
  const y=x.slice(0,4); return s=>s.startsWith(y);
}
// 기록을 달("YYYY-MM")별로 묶어 둔 목록 (2026-11 성능 점검).
//   usedOf·countIds는 "이번 달·이번 분기·올해 받은 혜택"만 보면 되는데, 예전엔 부를 때마다 모든 기록을 처음부터 훑었어요.
//   기록이 1천 건을 넘으면 기록 한 번에 수십만 번을 훑어서 폰에서 1초 가까이 멈췄어요. 그래서 그 기간의 달만 봐요.
//   S.usage가 다른 배열로 바뀌면(recalcAll·기록 지우기·불러오기) 처음부터 다시 묶고, 같은 배열에 뒤로 붙기만 하면(recalcAll이 하나씩 push) 붙은 것만 더해요.
//   ⚠ 기록의 날짜를 그 자리에서 고치고 recalcAll 없이 usedOf를 부르면 옛 달에 남아요 — 날짜를 고치면 꼭 changed()로 다시 계산해요 (지금 코드는 그렇게 해요)
let _uIdx = {arr:null, n:0, byMonth:new Map()};
function usageMonths(months){
  const a=S.usage;
  if(_uIdx.arr!==a || _uIdx.n>a.length) _uIdx={arr:a, n:0, byMonth:new Map()};
  for(; _uIdx.n<a.length; _uIdx.n++){ const u=a[_uIdx.n], k=String(u.date||"").slice(0,7);
    let l=_uIdx.byMonth.get(k); if(!l) _uIdx.byMonth.set(k, l=[]); l.push(u); }
  const out=[]; for(const m of months){ const l=_uIdx.byMonth.get(m); if(l) out.push(...l); }
  return out;
}
// 이 기간에 들어가는 달 목록 (day·month → 그달, quarter → 3달, 그 밖(year) → 12달)
function periodMonths(period, d){
  const y=d.getFullYear(), m=d.getMonth(), mm=k=>`${y}-${String(k+1).padStart(2,"0")}`;
  if(period==="day" || period==="month") return [mm(m)];
  if(period==="quarter"){ const q=Math.floor(m/3)*3; return [mm(q), mm(q+1), mm(q+2)]; }
  return Array.from({length:12}, (_,k)=>mm(k));
}
function usedOf(key,val,period,d){
  let sum=0,cnt=0; const inP=periodTest(period,d);
  for(const u of usageMonths(periodMonths(period,d))){ if(!inP(u.date)) continue;
    for(const it of (u.items||[])){
      // 통합한도는 혜택 정보(BMAP)에서 pool·pool2를 다시 확인해요.
      // 그래야 혜택 하나가 두 개의 한도(영역별 + 카드 전체)를 같이 쓸 때도 정확해요.
      const hit = key==="pool" ? (it.pool===val || (BMAP[it.id] && (BMAP[it.id].pool===val || BMAP[it.id].pool2===val))) : it[key]===val;
      if(hit){ sum+=it.value; cnt++; } } }
  return [sum,cnt];
}
// 모든 가맹점에 적용되는 기본 혜택 (혜택 줄의 all:true. 예: "국내 전 가맹점 1%")
// ※ 지금 나라사랑카드 4장에는 이런 혜택이 없어요. 카드 데이터 형식 기능이라 남겨 둬요 (나라사랑카드가 개편되면 쓸 수 있게).
// cat을 주면, 온라인으로만 결제하는 업종(배달앱·OTT 등)에서는 "오프라인 결제" 전용 기본 혜택을 빼요.
const ONLINE_CATS = new Set(["배달","OTT","온라인쇼핑","앱스토어","콘텐츠","음악","멤버십","홈쇼핑"]);
const offlineOnly = b => { const t=String(b.merch||"")+" "+String(b.pay||""); return /오프라인/.test(t) && !/온·오프|온라인|또는 오프라인|오프라인 제외/.test(t); };
//   - online:true 인 기본 혜택은 온라인 업종에서만
//   - 가맹점이 "국내…"로 시작하는 기본 혜택은 해외 결제에서 빼요 (해외는 해외 혜택으로 따로 계산)
//     단, "국내외 가맹점"은 해외도 포함이라 빼지 않아요. 그래서 "국내" 뒤에 "외"가 오면 제외해요.
function universalFor(cardName, cat){ return DATA.benefits.filter(b=>b.all && b.card===cardName
  && !(ONLINE_CATS.has(cat) && offlineOnly(b))
  && !(b.online && !ONLINE_CATS.has(cat))
  && !(cat==="해외" && /^국내(?!외)/.test(String(b.merch||"")))
  && !(b.ex_cats||[]).includes(cat)); }   // ex_cats: 기본 혜택에서 빠지는 분류 (예: 관리비·공과금)
// 여러 혜택이 횟수를 같이 쓰는 경우 (예: IBK PX 3만원 이상 구간 전체 월 2회)
function countIds(ids, period, d){
  let cnt=0; const inP=periodTest(period,d);
  for(const u of usageMonths(periodMonths(period,d))){ if(!inP(u.date)) continue;
    for(const it of (u.items||[])) if(ids.includes(it.id)) cnt++; }
  return cnt;
}
// 이 혜택의 카드로 군 급여를 받고 있는지
// 급여를 두 계좌로 나눠 받으면 두 은행 모두 "급여이체"로 봐요 (state.js salaryBanks)
function salaryAt(b){ const c=CARDS.find(x=>x.name===b.card); return !!c && salaryBanks().includes(c.bank); }
function poolLimit(pool, last){
  for(const [lo,hi,lim] of (DATA.pools[pool]||[])) if(last>=lo && (hi==null || last<hi)) return lim;
  return 0;
}
// 그 달의 '지난달 실적': 이번 달은 설정값, 지난 달들은 기록이 있으면 기록 합계, 없으면 설정값
function perfFor(card, d){
  const m=iso(d).slice(0,7);
  if(!d || m>=iso(today()).slice(0,7)) return S.last[card]||0;
  const h=S.lastByMonth && S.lastByMonth[m]; if(h && h[card]!=null) return h[card];   // 그 달에 실제로 쓰던 값
  const p=new Date(d.getFullYear(), d.getMonth()-1, 15), pm=iso(p).slice(0,7);
  const recs=S.usage.filter(u=>u.card===card && u.date.startsWith(pm) && u.counts!==false);
  return recs.length ? recs.reduce((t,u)=>t+u.amount,0) : (S.last[card]||0);
}
// 그날 현역 병사인지 (IBK "현역병" 조건 혜택에 써요)
//   예전엔 처음 화면·설정에 "IBK 현역병 인정" 체크칸을 두고 사용자가 직접 켰어요.
//   2026-11 사용자 의견("전역일 넣으면 현역인지 딱 알잖아")으로 체크칸을 없애고 입대일·전역일로 판단해요.
//     - 입대일을 모르면 현역병으로 봐요 (앱이 장병 전용이라, 예전 체크칸 기본값도 켜짐이었어요)
//     - 입대 전·전역 뒤·사회복무요원(계급 없음)이면 아니에요
//   결제 날짜(d) 기준이라, 전역 전에 쓴 기록은 전역 뒤에 다시 계산해도 혜택이 그대로 남아요.
function soldierAt(d){
  const i = typeof svcInfo==="function" ? svcInfo(d||today()) : null;
  if(!i) return {ok:true, why:""};
  if(i.before) return {ok:false, why:"입대 전이라 현역병 혜택 대상 아님"};
  if(i.done) return {ok:false, why:"전역해서 현역병 혜택 대상 아님"};
  if(!i.br.ranks) return {ok:false, why:"현역병만 받는 혜택"};
  return {ok:true, why:""};
}
function checkPerf(b,d){
  const perf=String(b.perf||"없음");
  if(perf==="없음") return [true,""];
  if(perf.includes("현역병")){ const s=soldierAt(d), ok = salaryAt(b) || s.ok;   // 병 급여이체자는 현역병으로 봐요
    return [ok, ok?"":s.why]; }
  if(perf.includes("급여이체")){ const ok = salaryAt(b), banks=salaryBanks();
    return [ok, ok?"":banks.length?`군 급여를 ${banks.map(salaryBankLabel).join("·")}으로 받고 있어서 대상 아님`:"군 급여 받는 은행을 설정에서 넣어 주세요"]; }
  const m=perf.match(/(\d+)만원 이상/);
  if(m){ const need=+m[1]*10000, have=perfFor(b.card,d);
    // perf_below: 실적이 이 금액 이상이면 이 줄 대신 더 높은 구간(또는 다른 서비스)의 혜택을 받아요
    if(b.perf_below && have>=b.perf_below) return [false, `지난달 실적 ${man(b.perf_below)} 이상이라 다른 구간 혜택으로 받아요`];
    if(have>=need) return [true,""];
    if(b.perf_sal_free && salaryAt(b)) return [true,""];
    return [false, `지난달 실적 ${man(have)} (기준 ${man(need)})`]; }
  // 데이터에 "확인필요"라고만 적힌 줄(SH-21)은 "실적조건 '확인필요' 확인 필요"로 겹쳐 보였어요 → 한 번만
  return [true, /^확인\s*필요$/.test(String(perf).trim()) ? "실적 조건 확인 필요" : `실적 조건 '${perf}' 확인 필요`];
}
// "월~목" → {월,화,수,목}, "금~일" → {금,토,일}, "수요일" → {수}, "토·일요일" → {토,일}. 요일 조건이 아니면 null
function dayOfWeekSet(t){
  const W="월화수목금토일";   // 월요일부터 (범위 계산용)
  let m=String(t).match(/^([월화수목금토일])\s*~\s*([월화수목금토일])(요일)?$/);
  if(m){ const a=W.indexOf(m[1]), b=W.indexOf(m[2]), s=new Set();
    for(let i=a;;i=(i+1)%7){ s.add(W[i]); if(i===b) break; } return s; }
  m=String(t).match(/^([월화수목금토일](?:[·,]\s*[월화수목금토일])*)\s*요일$/);
  if(m) return new Set(m[1].replace(/[·,\s]/g,"").split(""));
  return null;
}
function checkDate(b,d){
  if(b.until && iso(d)>b.until) return false;
  if(b.from && iso(d)<b.from) return false;
  const t=String(b.date||""); if(!t) return true;
  const weekend = d.getDay()===0 || d.getDay()===6;
  if(t==="주말") return weekend;     // 토·일
  if(t==="평일") return !weekend;    // 월~금
  // 요일 범위·목록: "월~목", "금~일", "수요일", "토·일요일"
  // 카드사마다 주말을 다르게 정할 수 있어서(금~일을 주말로 보는 카드도 있어요), 데이터에는 요일을 그대로 적어요.
  const W="일월화수목금토", wd=dayOfWeekSet(t);
  if(wd) return wd.has(W[d.getDay()]);
  const special = SPECIAL.includes(iso(d).slice(5));
  if(t.includes("10일")) return (d.getDate()===10) !== t.includes("외");
  if(t.includes("국군의날")) return special !== t.includes("외");
  return true;
}
const isEventItem = b => /행사|주요품목/.test(String(b.merch||""));
// qty: 몇 장인지 ("CGV 2장 3만원", recommend.js parseQty). 가격고정 혜택에만 써요. 모르면 1장
function calc(b, amount, d, ev, qty){
  const r={b, value:0, why:"", notes:[]};
  if(isEventItem(b) && !ev){ r.why="행사상품일 때만"; r.event=true; return r; }
  const [ok,why]=checkPerf(b,d);
  if(!ok){ r.why=why; return r; }
  if(why) r.notes.push({t:why,warn:true});
  if(!checkDate(b,d)){ r.why = b.until && iso(d)>b.until ? `프로모션 기간 끝남 (${b.until})` : `오늘은 적용일 아님 (${b.date})`; return r; }
  if(b.min && amount<b.min){ r.why=`${man(b.min)} 이상 결제부터`; return r; }
  if(b.under && amount>=b.under){ r.why=`${man(b.under)} 미만만`; return r; }
  // 가격고정("정가와 관계없이 6천원에 구매", 신한 CGV 2D 관람권)은 fixed가 할인액이 아니라 "내는 값"이에요.
  //   예전엔 금액 계산을 안 해서(NOT_CALC) 15,000원 영화에 9,000원 아끼는 카드를 0원으로 쳤어요 (2026-11).
  //   몇 장인지는 모르니 1장 기준(결제 금액 − 고정가)으로 계산하고, 그렇게 계산했다고 같이 알려줘요
  const fixedPrice = isPriceFixed(b);
  if(NOT_CALC.has(b.typ) && !fixedPrice){ r.why=`${b.typ} 혜택 (${firstSentence(b.etc)})`; r.info=true; return r; }
  //   (2026-11 사용자 테스트) "CGV 2장 3만원"이라고 말해도 1장 3만원으로 쳐서 24,000원을 아낀다고 나왔어요(실제 2장 × 9,000원 = 18,000원).
  //   이제 장수를 말하면 장당 값(결제 금액 ÷ 장수)으로 계산하고, 혜택은 max_qty장(CGV는 동반 1인 포함 2장)까지만 받아요
  const n = fixedPrice ? Math.max(1, Math.floor(qty)||1) : 1;
  let v = fixedPrice ? Math.min(n, b.max_qty||n) * Math.max(0, amount/n-b.fixed) : b.rate ? amount*b.rate : (b.fixed||0);
  if(fixedPrice){ r.qty=n;
    r.notes.push({t: n>1 ? `${won(b.fixed)}원에 사는 혜택이라 ${n}장(장당 ${won(Math.round(amount/n))}원)으로 계산했어요${b.max_qty && n>b.max_qty?` · ${b.max_qty}장까지만 받아요`:""}`
      : `${won(b.fixed)}원에 사는 혜택이라 1장 기준으로 계산했어요. 2장이면 "CGV 2장 3만원"처럼 말해 주세요`}); }
  if(b.per_max) v=Math.min(v,b.per_max);
  const sal=salaryAt(b);
  for(const [period,f,lab,when] of [["day","day_cnt","일","오늘"],["month","mon_cnt","월","이번 달"],["quarter","q_cnt","분기","이번 분기"],["year","yr_cnt","연","올해"]]){
    let lim=b[f]; if(sal && b[f+"_sal"]!=null) lim=b[f+"_sal"];
    if(lim){ const c = b.cnt_ids ? countIds(b.cnt_ids,period,d) : usedOf("id",b.id,period,d)[1];
      if(c>=lim){ r.why=`${when} 횟수(${lab} ${lim}회) 다 씀`;
        r.limit={kind:"cnt", raw:Math.floor(v), lim, used:c, period, label:`${lim}회`}; return r; } }
  }
  // 한도: 어떤 한도에 걸렸는지도 기억해 둬요 (r.limit). 화면에서 "왜 이 카드가 아닌지" 설명할 때 써요.
  //   raw : 한도가 없었다면 받을 금액, lim : 한도, used : 이미 받은 금액, period : 다시 채워지는 단위
  const caps=[];
  if(b.day_lim){ const u=usedOf("id",b.id,"day",d)[0]; caps.push({left:b.day_lim-u, lim:b.day_lim, used:u, period:"day", label:`하루 한도 ${won(b.day_lim)}원`}); }
  if(b.mon_lim){ const u=usedOf("id",b.id,"month",d)[0]; caps.push({left:b.mon_lim-u, lim:b.mon_lim, used:u, period:"month", label:`한도 ${won(b.mon_lim)}원`}); }
  if(b.pool){ const lim=poolLimit(b.pool,perfFor(b.card,d)), u=usedOf("pool",b.pool,"month",d)[0]; caps.push({left:lim-u, lim, used:u, period:"month", label:`${poolLabel(b.pool)} ${won(lim)}원`, pool:true});
    r.poolLeft=Math.max(lim-u,0); }
  // 두 번째 통합한도 (영역별 한도 + 카드 전체 한도를 함께 지켜야 하는 카드용. 지금 나라사랑카드 4장은 안 써요)
  if(b.pool2){ const lim2=poolLimit(b.pool2,perfFor(b.card,d)), u=usedOf("pool",b.pool2,"month",d)[0]; caps.push({left:lim2-u, lim:lim2, used:u, period:"month", label:`${poolLabel(b.pool2)} ${won(lim2)}원`, pool:true}); }
  if(caps.length){ const m=caps.reduce((a,c)=>c.left<a.left?c:a);
    if(m.left<v) r.limit={kind:"lim", raw:Math.floor(v), lim:m.lim, used:m.used, period:m.period, label:m.label, pool:!!m.pool};
    v=Math.min(v,Math.max(m.left,0)); }
  r.value=Math.floor(v);
  if(r.value===0) r.why="이번 달 한도 다 씀";
  if(b.pay) r.notes.push({t:b.pay});
  if(b.check) r.notes.push({t:"확인 필요: "+b.check,warn:true});
  return r;
}
// 통합한도 이름을 사람이 읽는 말로: "하나_Basic" → "Basic 통합한도", "KP_LIFE" → "LIFE 통합한도"
function poolLabel(p){ return String(p).replace(/^[^_]+_/,"").replace(/_/g," ")+" 혜택 한도"; }   // 화면에 보이는 이름 (예: "Life 혜택 한도 5,000원")
// 한도·횟수가 다시 생기는 날 (하루 → 내일, 월 → 다음 달 1일, 분기 → 다음 분기 첫날, 연 → 내년 1월 1일)
function resetDay(period, d){
  if(period==="day") return new Date(d.getFullYear(), d.getMonth(), d.getDate()+1, 12);
  if(period==="month") return new Date(d.getFullYear(), d.getMonth()+1, 1, 12);
  if(period==="quarter") return new Date(d.getFullYear(), Math.floor(d.getMonth()/3)*3+3, 1, 12);
  return new Date(d.getFullYear()+1, 0, 1, 12);
}
const PERIOD_WORD = {day:"오늘", month:"이번 달", quarter:"이번 분기", year:"올해"};
// 한 카드가 "한도·횟수 때문에" 덜 받는지: 그 카드에서 한도가 없었으면 가장 컸을 혜택과 그 사정
//   반환: {r(혜택 계산 결과), raw(원래 금액), now(지금 금액), ...r.limit} 또는 null
function limitedBy(rankItem){
  const xs=(rankItem.results||[]).filter(x=>x.limit && x.limit.raw>rankItem.total && x.limit.used>0);
  if(!xs.length) return null;
  const x=xs.reduce((a,b)=>b.limit.raw>a.limit.raw?b:a);
  return {...x.limit, r:x, now:rankItem.total};
}
function bestForCard(results, amount, d, ev){
  const best = results.reduce((a,b)=>b.value>a.value?b:a, results[0]);
  let combo = best.value>0?[best]:[];
  for(const s of results){
    if(s.value>0 && (s.b.typ==="즉시할인"||s.b.typ==="현장할인") && String(s.b.stack||"").includes("중복 가능")){
      const others = results.filter(r=>r.b.id!==s.b.id).map(r=>calc(r.b, amount-s.value, d, ev, s.qty));
      const o = others.reduce((a,b)=>(!a||b.value>a.value)?b:a, null);
      const total = s.value + (o?o.value:0);
      if(total > combo.reduce((t,c)=>t+c.value,0)) combo = [s, ...(o&&o.value>0?[o]:[])];
    }
  }
  // 동시 적용 (예: IBK PX 기본할인 + 특별할인은 같은 결제에 둘 다)
  for(const s of results){
    if(s.value>0 && /동시 적용/.test(String(s.b.stack||""))){
      // nostack: 동시 적용이 안 되는 분류 (데이터 형식 기능. 지금 나라사랑카드 4장은 안 써요)
      const o = results.filter(r=>r.b.id!==s.b.id && r.value>0 && !(s.b.nostack||[]).includes(r.b.cat)).reduce((a,b)=>(!a||b.value>a.value)?b:a, null);
      const total = s.value + (o?o.value:0);
      if(total > combo.reduce((t,c)=>t+c.value,0)) combo = [s, ...(o?[o]:[])];
    }
  }
  return combo;
}

// 기록을 날짜 순서대로 다시 계산 (설정·기록이 바뀔 때)
// 기록 한 건(u)을 카드(card)로 냈을 때 해당하는 혜택 줄 (가게 혜택 + 모든 가맹점 기본 혜택)
function benefitsFor(u, card){
  const f=findBenefits(u.place);
  const list=(f.list||DATA.benefits.filter(b=>b.cat===u.cat && genericOK(b))).filter(b=>b.card===card);
  return [...list, ...universalFor(card, u.cat).filter(b=>!list.includes(b))];   // 모든 가맹점 기본 혜택
}
function entryBenefits(u){
  if(u.card==="현금") return {items:[], value:0, counts:false};
  const list=benefitsFor(u, u.card);
  if(!list.length) return {items:[], value:0, counts:countsForPerf(u.card, list, u.cat, u.place)};
  const d=D(u.date), results=list.map(b=>calc(b,u.amount,d,u.cuEvent,u.qty));
  const combo=bestForCard(results,u.amount,d,u.cuEvent);
  return {items:combo.map(x=>({id:x.b.id,pool:x.b.pool||null,value:x.value})), value:combo.reduce((t,x)=>t+x.value,0),
    counts:countsForPerf(u.card, list, u.cat, u.place, combo)};   // 실적에 들어가는지 (실적 제외 업종·noperf 혜택)
}
function recalcAll(){
  // 기록이 바뀌었으니 기록으로 계산해 둔 값(기회비용 수요 score.js, 내 기록 예측 model.js)을 버려요.
  // (기록 개수가 같아도 금액·날짜를 고쳤을 수 있어서요)
  if(typeof _demandKey!=="undefined") _demandKey=""; if(typeof _mKey!=="undefined") _mKey="";
  const all=S.usage;
  const order=all.map((u,i)=>[u,i]).sort((a,b)=>a[0].date.localeCompare(b[0].date)||a[1]-b[1]).map(x=>x[0]);
  S.usage=[];
  try{
    for(const u of order){
      if(!u.catManual){ const c=inferCat(u.place); if(c!=="기타" || !u.cat) u.cat=c; }
      const r=entryBenefits(u); u.counts=r.counts;
      if(!u.manual){ u.items=r.items; u.value=r.value; }
      S.usage.push(u);
    }
  } finally { S.usage=all; }
}
