// 어떤 카드 낼까 — 혜택 계산
// 혜택 하나(b)와 금액, 날짜를 받아 받을 수 있는 금액을 계산해요. 한도·횟수·전월실적·날짜 조건을 여기서 따져요.

// ---------- 혜택 계산 ----------
function inPeriod(date, period, d){
  const x=iso(d);
  if(period==="day") return date===x;
  if(period==="month") return date.slice(0,7)===x.slice(0,7);
  if(period==="quarter") return date.slice(0,4)===x.slice(0,4) && Math.floor((+date.slice(5,7)-1)/3)===Math.floor((+x.slice(5,7)-1)/3);
  return date.slice(0,4)===x.slice(0,4);
}
function usedOf(key,val,period,d){
  let sum=0,cnt=0;
  for(const u of S.usage){ if(!inPeriod(u.date,period,d)) continue;
    for(const it of (u.items||[])){
      // 통합한도는 혜택 정보(BMAP)에서 pool·pool2를 다시 확인해요.
      // 그래야 혜택 하나가 두 개의 한도(영역별 + 카드 전체)를 같이 쓸 때도 정확해요.
      const hit = key==="pool" ? (it.pool===val || (BMAP[it.id] && (BMAP[it.id].pool===val || BMAP[it.id].pool2===val))) : it[key]===val;
      if(hit){ sum+=it.value; cnt++; } } }
  return [sum,cnt];
}
// ---------- 사용자 조건 (예: "KB Pay로 결제", "하나페이 앱 설치", "하나은행 결제계좌"여야 받는 혜택) ----------
// 카드를 실물로 내거나 다른 앱(삼성페이 등)으로 내면 못 받아요.
// 사용자가 설정에서 켜야 계산에 넣어요. (기본값: 꺼짐 → 받을지 모르는 혜택을 1위로 올리지 않기)
//   re      : 혜택의 pay 문구에서 이 조건을 찾는 규칙
//   tag     : 혜택 줄에 붙는 짧은 태그        need : 경고 한 줄
//   gain    : "○○하면 N원 더" 안내 앞부분    btn  : 그 자리에서 켜는 버튼
//   setting : 설정 화면 체크박스 문구
const PAY_APPS = [
  {id:"kbpay", name:"KB Pay", re:/KB\s*Pay/i, tag:"KB Pay 결제 시", need:"KB Pay로 결제해야 받아요",
   gain:"KB Pay로 결제하면", btn:"KB Pay 써요", setting:"KB Pay로 결제해요 (KB Pay 전용 혜택도 계산)"},
  {id:"hanapay", name:"하나페이", re:/하나페이 앱 설치/, tag:"하나페이 앱 설치 시", need:"하나페이 앱이 설치돼 있어야 받아요",
   gain:"하나페이 앱을 설치해 두면", btn:"하나페이 앱 있어요", setting:"하나페이(하나Pay) 앱을 설치했어요 (CLUB SK 생활 할인이 2배)"},
  {id:"hanabank", name:"하나은행 결제계좌", re:/하나은행 결제계좌/, tag:"하나은행 결제계좌 시", need:"카드 대금을 하나은행 계좌에서 내야 받아요",
   gain:"카드 대금을 하나은행 계좌에서 내면", btn:"하나은행 계좌예요", setting:"하나카드 대금을 하나은행 계좌에서 내요 (CLUB SK 프리미엄 할인 10%)"},
  // 현대카드 하이브리드(Apple Pay Rewards)처럼 "Apple Pay로 결제"해야 받는 혜택.
  // 혜택 줄의 pay 문구가 정확히 "Apple Pay로 결제…"일 때만 잡아요. (알파벳카드P처럼 가맹점 목록에 Apple Pay가 들어 있는 건 조건이 아니라서 안 잡혀요)
  {id:"applepay", name:"Apple Pay", re:/Apple\s*Pay로 결제/i, tag:"Apple Pay 결제 시", need:"Apple Pay로 결제해야 받아요",
   gain:"Apple Pay로 결제하면", btn:"Apple Pay 써요", setting:"Apple Pay로 결제해요 (Apple Pay 전용 혜택도 계산)"},
  // 삼성카드: 삼성페이(삼성월렛)로 내야 받는 혜택 (예: 삼성 iD ONE 국내 오프라인 1%)
  {id:"samsungpay", name:"삼성페이", re:/삼성페이로 결제/, tag:"삼성페이 결제 시", need:"삼성페이(삼성월렛)로 결제해야 받아요",
   gain:"삼성페이로 결제하면", btn:"삼성페이 써요", setting:"삼성페이(삼성월렛)로 결제해요 (삼성페이 전용 혜택도 계산)"},
  // 토스페이로 결제해야 받는 혜택. (지금 팀 삼성 토스카드 데이터는 가맹점 이름 "토스페이"로 찾고 pay 조건은 안 써요.
  //  나중에 혜택 줄 pay에 "토스페이로 결제"를 적으면 설정에서 켰을 때만 계산돼요)
  {id:"tosspay", name:"토스페이", re:/토스페이로 결제/, tag:"토스페이 결제 시", need:"토스페이로 결제해야 받아요",
   gain:"토스페이로 결제하면", btn:"토스페이 써요", setting:"토스페이로 결제해요 (토스페이 전용 혜택도 계산)"},
  // 삼성 모니모페이카드: 모니모 앱의 모니모페이로 내야 받는 할인
  {id:"monimopay", name:"모니모페이", re:/모니모페이로 결제/, tag:"모니모페이 결제 시", need:"모니모 앱의 모니모페이로 결제해야 받아요",
   gain:"모니모페이로 결제하면", btn:"모니모페이 써요", setting:"모니모페이로 결제해요 (모니모페이카드 할인 계산)"},
];
function appOf(b){ const p=String(b.pay||""); return PAY_APPS.find(a=>a.re.test(p)) || null; }
function usesApp(id){ return !!(S.payApps && S.payApps[id]); }
// 내 카드 중에 이 결제 앱이 있어야 받는 혜택이 있는지 (설정 화면에 체크박스를 보여줄지)
function appsInMine(){ const mine=new Set(myCards().map(c=>c.name));
  return PAY_APPS.filter(a=>DATA.benefits.some(b=>mine.has(b.card) && appOf(b)===a)); }
// 모든 가맹점에 적용되는 기본 혜택 (예: KB ALL 국내 1%, YOU Wish KB Pay 10%)
// cat을 주면, 온라인으로만 결제하는 업종(배달앱·OTT 등)에서는 "오프라인 결제" 전용 기본 혜택을 빼요.
// 예: 노리2 "KB Pay 오프라인 결제 2%"는 배달의민족 앱 결제에는 안 들어가요.
const ONLINE_CATS = new Set(["배달","OTT","온라인쇼핑","앱스토어","콘텐츠","음악","멤버십","홈쇼핑"]);
const offlineOnly = b => { const t=String(b.merch||"")+" "+String(b.pay||""); return /오프라인/.test(t) && !/온·오프|온라인|또는 오프라인|오프라인 제외/.test(t); };
//   - online:true 인 기본 혜택(예: 애터미 온라인 1.7%)은 온라인 업종에서만
//   - 가맹점이 "국내…"로 시작하는 기본 혜택은 해외 결제에서 빼요 (해외는 해외 혜택으로 따로 계산)
//     단, "국내외 가맹점"(예: 현대 the Green 1.5%)은 해외도 포함이라 빼지 않아요. 그래서 "국내" 뒤에 "외"가 오면 제외해요.
function universalFor(cardName, cat){ return DATA.benefits.filter(b=>b.all && b.card===cardName
  && !(ONLINE_CATS.has(cat) && offlineOnly(b))
  && !(b.online && !ONLINE_CATS.has(cat))
  && !(cat==="해외" && /^국내(?!외)/.test(String(b.merch||"")))
  && !(b.ex_cats||[]).includes(cat)); }   // ex_cats: 기본 혜택에서 빠지는 분류 (예: 관리비·공과금)
// 같은 혜택의 "조건을 채우면 더 큰" 버전이 있고, 그 조건을 켜 둔 경우 (예: CLUB SK 하나페이 앱 10% vs 미설치 5%)
// → 작은 쪽은 목록·달력에서 빼요. KB Pay 추가적립처럼 "동시 적용"되는 건 대신하는 게 아니라서 그대로 둬요.
function supersededByApp(b){
  if(appOf(b)) return false;
  return DATA.benefits.some(x=>x!==b && x.card===b.card && x.cat===b.cat && x.merch===b.merch && !x.stack && appOf(x) && usesApp(appOf(x).id));
}
// 서비스팩을 골라 쓰는 카드에서 지금 고른 팩 (안 골랐으면 첫 번째 팩)
function packOf(cardName){
  const c=CARDS.find(x=>x.name===cardName); if(!c || !c.packs) return null;
  return (S.packs && S.packs[cardName]) || c.packs[0].id;
}
// 이 혜택이 지금 고른 서비스팩에서 나오는지.
// pack은 팩 id 하나("A") 또는 여러 개(["TO","TL"])예요.
//   여러 개인 경우: 삼성 iD SELECT처럼 "선택 1"과 "선택 2"를 따로 고르는 카드는
//   두 선택을 합친 조합(2×2=4개)을 팩으로 두고, 혜택마다 자기가 들어가는 조합을 모두 적어요.
//   그래서 화면에서는 지금처럼 팩 하나만 고르면 돼요.
function packOK(b){
  if(!b.pack) return true;
  const p=packOf(b.card);
  return Array.isArray(b.pack) ? b.pack.includes(p) : b.pack===p;
}
// 여러 혜택이 횟수를 같이 쓰는 경우 (예: IBK PX 3만원 이상 구간 전체 월 2회)
function countIds(ids, period, d){
  let cnt=0;
  for(const u of S.usage){ if(!inPeriod(u.date,period,d)) continue;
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
function checkPerf(b,d){
  const perf=String(b.perf||"없음");
  if(perf==="없음") return [true,""];
  if(perf.includes("현역병")){ const ok = salaryAt(b) || S.ibkSoldier!==false;
    return [ok, ok?"":"IBK 현역병 인정이 필요해요 (설정에서 바꿀 수 있어요)"]; }
  if(perf.includes("급여이체")){ const ok = salaryAt(b), banks=salaryBanks();
    return [ok, ok?"":banks.length?`군 급여를 ${banks.map(salaryBankLabel).join("·")}으로 받고 있어서 대상 아님`:"군 급여 받는 은행을 설정에서 넣어 주세요"]; }
  const m=perf.match(/(\d+)만원 이상/);
  if(m){ const need=+m[1]*10000, have=perfFor(b.card,d);
    // perf_below: 실적이 이 금액 이상이면 이 줄 대신 더 높은 구간(또는 다른 서비스)의 혜택을 받아요
    if(b.perf_below && have>=b.perf_below) return [false, `지난달 실적 ${man(b.perf_below)} 이상이라 다른 구간 혜택으로 받아요`];
    if(have>=need) return [true,""];
    if(b.perf_sal_free && salaryAt(b)) return [true,""];
    return [false, `지난달 실적 ${man(have)} (기준 ${man(need)})`]; }
  return [true, `실적조건 '${perf}' 확인 필요`];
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
  // 카드사마다 주말을 다르게 정해요 (삼성 iD SELECT ON은 금~일이 주말). 그래서 데이터에는 요일을 그대로 적어요.
  const W="일월화수목금토", wd=dayOfWeekSet(t);
  if(wd) return wd.has(W[d.getDay()]);
  const special = SPECIAL.includes(iso(d).slice(5));
  if(t.includes("10일")) return (d.getDate()===10) !== t.includes("외");
  if(t.includes("국군의날")) return special !== t.includes("외");
  return true;
}
const isEventItem = b => /행사|주요품목/.test(String(b.merch||""));
function calc(b, amount, d, ev){
  const r={b, value:0, why:"", notes:[]};
  if(isEventItem(b) && !ev){ r.why="행사상품일 때만"; r.event=true; return r; }
  // 서비스팩 카드: 고르지 않은 팩의 혜택은 계산하지 않아요
  if(!packOK(b)){ r.why="선택하지 않은 서비스팩"; return r; }
  const [ok,why]=checkPerf(b,d);
  if(!ok){ r.why=why; return r; }
  if(why) r.notes.push({t:why,warn:true});
  if(!checkDate(b,d)){ r.why = b.until && iso(d)>b.until ? `프로모션 기간 끝남 (${b.until})` : `오늘은 적용일 아님 (${b.date})`; return r; }
  if(b.min && amount<b.min){ r.why=`${man(b.min)} 이상 결제부터`; return r; }
  if(b.under && amount>=b.under){ r.why=`${man(b.under)} 미만만`; return r; }
  if(NOT_CALC.has(b.typ)){ r.why=`${b.typ} 혜택 (${String(b.etc||"").split(".")[0]})`; r.info=true; return r; }
  let v = b.rate ? amount*b.rate : (b.fixed||0);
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
  // 두 번째 통합한도 (예: 첵첵은 영역별 한도 + 카드 전체 한도를 함께 지켜야 해요)
  if(b.pool2){ const lim2=poolLimit(b.pool2,perfFor(b.card,d)), u=usedOf("pool",b.pool2,"month",d)[0]; caps.push({left:lim2-u, lim:lim2, used:u, period:"month", label:`${poolLabel(b.pool2)} ${won(lim2)}원`, pool:true}); }
  if(caps.length){ const m=caps.reduce((a,c)=>c.left<a.left?c:a);
    if(m.left<v) r.limit={kind:"lim", raw:Math.floor(v), lim:m.lim, used:m.used, period:m.period, label:m.label, pool:!!m.pool};
    v=Math.min(v,Math.max(m.left,0)); }
  r.value=Math.floor(v);
  if(r.value===0) r.why="이번 달 한도 다 씀";
  // 결제 앱을 안 쓰면 계산은 해 두되(아래 안내용) 받는 금액은 0원
  const app=appOf(b);
  if(app && !usesApp(app.id) && r.value>0){ r.potential=r.value; r.needApp=app; r.value=0; r.why=`${app.tag}만`; return r; }
  if(b.pay) r.notes.push({t:b.pay});
  if(b.check) r.notes.push({t:"확인 필요: "+b.check,warn:true});
  return r;
}
// 통합한도 이름을 사람이 읽는 말로: "하나_Basic" → "Basic 통합한도", "KP_LIFE" → "LIFE 통합한도"
function poolLabel(p){ return String(p).replace(/^[^_]+_/,"").replace(/_/g," ")+" 통합한도"; }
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
      const others = results.filter(r=>r.b.id!==s.b.id).map(r=>calc(r.b, amount-s.value, d, ev));
      const o = others.reduce((a,b)=>(!a||b.value>a.value)?b:a, null);
      const total = s.value + (o?o.value:0);
      if(total > combo.reduce((t,c)=>t+c.value,0)) combo = [s, ...(o&&o.value>0?[o]:[])];
    }
  }
  // 동시 적용 (예: IBK PX 기본할인 + 특별할인은 같은 결제에 둘 다)
  for(const s of results){
    if(s.value>0 && /동시 적용/.test(String(s.b.stack||""))){
      // nostack: 동시 적용이 안 되는 분류 (예: YOU Wish up KB Pay 10%는 통신·구독 할인과는 같이 안 돼요)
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
  const d=D(u.date), results=list.map(b=>calc(b,u.amount,d,u.cuEvent));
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
