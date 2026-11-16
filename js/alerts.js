// 맞후임 — 짧은 경고 · 확인 · 팁
// 원칙(프로젝트 문서 "정보표시원칙_v1"): 상황이 생겼을 때만, 한 줄로, 한 화면에 경고 1개 + 팁 1개까지.
//   ⚠️ 경고: 이 결제에서 손해 볼 수 있음   ✓ 확인: 좋은 소식   💡 팁: 원래 쓸 돈을 어느 카드로 낼지
// 과소비를 부추기지 않아요. "더 쓰세요"가 아니라 "쓸 일이 있으면 이 카드로"만 말해요.

// 조사 붙이기: 받침 있으면 a, 없으면 b ("버스는", "신한으로"). 영문·숫자로 끝나면 읽는 소리로 대충 판단해요.
function josa(w, a, b){
  const s=String(w).trim(), ch=s[s.length-1]||"", code=ch.charCodeAt(0)-0xAC00;
  let jong;
  if(code>=0 && code<11172) jong=code%28;
  else jong = /[lmnr136780]$/i.test(ch) ? 1 : 0;   // L·M·N·R, 1·3·6·7·8·0 은 받침 소리
  if(a==="으로" && jong===8) return s+b;            // ㄹ 받침 + 로
  return s+(jong?a:b);
}

// ---------- 실적에서 빠지는 결제 ----------
// 카드별로 실적에 안 들어가는 분류(cat). 데이터에 근거가 있는 것만 적어요.
// 새 카드의 상품설명서에 "실적 제외" 항목이 있으면 여기에 추가해요.
// 카드별 규칙은 data/cards/의 각 카드 파일(perf_exclude)에 있고, data.js의 CARD_PERF_EXCLUDE로 들어와요.
//   cats : 실적에서 빠지는 분류   re : 사용처·가맹점 이름으로 판단하는 규칙 (문자열 → 여기서 정규식으로 바꿔요)
const PERF_EXCLUDE = Object.fromEntries(Object.entries(CARD_PERF_EXCLUDE).map(([name,e])=>
  [name, {cats:e.cats||[], re:e.re ? new RegExp(e.re,"i") : null, src:e.why||""}]));
// text: 사용처나 가맹점 이름 (re가 있는 카드만 써요)
function perfExcluded(cardName, cat, text){ const e=PERF_EXCLUDE[cardName];
  return !!(e && (e.cats.includes(cat) || (e.re && text && e.re.test(text)))); }

// ---------- 이번 달 실적 ----------
// 다음 달 혜택을 정하는 기준 금액들 (예: 나라사랑 "지난달 10만원 이상", 통합한도 구간)
function perfThresholds(cardName){
  const c=CARDS.find(x=>x.name===cardName); const set=new Set();
  DATA.benefits.filter(b=>b.card===cardName).forEach(b=>{
    const m=String(b.perf||"").match(/^(\d+)만원 이상/); if(m) set.add(+m[1]*10000); });
  if(c && c.pool) (DATA.pools[c.pool]||[]).forEach(([lo])=>{ if(lo>0) set.add(lo); });
  return [...set].sort((a,b)=>a-b);
}
// 지금 이번 달 실적(기록 기준 추정)과 다음 기준까지
function perfStatus(cardName, d){
  const th=perfThresholds(cardName); if(!th.length) return null;
  const spend=monthSpend(cardName, d||today());
  const next=th.find(t=>t>spend) ?? null;
  return {spend, th, next, gap: next!=null ? next-spend : 0, max: th[th.length-1], done: next==null};
}
// 이번 달에 기록이 있는지 (기록이 하나도 없으면 실적 팁을 띄우지 않아요. 기록을 안 했을 뿐일 수 있어서)
// 이번 달 결제를 처음부터 기록했는지 (2026-11 사용자 테스트): 11/12에 앱을 처음 쓴 사람은 11/1~11/11 결제가 기록에 없어서
//   "신한 실적 20만원까지 약 7만원"이 틀린 숫자예요(이미 넘었을 수도 있어요). 그 달엔 실적 팁(②③④)을 안 띄워요.
//   처음 쓴 날(onboardedAt 또는 가장 이른 기록)이 이번 달 1일 이전이면 처음부터 기록한 거예요.
//   설정에 "기록 전 금액"(S.base, 이번 달 앱 쓰기 전에 쓴 돈)을 넣은 카드는 처음부터 있는 걸로 봐요
function monthRecorded(card, d){
  const m=iso(d).slice(0,7);
  if((S.baseMonth===null || S.baseMonth===m) && (S.base||{})[card]>0) return true;
  const first=[S.onboardedAt, ...(S.usage||[]).map(u=>u.date)].filter(Boolean).sort()[0];
  return !first || first<=m+"-01";
}
function hasMonthData(d){ const m=iso(d).slice(0,7); return S.usage.some(u=>u.date.startsWith(m)) || Object.values(S.base||{}).some(v=>v>0); }

// ---------- 결제 결과: 경고 1줄 + 확인 1줄 ----------
function resultAlerts(res){
  const w=res.rank[0], c=w.card, out={warn:null, ok:null};
  const warns=[];
  // 1) 결제 방법 조건 ("자동이체만", "오프라인 매장만" 등)
  for(const x of w.combo){
    const p=String(x.b.pay||"");
    if(/만$/.test(p) && p.length<=16){ warns.push({tag:"결제 조건", t:p.replace(/만$/,"")+"만 혜택이 돼요"}); break; }
  }
  // 2) 실적 제외
  if(!w.counts) warns.push({tag:"실적 제외", t:`${josa(res.label,"은","는")} ${c.short} 실적에 안 들어가요`});
  // 3) 이번 결제로 한도가 끝남
  //   스티커에 "오늘 한도 끝"·"이번 달 한도 끝"처럼 언제까지인지 적어요. 예전엔 모두 "이번 결제로 한도 끝"이라
  //   신한 PX(하루 1번)처럼 내일 다시 생기는 한도도 이번 달이 끝난 것처럼 보였어요 (2026-11)
  //   앞에 "결제 후"를 붙여요: 그날 첫 결제에 "오늘 한도 끝"만 보이면 벌써 못 받는 줄 알았어요 (2026-11 사용 후기)
  if(res.limitEnd){ const L=res.limitEnd;
    warns.push(L.left>0
      // "결제 후 오늘 한도 거의 끝"처럼 언제인지 붙여요. 예전 "한도 거의 다 씀"만으론 매달 첫 PX에도 이번 달 한도가 끝나가는 줄 알았어요
      //   (2026-11 6개월 사용 후기: 하루 5천원 한도에 3,600원을 받아 뜬 거였어요)
      ? {tag:`결제 후 ${L.when} 한도 거의 끝`, t:`이번 결제 후 ${c.short} ${L.what} 혜택은 ${L.when} ${won(L.left)}원어치만 남아요${L.next?` · 다음엔 ${josa(L.next.short,"이","가")} 나아요`:""}`}
      : {tag:`결제 후 ${L.when} 한도 끝`, t:`이번 결제로 ${c.short} ${L.what} 혜택이 ${L.when} 끝나요 (${md(iso(L.reset))} 다시)${L.next?` · 다음엔 ${L.next.short}`:""}`}); }
  // 4) 조건 확인 필요
  //   받는 금액은 같고 "어떻게 받는지"만 확인할 일(IBK PX "할인 방식(현장·청구) 확인")은 결제 전에 알 필요가 없어서
  //   스티커로 띄우지 않고 [자세히] 안에만 적어요 (ui.js). 예전엔 PX를 칠 때마다 "⚠ 확인 필요"가 붙었어요 (2026-11 사용 후기 2)
  const chk=w.combo.find(x=>x.b.check && !checkPayoutOnly(x.b.check)); if(chk) warns.push({tag:"확인 필요", t:chk.b.check});
  // warn: 첫 번째 경고 글, warnTag: 스티커에 쓸 짧은 이름 (ui.js가 스티커로 보여주고 누르면 글이 펼쳐져요)
  out.warn=warns[0] ? warns[0].t : null; out.warnTag=warns[0] ? warns[0].tag : null;

  // ✓ 1) 이번 결제로 실적 기준을 넘음
  //   이번 달 중간에 앱을 처음 쓴 사람은 그 앞 결제가 기록에 없어서 "이번 결제로 달성"이 틀릴 수 있어요(이미 넘었을 수도 있어요).
  //   TIP의 실적 팁처럼 이번 달을 처음부터 기록한 카드만 띄워요 (monthRecorded, 2026-11 실사용 테스트: 11/16에 처음 켰는데
  //   해외 10만원을 치자 "이번 결제로 실적 10만원 달성"이 떴어요)
  if(w.counts && monthRecorded(c.name, res.d)){
    const st=perfStatus(c.name, res.d);
    if(st){ const after=st.spend+res.amount, hit=[...st.th].reverse().find(t=>st.spend<t && t<=after);
      if(hit) out.ok=`이번 결제로 ${c.short} 이번 달 실적 ${man(hit)} 달성 · 다음 달 혜택이 열려요`; }
  }
  // ✓ 2) 오늘만 있는 날짜 혜택
  if(!out.ok){ const x=w.combo.find(x=>x.b.date && !/외$/.test(x.b.date) && x.b.date!=="평일");
    if(x) out.ok=`오늘은 ${dateLabel(x.b.date)} 혜택일이에요`; }
  return out;
}
const dateLabel = t => String(t).replace(/\s*\(.*?\)/g,"").trim();

// ---------- 💡 팁: 중요도 계산 ----------
// 중요도(0~100) = 금액 점수 × 긴급도 × 확실도
//  - 금액 점수: 이 팁을 따르면 얻는(또는 지키는) 돈. 10배마다 25점 (100원 25 · 1천원 50 · 1만원 75 · 10만원 100)
//    금액은 log로 줄여요. 그래야 큰 금액 팁 하나가 늘 1등이 되지 않고, 오늘만 있는 혜택 같은 급한 팁도 올라와요.
//  - 긴급도 1.0~1.6: 오늘만(1.5), 월말이 가까울수록(마지막 10일 동안 1.0→1.6), 종료일이 가까울수록
//  - 확실도 0.6~1.0: 추정이 많이 들어갈수록 낮게 (예: 실적까지 70% 왔으면 0.85, 다 왔으면 1.0)
// 결과: 70점 이상 "중요", 45점 이상 "알아두기", 그 아래 "참고"
// 가정: 혜택 금액 추정은 그 업종에서 내가 평소 쓴 금액(최근 90일 중간값, 없으면 1만5천원) 기준이에요.
const TIP_LEVELS=[[70,"중요","hi"],[45,"알아두기","mid"],[0,"참고","lo"]];
function tipScore(impact, urgency, certainty){
  const money=Math.max(0,(Math.log10(Math.max(impact,1))-1)*25);
  return Math.max(0, Math.min(100, Math.round(money*urgency*certainty)));
}
const levelOf = s => TIP_LEVELS.find(([min])=>s>=min);
function daysLeftInMonth(d){ return new Date(d.getFullYear(), d.getMonth()+1, 0).getDate()-d.getDate()+1; }
const monthUrgency = d => 1 + Math.max(0, 10-daysLeftInMonth(d))/10*0.6;
// 이 업종에서 평소 한 번에 쓰는 금액 (최근 90일 중간값)
function typicalAmount(cat, d){
  const from=new Date(d); from.setDate(from.getDate()-90); const f=iso(from);
  const a=S.usage.filter(u=>u.cat===cat && u.date>=f).map(u=>u.amount).sort((x,y)=>x-y);
  return a.length ? a[Math.floor(a.length/2)] : 15000;
}
// 혜택 한 번 받을 때 대략 얼마인지
function oneUseValue(b, d){
  const amt=Math.max(typicalAmount(b.cat,d), b.min||0);
  let v = b.rate ? amt*b.rate : (b.fixed||0);
  if(b.per_max) v=Math.min(v,b.per_max);
  if(b.mon_lim) v=Math.min(v,b.mon_lim);
  return v;
}
// 이번 달 실적 t를 넘기면 다음 달에 더 받을 수 있는 금액 (추정)
//  = 통합한도가 오르는 만큼 + 그 실적이 조건인 혜택들(한 달 2번 쓴다고 가정)
//  × 평소 한도를 쓰는 비율(score.js poolUseRate, 기록이 없으면 0.6)
function thresholdValue(cardName, t, d){
  const c=CARDS.find(x=>x.name===cardName); let v=0;
  if(c && c.pool) v += Math.max(0, poolLimit(c.pool,t)-poolLimit(c.pool,t-1));
  const need=DATA.benefits.filter(b=>b.card===cardName && !b.pool && String(b.perf||"").startsWith(t/10000+"만원 이상"));
  for(const g of groupBenefits(need)) v += Math.min(Math.max(...g.map(b=>oneUseValue(b,d)))*2, g[0].mon_lim||Infinity);
  return v*poolUseRate(cardName,d);
}

// ---------- 💡 팁 목록 (중요도 순) ----------
// 각 팁: {k: 고유키, t: 한 줄 문구, why: 중요도 근거 한 줄, impact, score, level}
function tipsList(withHidden){
  const d=today(), mine=myCards(), T=[];
  // 입대 전엔 군마트(PX)를 못 써요 → PX 날짜 혜택 팁("오늘은 매월 10일 · 군마트 50%")은 빼요 (2026-11 사용자 결정 "입대 전엔 숨기기")
  const preSvc=typeof svcInfo==="function" && !!(svcInfo(d)||{}).before;
  const ym=iso(d).slice(0,7), left=daysLeftInMonth(d), mu=monthUrgency(d);
  // kind: "card"(카드 상황 팁 — 중요한 건 💸 놓치면 손해로도 가요) · "life"(군 생활 일정) · "ref"(늘 알아 두면 좋은 안내)
  const add=(k,t,impact,urg,cert,why,kind="card")=>{ const score=tipScore(impact,urg,cert); T.push({k,t,why,impact,score,level:levelOf(score),kind}); };
  // ① 오늘만 있는 날짜 혜택 (매월 10일, 기념일, 주말)
  for(const c of mine){
    const b=DATA.benefits.find(b=>b.card===c.name && b.date && !/외$/.test(b.date) && b.date!=="평일" && checkDate(b,d) && stateOf(b).ok && !(preSvc && b.cat==="PX"));
    if(b){ const v=oneUseValue(b,d);
      add("date:"+b.id, `오늘은 ${dateLabel(b.date)} · ${c.short} ${targetOf(b)} ${valueText([b])}`, v, 1.5, 0.9, `오늘만 · 한 번에 약 ${won(v)}원`); }
  }
  const st=mine.map(c=>({c, s:perfStatus(c.name,d)})).filter(x=>x.s && monthRecorded(x.c.name, d));   // 이번 달 기록이 빠진 카드는 실적 팁 없음
  const data=hasMonthData(d);
  // (2026-11) 잠깐 "예산이 모자라면 '쓸 일이 있으면' 팁을 숨기기"를 넣었다가 사용자 결정으로 뺐어요.
  //   앱 방향이 "군 생활 편의 지원"이라 예산·쓴 돈으로 팁을 거르지 않아요. 팁 문구는 원래대로 "쓸 일이 있으면 ○○로"만 써요
  if(data){
    // ② 실적이 조금 모자람 (다음 기준의 60% 이상) — 카드마다
    for(const x of st.filter(x=>!x.s.done && x.s.spend>=x.s.next*0.6)){
      const v=thresholdValue(x.c.name,x.s.next,d), p=x.s.spend/x.s.next;
      // 그 실적 구간에서 새로 열리는 혜택이 0원이면 알려줄 게 없어요 (예전엔 "다음 달 혜택 약 0원" 팁이 떴어요, 2026-11 사용 후기)
      if(!(v>0)) continue;
      add("near:"+x.c.name+":"+x.s.next, `${x.c.short} 실적 ${man(x.s.next)}까지 약 ${man(x.s.gap)} · 쓸 일이 있으면 ${josa(x.c.short,"으로","로")}`,
        v, mu, 0.5+0.5*p, `다음 달 혜택 약 ${won(v)}원 · 이번 달 ${left}일 남음`);
    }
    // ③ 실적을 다 채운 카드 → 아직 못 채운 카드로 넘기기
    const full=st.find(x=>x.s.done && x.s.spend>0), todo=st.filter(x=>!x.s.done).sort((a,b)=>a.s.gap-b.s.gap)[0];
    if(full && todo){ const v=thresholdValue(todo.c.name,todo.s.next,d)*0.5;
      add("full:"+full.c.name, `${josa(full.c.short,"은","는")} 이번 달 실적을 다 채웠어요 · 이제 ${josa(todo.c.short,"으로","로")}`, v, mu, 0.8, `${todo.c.short} 실적 ${man(todo.s.gap)} 남음`); }
    // ④ 실적이 많이 모자람 (20일 이후, 첫 기준의 30% 미만) — 무리해서 채우지 않게
    if(d.getDate()>=20) for(const x of st.filter(x=>x.s.spend < x.s.th[0]*0.3 && x.s.spend>0)){
      const v=thresholdValue(x.c.name,x.s.th[0],d)*0.5;
      add("far:"+x.c.name, `${x.c.short} 실적 ${josa(man(x.s.th[0]),"은","는")} 이번 달 어려워 보여요 · 원래 쓸 돈은 다른 카드로`, v, mu, 0.7, `${left}일 동안 ${man(x.s.th[0]-x.s.spend)} 더 써야 해요`);
    }
    // ⑤ 이번 달 통합한도가 남은 채 월말 (마지막 10일, 이번 달에 그 카드를 쓴 경우만)
    if(left<=10) for(const c of mine.filter(c=>c.pool)){
      const lim=poolLimit(c.pool, S.last[c.name]||0), used=usedOf("pool",c.pool,"month",d)[0], rest=lim-used;
      if(used>0 && rest>0) add("pool:"+c.name+":"+ym, `${c.short} 이번 달 한도 ${won(rest)}원 남음 · 쓸 일이 있으면 ${josa(c.short,"으로","로")}`, rest*0.5, mu, 0.7, `말일이 지나면 사라져요 · ${left}일 남음`);
    }
  }
  // ⑥ 혜택 종료 예정 (30일 안)
  const soon=new Date(d); soon.setDate(soon.getDate()+30); const soonS=iso(soon), todayS=iso(d);
  for(const c of mine){
    const ends=DATA.benefits.filter(b=>b.card===c.name && b.until && b.until>=todayS && b.until<=soonS);
    if(!ends.length) continue;
    const u=ends.map(b=>b.until).sort()[0], dd=Math.round((D(u)-D(todayS))/864e5);
    const v=Math.min(ends.reduce((t,b)=>t+oneUseValue(b,d),0), 20000);
    add("end:"+c.name+":"+u, ends.length===1 ? `${c.short} ${targetOf(ends[0])} 혜택 ${md(u)} 종료` : `${c.short} 혜택 ${ends.length}개 ${md(u)} 종료`,
      v, 1+Math.max(0,14-dd)/14*0.6, 1, `${dd}일 남음 · 그 전에 쓰면 약 ${won(v)}원`);
  }
  // ⑦ 지난달 실적이 추정치라 추천이 틀릴 수 있음 (실적 조건 혜택이 있는 카드만, 1개로 묶어서)
  const est=mine.filter(c=>perfThresholds(c.name).length && !lastConfirmed(c.name));
  if(est.length) add("last:"+ym, `${est.length===1?est[0].short:`${est[0].short} 외 ${est.length-1}장`} 지난달 실적을 카드사 앱 숫자로 넣으면 추천이 정확해져요`,
    1000, 1, 0.8, `지금은 ${lastBadge(est[0].name)} 값으로 계산 중`);

  // ⑧ 늘 알아 두면 좋은 안내 (2026-11): 통신비 혜택 조건·받는 때. 숫자는 카드 데이터에서 만들어요(지어내지 않으려고)
  //    중요도는 "참고"(점수 0)라 위 팁들 뒤에 와요. 💸 놓치면 손해(miss.js)엔 "참고"가 안 들어가요
  telecomTips(mine).forEach(x=>add(x.k, x.t, 0, 1, 1, x.why, "ref"));
  // ⑨ 군 생활 일정 팁 (2026-11): "언제 뭐가 있어요"만 알려줘요. 꼭 챙겨야 하는 건 💸 놓치면 손해(miss.js)에 있어요
  lifeTips(d, mine).forEach(x=>add(x.k, x.t, 1000, 1, 1, x.why, "life"));
  // ⑩ 기능 안내 (2026-11): 한 번 쓰거나 설정하면 저절로 빠져요
  refTips(d, mine).forEach(x=>add(x.k, x.t, 0, 1, 1, x.why, "ref"));

  // 사용자가 팁을 직접 빼는 "그만 보기"는 2026-11에 없앴어요 (사용자 결정). 예전에 저장된 S.tipOff는 그냥 안 써요.
  //   대신 필요 없어진 팁은 저절로 빠져요: 위 팁들은 조건이 사라지면 안 만들어지고(날짜 지남·실적 채움·실적 확인함…),
  //   통신비 안내는 그 혜택을 이미 받고 있으면·자동납부일을 넣었으면 빠져요 (telecomTips)
  T.sort((a,b)=>b.score-a.score || b.impact-a.impact);
  return T;
}

// 통신비 혜택 안내 팁: 가진 카드의 통신 혜택마다 한 줄 (쓰는 통신사를 골랐으면 그 통신사에 맞는 것만, parse.js carrierOK)
//   t: "신한 통신비: SKT, KT, LG U+, 알뜰폰 5% (월 5,000원까지)"
//   why: "카드로 자동납부할 때만 · 지난달 10만원 이상 · 월 1회 · 매월 첫 거래 1건만 · 다음 달 20일쯤 입금"
// ---------- 군 생활 일정 팁 (2026-11) ----------
// 💸 놓치면 손해보다 덜 급한 것들: 날짜가 다가오면 나오고, 지나면 저절로 빠져요
//   월급날 3일 전~당일 · 진급 7일 전~당일 · 휴가 7일 전~휴가 중(쓸 만한 카드) · 내일만 있는 카드 혜택 · 오늘 들어오는 캐시백
function lifeTips(d, mine){
  const out=[], info=typeof svcInfo==="function" ? svcInfo(d) : null, dd=n=>n===0?"오늘":`D-${n}`;
  if(info && !info.done){
    // 월급날
    const p=typeof payInfo==="function" ? payInfo(d) : null;
    // 입대 전 월급날(입대한 달 10일이 입대일보다 앞)은 안 알려줘요
    if(p && p.day && p.day>=info.start){ const n=svcDays(d, p.day); if(n>=0 && n<=3) out.push({k:"life:pay:"+iso(p.day), t:`${dd(n)} 월급날 · 적금 빼고 약 ${man(p.left)} 들어와요`, why:`${p.rank} 봉급 ${man(p.amount)}${p.saving?` − 적금 ${man(p.saving)}`:""}`}); }
    // 진급
    if(info.next && info.next.left>=0 && info.next.left<=7){
      const pd=info.next.date, np=typeof payInfo==="function" ? payInfo(new Date(pd.getFullYear(), pd.getMonth(), 15, 12)) : null;
      out.push({k:"life:promo:"+info.next.rank, t:`${dd(info.next.left)} ${info.next.rank} 진급`, why: np&&np.amount ? `${pd.getMonth()+1}월부터 봉급 ${man(np.amount)}` : `${svcMd(pd)}`});
    }
    // 휴가 (다가오는 휴가 · 휴가 중): 휴가 때 쓸 만한 카드 혜택 3개까지
    const L=typeof leaveSummary==="function" ? leaveSummary(d) : null;
    const trip = L && (L.now || (L.next && L.next.inDays<=7 ? L.next.plan : null));
    if(trip){
      const ben=typeof leaveBenefits==="function" ? leaveBenefits(svcDate(trip.from)).slice(0,3) : [];
      const t = L.now ? "휴가 중이에요" : `휴가 ${svcD(L.next.inDays)}`;
      out.push({k:"life:leave:"+trip.from, t: ben.length ? `${t} · 쓸 만한 카드 혜택` : t,
        why: ben.length ? ben.map(x=>`${x.cat} ${planName(x.b)}`).join(" · ") : `${trip.type} ${trip.days}일`});
    }
  }
  // 내일만 있는 카드 혜택 (매월 10일·기념일): 오늘은 아니고 내일인 것
  const tm=new Date(d); tm.setDate(tm.getDate()+1);
  const preSvc=!!(info && info.before);   // 입대 전엔 PX 혜택 안내를 안 해요 (못 쓰니까)
  for(const c of mine){
    const b=DATA.benefits.find(b=>b.card===c.name && b.date && !/외$|주말|평일/.test(b.date) && checkDate(b,tm) && !checkDate(b,d) && (typeof stateOf!=="function" || stateOf(b).ok) && !(preSvc && b.cat==="PX"));
    // targetOf·valueText는 cards.js에 있어요 (정답 테스트처럼 cards.js 없이 읽을 땐 가맹점 이름·할인율로)
    if(b) out.push({k:"life:tmr:"+b.id+":"+iso(tm), t:`내일은 ${dateLabel(b.date)} · ${c.short} ${typeof targetOf==="function"?targetOf(b):b.merch} ${typeof valueText==="function"?valueText([b]):(b.rate?pct(b.rate):"")}`, why:"쓸 일이 있으면 내일로"});
  }
  // 오늘 들어오는 캐시백·환급 (가계부 기록의 입금 예정일)
  const today_=iso(d), byCard={};
  S.usage.forEach(u=>breakdown(entryParts(u),u.date).cash.forEach(x=>{ if(x.eta===today_) byCard[u.card]=(byCard[u.card]||0)+x.value; }));
  Object.entries(byCard).forEach(([card,v])=>{ if(v>0) out.push({k:"life:in:"+card+":"+today_, t:`오늘 ${payName(card)} 혜택 약 ${won(v)}원 들어오는 날`, why:"카드사 앱·통장에서 확인해요"}); });
  return out;
}

// ---------- 기능 안내 팁 (2026-11) ----------
// 모르면 못 쓰는 기능을 하나씩 알려줘요. 한 번 쓰거나 설정하면 저절로 빠져요
function refTips(d, mine){
  const out=[], info=typeof svcInfo==="function" ? svcInfo(d) : null;
  if(!info) out.push({k:"ref:svc", t:"입대일을 넣으면 전역일·월급·휴가를 챙겨요", why:"군 생활 탭 맨 위"});
  // 급여 은행: 가진 카드에 급여이체 조건 혜택이 있는데 은행을 안 넣었으면
  const salBen=DATA.benefits.some(b=>mine.some(c=>c.name===b.card) && (/급여/.test(String(b.perf||"")) || b.perf_sal_free || Object.keys(b).some(k=>/_sal$/.test(k))));
  if(salBen && typeof salaryBanks==="function" && !salaryBanks().length) out.push({k:"ref:salary", t:"군 급여 받는 은행을 넣으면 급여이체 혜택도 계산해요", why:"⚙️ 설정 탭 🏦 군 급여 받는 은행"});
  if(!S.carrier && DATA.benefits.some(b=>b.cat==="통신" && mine.some(c=>c.name===b.card))) out.push({k:"ref:carrier", t:"쓰는 통신사를 고르면 통신비 추천이 정확해져요", why:"⚙️ 설정 탭 💳 내 카드"});
  // 🎤 안내는 🎤가 보이는 곳에서만 (앱·음성 인식 없는 브라우저는 voice.js voiceOk가 🎤를 숨겨요)
  if(!S.voiceUsed && typeof voiceOk==="function" && voiceOk()) out.push({k:"ref:voice", t:"🎤 누르고 \"스벅 만오천원\"처럼 말해도 돼요", why:"카드 추천 탭 입력 칸 안 오른쪽"});
  if(info && !Object.keys(((typeof leaveState==="function") ? leaveState().days : {})||{}).length) out.push({k:"ref:leave", t:"휴가는 달력에 칠해 두면 D-day·휴가 때 쓸 카드를 알려줘요", why:"달력·가계부 탭 → 🏖️ 휴가 칠하기"});
  if(!S.dcSeen) out.push({k:"ref:dc", t:"부대 근처 장병 할인 가게를 볼 수 있어요", why:"할인업소 탭"});
  return out;
}

// ---------- 💸 놓치면 손해 ↔ 💡 TIP 나누기 (2026-11 사용자 결정: 진짜 중요한 건 놓치면 손해, 덜한 건 TIP) ----------
// 카드 상황 팁 중 "중요·알아두기" 3개는 💸 놓치면 손해(miss.js)에 나오고, TIP에선 빼요 (같은 말이 두 곳에 안 나오게)
//   놓치면 손해 칸은 입대일이 있고 입대한 뒤 ~ 전역 전일 때만 보여서, 그때만 빼요
const MISS_CARD_MAX = 3;
function missCardTips(){ return tipsList().filter(t=>t.kind==="card" && t.level && t.level[2]!=="lo").slice(0, MISS_CARD_MAX); }
function tipShown(){
  const T=tipsList(), info=typeof svcInfo==="function" ? svcInfo(today()) : null;
  if(!info || info.done || info.before) return T;   // 입대 전·전역 뒤엔 💸 놓치면 손해 칸이 없어서 카드 팁도 TIP에 그대로
  const inMiss=new Set(missCardTips().map(t=>t.k));
  return T.filter(t=>!inMiss.has(t.k));
}

// 이미 쓰고 있는 혜택이면 안내가 필요 없어요: 최근 두 달 안 기록 중에 이 혜택을 받은 통신 결제가 있으면 빼요
function telecomUsing(b){
  const since=new Date(today()); since.setMonth(since.getMonth()-2); const s=iso(since);
  return S.usage.some(u=>u.date>=s && u.cat==="통신" && (u.items||[]).some(x=>x.id===b.id && x.value>0));
}
function telecomTips(mine){
  const out=[];
  for(const c of mine){
    for(const b of DATA.benefits.filter(b=>b.card===c.name && b.cat==="통신" && (typeof carrierOK!=="function" || !S.carrier || carrierOK(b)) && !telecomUsing(b))){
      const amt = b.rate ? `${pct(b.rate)}` : `${won(b.fixed||0)}원`;
      const cap = b.per_max ? ` (1회 ${won(b.per_max)}원까지)` : b.mon_lim ? ` (월 ${won(b.mon_lim)}원까지)` : "";
      const perf = /만원 이상/.test(String(b.perf||"")) ? `지난달 ${b.perf}${b.perf_sal_free?"(급여이체면 면제)":""}` : "";
      const min = b.min ? `요금 ${man(b.min)} 이상` : "";
      const cnt = b.mon_cnt ? `월 ${b.mon_cnt}회` : "";
      const p = payoutOf(b, iso(today()));
      const when = p.k!=="cash" ? "" : p.eta ? (S.shinhanPay==="next20" && c.issuer==="신한카드" ? "다음 달 20일쯤 입금" : "결제 후 3영업일쯤 입금") : "입금일 미확인";
      const why=["카드로 자동납부할 때만", perf, min, cnt, String(b.etc||"").split(/[.。]/)[0], when].filter(Boolean).join(" · ");
      out.push({k:"tel:"+b.id, t:`${c.short} 통신비: ${String(b.merch).replace(/\s*\(.*?\)/g,"").trim()} ${amt}${cap}`, why});
    }
  }
  if(out.length && !S.autopay) out.push({k:"tel:autopay", t:"통신비 자동납부일을 넣어 두면 그날 달력에 표시돼요", why:"⚙️ 설정 탭 💳 내 카드 → 📱 통신비 자동납부"});
  return out;
}

// ---------- 💡 TIP 버튼 · 팁 카드 · 전체 목록 ----------
// 2026-11: 목록의 모든 팁이 번갈아 나와요.
//   - 앱을 켤 때마다 다음 팁을 하나 저절로 보여줘요 (예전엔 "중요" 팁만 하루 한 번)
//   - TIP 버튼을 누를 때도 다음 팁
//   - 어디까지 봤는지 S.tipNext에 저장해서, 앱을 다시 켜면 그다음 팁부터 (목록 끝이면 처음으로)
let tipIdx=-1, tipOpened=false;
function tipAdvance(){ const n=tipShown().length; if(!n) return 0; const i=((+S.tipNext||0)%n+n)%n; S.tipNext=i+1; save(); return i; }
function updateTipButton(){
  const b=$("tipBtn"); if(!b) return;
  const T=tipShown(), hi=T.some(x=>x.level[2]==="hi");
  // 띄울 팁도 없고 다시 볼 "처음 시작하기"도 없으면 TIP 버튼을 숨겨요 (눌러도 "없어요"만 나와서, 2026-11)
  const guide = typeof guideCanReopen==="function" && guideCanReopen();
  b.hidden = !T.length && !guide;
  if(b.hidden){ $("tip").hidden=true; return; }
  b.innerHTML=`${ico("bulb")}TIP${T.length?` <b>${T.length}</b>`:""}`;
  b.classList.toggle("hi", hi);
  b.setAttribute("aria-label", T.length ? `팁 ${T.length}개 보기` : "팁 없음");
  if(!$("tip").hidden) showTip(tipIdx);   // 열려 있으면 내용 갱신
  // 앱을 켤 때 한 번: 다음 팁을 저절로 보여줘요 (처음 화면이 떠 있을 땐 안 띄워요)
  if(!tipOpened && T.length && !document.body.classList.contains("ob-open")){ tipOpened=true; showTip(tipAdvance()); }
}
// 👋 처음 시작하기를 숨겼는데 아직 할 일이 남았으면, TIP 카드에서 다시 열 수 있어요 (guide.js, 2026-11)
const tipGuideBtn = () => typeof guideCanReopen==="function" && guideCanReopen() ? `<button type="button" class="tipb tipguide" id="tipGuide">시작하기</button>` : "";
function showTip(i){
  const el=$("tip"), T=tipShown();
  // 팁이 없으면 "처음 시작하기" 한 줄만 (팁이 없다는 말과 시작하기 버튼이 같이 있으면 헷갈려서)
  if(!T.length){
    if(!(typeof guideCanReopen==="function" && guideCanReopen())){ el.hidden=true; return; }
    const st=guideSteps(), n=st.filter(x=>x.done).length;
    el.hidden=false;
    el.innerHTML=`<span class="tipt">👋 처음 시작하기 ${n}/${st.length}</span><button type="button" class="tipb tipguide" id="tipGuide">다시 보기</button><button type="button" class="tipx" id="tipClose" aria-label="닫기">×</button>`;
    tipPlace(); bindTip(); return; }
  tipIdx=((i%T.length)+T.length)%T.length; const x=T[tipIdx];
  el.hidden=false;
  el.innerHTML=`<span class="lv ${x.level[2]}">${x.level[1]}</span>
    <span class="tipt">${esc(x.t)}<small>${esc(x.why)}</small></span>
    <span class="tipnav">${tipGuideBtn()}<button type="button" class="tipb" id="tipNext" aria-label="다음 팁">${tipIdx+1}/${T.length} ›</button>
    <button type="button" class="tipb" id="tipAll">전체 보기</button></span>
    <button type="button" class="tipx" id="tipClose" aria-label="닫기">×</button>`;
  tipPlace(); bindTip();
}
// TIP 카드는 화면 위에 "떠 있는" 작은 창이에요 (2026-11 사용자 의견 "탭에서 위아래로 자꾸 스크롤 돼요").
//   예전엔 탭 내용 위에 끼어들어서 모든 탭을 230px쯤 아래로 밀었어요. 그래서 한 화면에 맞춰 둔 카드 추천 탭도
//   입력 칸이 화면 밖으로 밀려 스크롤이 생겼어요. 이제는 TIP 버튼 바로 아래에 떠서 내용을 밀지 않고,
//   다른 곳을 누르거나 탭을 바꾸면 저절로 닫혀요 (아래 pointerdown, main.js showTab)
function tipPlace(){
  // 탭 줄(맨 위에 붙어 있음) 바로 아래에 띄워요. 탭 줄을 가리면 탭을 누를 때 창만 닫히고 탭은 안 바뀌어서요
  const el=$("tip"), t=document.querySelector(".tabs"); if(!el || el.hidden) return;
  el.style.top = Math.max(8, t ? t.getBoundingClientRect().bottom+8 : 8)+"px";
}
function tipHide(){ const el=$("tip"); if(el){ el.hidden=true; el.style.transform=el.style.opacity=""; } }
// 쉽게 닫기 (2026-11 사용자 의견 "TIP 닫는 버튼이 너무 작아요"):
//   ① 오른쪽 위 × 버튼을 크게(44px, css .tipx) ② TIP 창을 위·옆으로 밀면 닫혀요(알림 창 치우듯)
//   ③ 바깥 아무 데나 누르면 닫혀요(아래 pointerdown) ④ 탭을 바꾸면 닫혀요(main.js showTab)
let tipDrag=null;
if(typeof document!=="undefined"){
  document.addEventListener("pointerdown", e=>{ const el=e.target.closest && e.target.closest("#tip"); if(!el || e.target.closest("button")) return;
    tipDrag={x:e.clientX, y:e.clientY, id:e.pointerId}; });
  document.addEventListener("pointermove", e=>{ if(!tipDrag || e.pointerId!==tipDrag.id) return; const el=$("tip"), dx=e.clientX-tipDrag.x, dy=Math.min(0, e.clientY-tipDrag.y);
    el.style.transform=`translate(${dx}px,${dy}px)`; el.style.opacity=String(Math.max(.3, 1-(Math.abs(dx)+Math.abs(dy))/200)); });
  const end=e=>{ if(!tipDrag || e.pointerId!==tipDrag.id) return; const el=$("tip"), dx=e.clientX-tipDrag.x, dy=e.clientY-tipDrag.y; tipDrag=null;
    if(Math.abs(dx)>60 || dy<-40){
      // 민 방향으로 빠지면서 사라져요 (예전엔 그 자리에서 뚝 사라졌어요)
      const fx = Math.abs(dx)>60 ? Math.sign(dx)*innerWidth : 0, fy = Math.abs(dx)>60 ? 0 : -200;
      el.style.transition="transform .18s ease-in, opacity .18s ease-in"; el.style.transform=`translate(${fx}px,${fy}px)`; el.style.opacity="0";
      setTimeout(()=>{ el.style.transition=""; tipHide(); }, 180);
    } else { el.style.transition="transform .18s ease-out, opacity .18s"; el.style.transform=el.style.opacity="";
      setTimeout(()=>{ el.style.transition=""; }, 200); } };
  document.addEventListener("pointerup", end); document.addEventListener("pointercancel", end);
}
document.addEventListener("pointerdown", e=>{
  const el=$("tip"); if(!el || el.hidden) return;
  // TIP 창 안, TIP 버튼(다음 팁), 팁 전체 보기 창을 누른 건 빼요
  if(e.target.closest("#tip,#tipBtn,#tipdlg")) return;
  tipHide();
}, true);
function bindTip(){
  if($("tipNext")) $("tipNext").onclick=()=>showTip(tipAdvance());
  if($("tipAll")) $("tipAll").onclick=openTipList;
  $("tipClose").onclick=tipHide;
  if($("tipGuide")) $("tipGuide").onclick=()=>{ $("tip").hidden=true; guideReopen(); };
}
function openTipList(){
  const all=tipShown();
  const item=x=>`<li class="tli"><span class="lv ${x.level[2]}">${x.level[1]}</span>
    <div><p>${esc(x.t)}</p><small>${esc(x.why)}</small></div></li>`;
  $("tiplist").innerHTML = all.length ? `<ol class="tl">${all.map(item).join("")}</ol>` : `<p class="bs">지금은 알려드릴 팁이 없어요.</p>`;
  if(!$("tipdlg").open) $("tipdlg").showModal();
}
$("tipBtn").onclick=()=>showTip(tipAdvance());   // 누를 때마다 다음 팁 (닫혀 있었어도 이어서)
$("tipdlgClose").onclick=()=>$("tipdlg").close();
