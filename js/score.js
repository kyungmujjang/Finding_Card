// 맞후임 — 체감 가치 점수
// 명목 금액이 아니라 "실제로 느끼는 가치"로 카드 순위를 매겨요.
//   체감 가치 = Σ(혜택 금액 × 받는 형태 가중치 × 확실도 × 수고 계수)
//             − α × 한도 기회비용 + β × 다음 달 실적 가치
// 화면에는 여전히 명목 금액을 보여주고, 순위가 바뀐 이유만 설명해요.

const SCORE = {
  form:   {instant:1.00, cash:0.98, point:0.90, partner:0.75, coupon:0.60},
  formName:{instant:"바로 할인", cash:"계좌 환급", point:"카드 포인트", partner:"제휴 포인트", coupon:"쿠폰"},
  check: 0.8,          // 확인 필요 혜택
  effortOnce: 0.9,     // 마이태그·카드 등록처럼 한 번 해두면 되는 준비
  effortEach: 0.8,     // 매번 특정 앱으로 결제해야 하는 경우
  alpha: 0.5,          // 한도 기회비용 반영도
  beta: 0.3,           // 다음 달 실적 가치 반영도
  noPointsCut: 0.15,   // "포인트 잘 안 써요" 선택 시 포인트 가중치 감소
  band: 0.15,          // 체감 점수 차이가 이 비율 안이면 금액이 큰 카드를 앞에 (recommend.js keepCloseByAmount)
};

// ---------- 혜택 분류 (엑셀에 열이 생기면 b.form / b.prep 값을 우선 사용) ----------
function formOf(b){
  if(b.form) return b.form;
  if(/마이태그|쿠폰/.test(String(b.pay||"")+String(b.typ||""))) return "coupon";
  const k=payoutOf(b, iso(today())).k;
  if(k==="point") return /npay|nol|네이버|야놀자/i.test(String(b.merch)+String(b.grp)) ? "partner" : "point";
  return k==="instant" ? "instant" : "cash";
}
function prepOf(b){
  if(b.prep) return b.prep;
  const p=String(b.pay||"");
  if(/메가오더/.test(p)) return "each";   // 매번 특정 앱(메가오더 등)으로 결제해야 하는 혜택
  if(/마이태그|인증|쿠폰|등록|외화 하나머니|해외겸용/.test(p)) return "once";
  return "none";
}
// 받는 형태 가중치 (SCORE.form). 예전엔 설문 답(survey.js)으로 ±0.15 바꿨는데, 2026-11에 설문을 없애서
// 모든 사람이 같은 기본값을 써요 (나라사랑카드 4장 사이에선 설문으로 추천이 거의 안 갈렸어요).
// 설정 "포인트는 잘 안 써요"(S.noPoints)만 남겼어요 — 사용자가 직접 고르는 거라서요.
function formWeight(f){
  let w=SCORE.form[f]??1;
  if(S.noPoints && (f==="point"||f==="partner")) w-=SCORE.noPointsCut;
  return w;
}
function itemWeight(b){
  const prep=prepOf(b);
  return formWeight(formOf(b)) * (b.check?SCORE.check:1) * (prep==="each"?SCORE.effortEach:prep==="once"?SCORE.effortOnce:1);
}

// ---------- 한도 기회비용 ----------
// 횟수가 정해진 혜택을 지금 쓰면, 이번 달 남은 결제에서 그 횟수로 받을 수 있었던 금액을 잃을 수 있어요.
// 최근 60일 가계부에서 이 혜택이 적용됐을 결제가 얼마나 자주, 얼마짜리였는지로 예상해요.
let _demandCache=null, _demandKey="";
function demandOf(b, d){
  const key=S.usage.length+"|"+iso(d)+"|"+(S.useModel===false?0:1);
  if(key!==_demandKey){ _demandCache={}; _demandKey=key; }
  if(_demandCache[b.id]) return _demandCache[b.id];
  const from=new Date(d); from.setDate(from.getDate()-60);
  const fromS=iso(from), toS=iso(d);
  const vals=[], dates=[];
  for(const u of S.usage){
    if(u.card==="현금" || u.date<fromS || u.date>toS) continue;
    const f=findBenefits(u.place); if(!f.list || !f.list.some(x=>x.id===b.id)) continue;
    if(b.min && u.amount<b.min) continue;
    if(b.under && u.amount>=b.under) continue;
    let v = b.rate ? u.amount*b.rate : (b.fixed||0);
    if(b.per_max) v=Math.min(v,b.per_max);
    vals.push(Math.floor(v)); dates.push(u.date);
  }
  vals.sort((a,c)=>a-c);
  // 한 달 건수: 지금 방식(60일 ÷ 2)에 기록 기간으로 나눈 예측을 조금 섞어요 (model.js modelPerMonth, 기록이 짧으면 그대로)
  const perMonth = modelPerMonth(b, d, vals.length/2, from=>dates.filter(x=>x>=from).length);
  const r={perMonth, typical: vals.length? vals[Math.floor(vals.length/2)] : 0, n: vals.length};
  return (_demandCache[b.id]=r);
}
function periodLeft(period, d){
  const y=d.getFullYear(), m=d.getMonth(), day=d.getDate();
  if(period==="month"){ const dim=new Date(y,m+1,0).getDate(); return (dim-day)/dim; }
  if(period==="quarter"){ const qEnd=new Date(y,Math.floor(m/3)*3+3,0); return Math.max(0,(qEnd-d)/864e5)/91; }
  const yEnd=new Date(y,11,31); return Math.max(0,(yEnd-d)/864e5)/365;
}
function oppCost(x, d){
  const b=x.b, sal=salaryAt(b); let worst=0, info=null;
  const dm=demandOf(b,d); if(dm.n<3) return {cost:0};
  for(const [period,f,mult] of [["month","mon_cnt",1],["quarter","q_cnt",3],["year","yr_cnt",12]]){
    let lim=b[f]; if(sal && b[f+"_sal"]!=null) lim=b[f+"_sal"];
    if(!lim || lim>=9999) continue;
    const used = b.cnt_ids ? countIds(b.cnt_ids,period,d) : usedOf("id",b.id,period,d)[1];
    const leftAfter = lim-used-1;
    const expected = dm.perMonth*mult*periodLeft(period,d);
    const displaced = Math.max(0, Math.min(1, expected-leftAfter));
    const loss = Math.max(0, dm.typical - x.value) * displaced;
    if(loss>worst){ worst=loss; info={b, typical:dm.typical, period, lim}; }
  }
  // 금액 한도(이 혜택의 월 한도 mon_lim·통합한도 pool)도 따져요 (2026-11).
  //   하나 PX처럼 "월 5천원"이면, 이번 달에 PX를 어차피 자주 가는 사람에겐 지금 그 한도를 쓰는 게 공짜가 아니에요:
  //   지금 받은 만큼 나중 결제에서 못 받아요. 그래서 "남은 기간에 이 혜택으로 받을 금액"이 한도 남은 금액을 넘는 만큼을 비용으로 봐요.
  //   (지금 받는 금액보다 클 수는 없어요.) 횟수 한도와 똑같이 기록이 3건 이상일 때만, 반영도는 SCORE.alpha
  if(SCORE.moneyOpp!==false){
    const caps=[];
    if(b.mon_lim){ caps.push({lim:b.mon_lim, used:usedOf("id",b.id,"month",d)[0]}); }
    if(b.pool){ const lim=poolLimit(b.pool, perfFor(b.card,d)); if(lim) caps.push({lim, used:usedOf("pool",b.pool,"month",d)[0]}); }
    for(const c of caps){
      const leftAfter=Math.max(0, c.lim-c.used-x.value);
      const future=dm.perMonth*periodLeft("month",d)*dm.typical;
      const loss=Math.max(0, Math.min(x.value, future-leftAfter));
      if(loss>worst){ worst=loss; info={b, typical:dm.typical, period:"month", lim:c.lim, money:true}; }
    }
  }
  return {cost:worst, info};
}

// ---------- 다음 달 실적 가치 ----------
// 통합한도가 늘어도 평소에 다 못 쓰면 가치가 작아요. 지난 3개월 통합한도 사용률로 보정해요.
function poolUseRate(cardName, d){
  const c=CARDS.find(x=>x.name===cardName); if(!c) return 0.6;
  const rates=[];
  for(let i=1;i<=3;i++){
    const md0=new Date(d.getFullYear(), d.getMonth()-i, 15);
    const lim=poolLimit(c.pool, perfFor(cardName, md0)); if(!lim) continue;
    const ym=iso(md0).slice(0,7);
    let used=0, any=false;
    for(const u of S.usage) if(u.date.startsWith(ym)){ any=true; for(const it of (u.items||[])) if(it.pool===c.pool) used+=it.value; }
    if(any) rates.push(Math.min(1, used/lim));
  }
  return rates.length ? rates.reduce((a,b)=>a+b,0)/rates.length : 0.6;
}

// ---------- 실적 채우기: 혜택별 "지난달 실적 ○만원 이상" 조건 ----------
// 나라사랑카드 혜택은 대부분 통합한도 구간이 아니라 혜택 줄마다 "지난달 실적 10만원 이상" 같은 조건이 있어요.
// 이번 결제로 그 카드의 이번 달 실적이 조건 금액을 넘으면, 다음 달에 그 혜택들이 살아나요.
// 예전에는 이 가치를 0으로 쳐서, 월말에 "조금만 더 쓰면 되는 카드"를 채우는 게 이득인 경우를 놓쳤어요.
//
// 계산 (예측이 아니라 계산이에요):
//   1. 이 결제로 넘는 조건 금액이 있는지: 이번 달 실적(기록 기준) < 조건 ≤ 이번 달 실적 + 이번 금액
//   2. 다음 달에 살아나는 혜택의 크기: 최근 30일 기록을 "그 카드의 지난달 실적이 넘었을 때 / 안 넘었을 때"로 한 건씩 다시 계산
//      → 넘었을 때 더 받는 금액에서, 그 결제에 쓸 수 있는 다른 카드의 혜택을 빼고(어차피 그 카드로 냈을 수도 있으니) 남는 것만 더해요
//      → 혜택 줄마다 월 한도·월 횟수, 통합한도로 잘라요. 기록이 없으면 0원 (근거 없이 숫자를 만들지 않아요)
//   3. 월말일수록 크게: 남은 날이 7일 이하면 100%, 그보다 많으면 줄어서 24일 이상 남으면 30%
//      (월초에는 다른 결제로도 어차피 넘을 가능성이 커서요)
// 통합한도 구간(DATA.pools, nextMonthGain)의 다음 달 가치에도 3번 월말 배수를 똑같이 써요.
//   4. 기록을 믿을 수 있을 때만 점수에 넣어요 (잘못된 추천 막기):
//      "이번 달 실적"은 앱에 기록한 결제로만 알아요. 기록을 빠뜨리면 실제로는 이미 조건을 넘었는데
//      아직 못 넘었다고 보고, 지금 덜 받는 카드를 추천하게 돼요 (시뮬레이션에서 실제로 그랬어요).
//      그래서 지난달 기록 합계가 카드사 앱에서 확인한 지난달 실적의 90% 이상인 카드만 믿어요(recordCoverage).
//      못 믿으면 점수에도, 동점 순서에도 안 쓰고 안내 한 줄만 보여줘요(res.fillHint).
//      (동점 순서에만 써도 시뮬레이션에서 가끔 손해였어요: 사회초년 장병 월 −95 ~ −235원)
//      새 달 확인 상자에서 기록 합계를 그대로 확인한 값은 "직접 넣은 값"이 아니라서 믿음 판단에 안 써요(rollover.js "accepted").
const PERF_FILL = { window:30, endDays:7, rampDays:17, minFactor:0.3, trust:0.9 };
// 기록이 실제 결제를 얼마나 담고 있는지 = 지난달 기록 합계 ÷ 확인한 지난달 실적 (확인 안 했으면 null = 모름)
// 사용자가 숫자를 직접 넣은 값("user")만 인정해요. 새 달 확인 상자에서 기록 합계를 그대로 두고
// "확인했어요"만 누른 값("accepted", rollover.js)은 기록 합계와 똑같아서 비교가 안 돼요.
function recordCoverage(card, d){
  if(!S.lastSrc || S.lastSrc[card]!=="user") return null;
  const conf=S.last[card]||0; if(conf<=0) return null;
  const pm=iso(new Date(d.getFullYear(), d.getMonth()-1, 15)).slice(0,7);
  const rec=S.usage.filter(u=>u.card===card && u.date.startsWith(pm) && u.counts!==false && u.id!=="_probe").reduce((t,u)=>t+u.amount,0);
  return rec/conf;
}
function monthEndFactor(d){
  const left=new Date(d.getFullYear(), d.getMonth()+1, 0).getDate()-d.getDate();
  if(left<=PERF_FILL.endDays) return 1;
  return Math.max(PERF_FILL.minFactor, 1-(left-PERF_FILL.endDays)/PERF_FILL.rampDays*(1-PERF_FILL.minFactor));
}
// 카드의 실적 조건 금액들 (원). 예: [100000, 300000]
function perfLevelsOf(card){
  const set=new Set();
  for(const b of DATA.benefits) if(b.card===card){ const m=String(b.perf||"").match(/(\d+)만원 이상/); if(m) set.add(+m[1]*10000); if(b.perf_below) set.add(b.perf_below); }
  return [...set].sort((a,c)=>a-c);
}
// 그 카드의 지난달 실적이 lo일 때와 hi일 때, 최근 기록으로 본 한 달 혜택 차이 (다른 카드로 받을 수 있는 몫은 빼고)
let _fillCache={}, _fillKey="";
function unlockValue(card, lo, hi, d){
  const ckey=S.usage.length+"|"+iso(d); if(ckey!==_fillKey){ _fillCache={}; _fillKey=ckey; }
  const k=card+"|"+lo+"|"+hi; if(_fillCache[k]!=null) return _fillCache[k];
  const from=iso(new Date(d.getFullYear(), d.getMonth(), d.getDate()-PERF_FILL.window)), to=iso(d);
  const recs=S.usage.filter(u=>u.card!=="현금" && u.date>=from && u.date<=to && u.id!=="_probe");
  if(!recs.length) return (_fillCache[k]=0);
  const months=[...new Set(recs.map(u=>u.date.slice(0,7)))];
  const keep={usage:S.usage, last:S.last, lbm:S.lastByMonth};
  const others=myCards().map(c=>c.name).filter(n=>n!==card);
  // 한 건 계산: 한도·횟수는 아래에서 한 달 단위로 따로 자르려고 기록을 비우고 계산해요
  const best=(u, k2)=>{ const list=benefitsFor(u,k2); if(!list.length) return {value:0, combo:[]};
    const dd=D(u.date), res=list.map(b=>calc(b,u.amount,dd,u.cuEvent,u.qty)), combo=bestForCard(res,u.amount,dd,u.cuEvent);
    return {value:combo.reduce((t,x)=>t+x.value,0), combo}; };
  const withPerf=(P, fn)=>{ S.last={...keep.last, [card]:P}; S.lastByMonth={...(keep.lbm||{})};
    for(const m of months) S.lastByMonth[m]={...(S.lastByMonth[m]||{}), [card]:P}; return fn(); };
  let inc=0; const byItem={};
  try{
    S.usage=[];
    for(const u of recs){
      const h=withPerf(hi, ()=>best(u, card)), l=withPerf(lo, ()=>best(u, card));
      if(h.value<=l.value) continue;
      S.last=keep.last; S.lastByMonth=keep.lbm;
      const other=Math.max(0, ...others.map(n=>best(u,n).value));
      const add=h.value-Math.max(l.value, other); if(add<=0) continue;
      inc+=add;
      for(const x of h.combo){ const it=byItem[x.b.id]=byItem[x.b.id]||{b:x.b, vals:[]}; it.vals.push(x.value); }
    }
  } finally { S.usage=keep.usage; S.last=keep.last; S.lastByMonth=keep.lbm; }
  // 혜택 줄마다 월 횟수·월 한도, 통합한도로 자르기 (최근 30일 = 한 달로 봐요)
  let cap=0; const poolUse={};
  for(const {b, vals} of Object.values(byItem)){
    let v=vals.sort((a,c)=>c-a); if(b.mon_cnt && b.mon_cnt<9999) v=v.slice(0,b.mon_cnt);
    let t=v.reduce((a,c)=>a+c,0); if(b.mon_lim) t=Math.min(t,b.mon_lim);
    if(b.pool){ const lim=poolLimit(b.pool, hi), left=Math.max(0, lim-(poolUse[b.pool]||0)); t=Math.min(t,left); poolUse[b.pool]=(poolUse[b.pool]||0)+t; }
    cap+=t;
  }
  return (_fillCache[k]=Math.floor(Math.min(inc, cap)));
}
// 이 결제(r: 추천의 카드 한 줄)로 혜택별 실적 조건을 넘는지, 넘으면 다음 달 가치는 얼마인지
//   반환: null 또는 {value: 점수에 넣을 값(월말 배수 적용), raw: 다음 달 더 받을 금액(최근 기록 기준), level: 넘는 조건 금액}
function perfFill(r, d){
  if(SCORE.perfFill===false || !r.counts || !r.nm) return null;
  const card=r.card.name, now=r.nm.before, after=r.nm.after;
  const crossed=perfLevelsOf(card).filter(L=>now<L && after>=L);
  if(!crossed.length) return null;
  const raw=unlockValue(card, now, after, d);
  if(raw<=0) return null;
  const cov=recordCoverage(card, d), trusted = cov!=null && cov>=PERF_FILL.trust;
  return {value: trusted ? raw*monthEndFactor(d) : 0, raw, factor: monthEndFactor(d), level: crossed[crossed.length-1], trusted, coverage: cov};
}

// ---------- 카드 하나의 점수 ----------
function scoreCard(r, d){
  let eff=0, opp=0, oppInfo=null, nominalForms=[];
  for(const x of r.combo){
    const w=itemWeight(x.b); eff+=x.value*w;
    nominalForms.push({x, w, form:formOf(x.b), prep:prepOf(x.b)});
    const o=oppCost(x,d); if(o.cost>0){ opp+=o.cost; oppInfo=o.info; }
  }
  // 다음 달 가치: 지금 방식("지금까지 실적 + 이번 금액"이 구간을 넘으면)에
  // "이 달 남은 지출까지 생각한 구간 도달 확률" 예측을 조금 섞어요 (model.js, 반영도 w는 최대 30%)
  const use = r.counts && r.nm ? poolUseRate(r.card.name,d) : 0;
  // 통합한도 구간: 이번 결제로 구간을 넘으면 늘어나는 한도 × 사용률 × 월말 배수 (월초엔 어차피 넘을 가능성이 커서 작게)
  const futNow = (r.counts && r.nm && r.nm.gain>0) ? r.nm.gain*use*monthEndFactor(d) : 0;
  const w = modelWeight(d);
  const mg = (w && r.counts && r.nm) ? modelNextGain(r.card.name, r.nm.after-r.nm.before, d, r.counts) : {gain:0, p:0};
  const futModel = mg.gain*use;
  // 혜택별 실적 조건 채우기 (계산이라 예측 반영도 w와 상관없이 그대로 넣어요)
  const fill = perfFill(r, d), futFill = fill ? fill.value : 0;
  // 같은 결제가 통합한도 구간도 넘기면(나라사랑카드처럼 "10만원 이상" 혜택과 통합한도 10만원 구간이 같은 경우),
  // 늘어나는 통합한도와 살아나는 혜택이 같은 이득이라 두 번 세지 않게 큰 쪽 하나만 써요.
  const futPool = (1-w)*futNow + w*futModel;
  const fut = (futFill && r.nm.gain>0) ? Math.max(futPool, futFill) : futPool + futFill;
  // α(기회비용 반영도)·β(다음 달 가치 반영도)는 모든 사람이 같은 값 (SCORE)
  const score = eff - SCORE.alpha*opp + SCORE.beta*fut;
  return {score, eff, opp, oppInfo, fut, futNow, futModel, futFill, fill, w, parts:nominalForms};
}

// 순위가 금액 순서와 다를 때 이유 설명
function scoreReason(rank){
  const top=rank[0], lead=rank.reduce((a,b)=>b.total>a.total?b:a, rank[0]);
  if(lead===top || lead.total<=top.total) return "";
  const why=[];
  const lowForm=lead.sc.parts.filter(p=>p.w<=0.9);
  if(lowForm.length){
    const p=lowForm[0];
    const tag = p.prep==="each" ? "매번 앱 결제가 필요한 " : p.prep==="once" ? "미리 준비가 필요한 " : "";
    why.push(`${lead.card.short}의 ${won(lead.total)}원은 ${tag}${SCORE.formName[p.form]}${p.x.b.check?"(조건 확인 필요)":""}이라 체감 ${won(Math.round(lead.sc.eff))}원 정도예요`);
  }
  if(lead.sc.opp>0 && lead.sc.oppInfo){
    const o=lead.sc.oppInfo, per=o.period==="month"?"이번 달":o.period==="quarter"?"이번 분기":"올해";
    why.push(o.money ? `${lead.card.short} 혜택은 ${per} 한도가 ${won(o.lim)}원이라, 평소 결제(혜택 약 ${won(o.typical)}원)를 위해 아껴두는 게 나아요`
      : `${lead.card.short} 혜택은 ${per} ${o.lim}회뿐이라, 평소 결제(혜택 약 ${won(o.typical)}원)를 위해 아껴두는 게 나아요`);
  }
  if(top.sc.fill && top.sc.fill.trusted) why.push(`${josa(top.card.short,"은","는")} 이번 결제로 이번 달 실적이 ${man(top.sc.fill.level)}을 넘어서, 다음 달 혜택이 살아나요 (최근 기록으로 보면 한 달 약 ${won(top.sc.fill.raw)}원 더)`);
  if(top.sc.fut>top.sc.futFill && top.nm && top.nm.gain>0) why.push(`${josa(top.card.short,"으로","로")} 내면 다음 달 혜택 한도가 ${won(top.nm.gain)}원 올라가요`);
  else if(top.sc.fut>top.sc.futFill) why.push(`최근 기록을 보면 ${josa(top.card.short,"은","는")} 이번 달 실적 구간에 가까워서, 이 결제가 다음 달 혜택 한도에 도움이 될 수 있어요 (내 기록 기준 예측)`);
  if(!why.length) return "";
  return `금액은 ${josa(lead.card.short,"이","가")} ${won(lead.total-top.total)}원 더 많지만, ${why.join(". ")}. 그래서 ${top.card.short} 카드를 추천해요.`;
}

// ---------- 결제할 때 보여준 선택지 전체 저장 (나중에 회귀모형으로 개인 가중치를 배울 때 써요) ----------
// ui.js pay()가 결제 기록 rec.alts에 넣고, 가상 사용자 시뮬레이터(tests/sim)도 같은 함수를 써요.
// "이 사람이 여러 카드 중에 실제로 어떤 카드를 골랐는지"를 배우려면(조건부 로짓),
// 고른 카드뿐 아니라 **그때 고를 수 있었던 카드 모두의 조건**이 필요해요.
// 기록이 쌓여야 쓸 수 있어서, 계산에는 아직 안 쓰고 저장만 먼저 해요. 이 기기에만 저장돼요.
//
// 카드 1장 = 짧은 배열 하나 (기록이 600건까지 쌓여도 저장소를 적게 쓰려고 이름 없이 순서로 적어요)
//   [카드 이름, 받는 금액, 받는 형태, 확인 필요(1/0), 수고(none/once/each), 기회비용, 다음 달 가치, 체감 점수]
//   받는 금액이 0원인 카드는 [카드 이름, 0]만 적어요. 다만 다음 달 가치(실적 채우기)가 있으면
//   [카드 이름, 0, 다음 달 가치]로 남겨요 (0원 카드를 고르는 이유가 보통 이거라서)
//   받는 형태·수고는 그 카드에서 가장 큰 혜택 기준 (score.js formOf·prepOf)
//   기회비용·다음 달 가치·체감 점수는 score.js scoreCard 값을 원 단위로 반올림
// 배열 순서는 화면에 보여준 순위 그대로예요 (맨 앞이 1위).
function choiceSet(rank){
  return rank.map(r=>{
    const b=r.combo[0] && r.combo[0].b, sc=r.sc||{};
    if(!(r.total>0)){ const fut=Math.round(sc.fut||0); return fut>0 ? [r.card.name, 0, fut] : [r.card.name, 0]; }
    return [r.card.name, r.total, b?formOf(b):null, r.combo.some(x=>x.b.check)?1:0, b?prepOf(b):"none",
            Math.round(sc.opp||0), Math.round(sc.fut||0), Math.round(sc.score||0)];
  });
}
