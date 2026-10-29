// 어떤 카드 낼까 — 내 기록으로 추천 살짝 조정하기 (기기 안에서만 계산해요)
// ---------------------------------------------------------------------
// 추천 점수(score.js)에서 손으로 만든 근사 두 곳을, 최근 기록으로 예측한 값과 "조금만" 섞어요.
//
//   ③ 다음 달 가치: 지금은 "지금까지 기록된 실적 + 이번 금액"이 실적 구간을 넘을 때만 가치를 줘요.
//      → 이 달 남은 날 동안 그 카드로 더 쓸 금액(R)을 예측하고,
//        "이 결제를 이 카드로 내면 월말에 구간에 닿을 확률이 얼마나 오르나"로 가치를 매겨요.
//        R ≈ 정규분포(평균 = 하루 평균 지출 × 남은 날, 분산 = 하루 지출 분산 × 남은 날)
//        → 하루 지출을 독립으로 보는 가장 단순한 모형이에요 (기록이 짧아도 쓸 수 있게).
//   ② 기회비용 수요: 지금은 "최근 60일 건수 ÷ 2"라서, 기록을 시작한 지 60일이 안 되면 적게 잡혀요.
//      → 기록이 있는 기간(최근 30일 안)으로 나눠서 한 달 건수를 다시 계산해요.
//
// 잘못된 추천을 줄이는 게 먼저예요. 그래서 예측은 "지금 받는 금액이 같거나 더 많고, 원래 점수도 거의 비슷한 카드"로만
// 1위를 바꿀 수 있어요 (recommend.js 안전장치, MODEL.guardWon·guardPct). 지금 더 받는 카드는 예측 때문에 밀리지 않아요.
//
// 섞는 비율(반영도) w = 최대 30% × 기록 기간 / (기록 기간 + 14일)
//   - 기록 기간 7일 미만이면 0% (지금과 똑같아요). 14일이면 15%, 30일이면 약 20%.
//   - 기록 기간은 최근 30일 안에서만 세요. 그래서 오래 써도 반영도는 20% 정도에서 멈춰요.
//   - 기록이 없으면 w=0이라 정답 테스트(tests/run_cases.js) 결과가 바뀌지 않아요.
//   최종값 = (1 − w) × 지금 방식 + w × 예측값
//
// 설정 "내 기록으로 추천 살짝 조정"을 끄면(S.useModel=false) 섞지 않아요.
// 시뮬레이터(tests/sim/simulate.js)로 효과를 확인해요.

const MODEL = {
  wmax: 0.3,       // 반영도 최대값 (예측을 아무리 믿어도 30%까지만)
  k: 14,           // 반영도가 최대의 절반이 되는 기록 기간(일)
  minDays: 7,      // 이보다 짧으면 반영 안 해요
  window: 30,      // 최근 며칠 기록으로 예측하나요
  // 안전장치 (recommend.js): 조정 없이 본 1위와 점수 차이가 이보다 큰 카드는, 조정으로 1위가 될 수 없어요
  guardWon: 30,    // 30원
  guardPct: 0.05,  // 또는 조정 없는 1위 점수의 5% (둘 중 큰 쪽)
  // 예측으로 1위를 바꿀 수 있는지. 지금은 false(관찰 모드): 예측은 계산·비교만 하고 1위는 그대로예요.
  // 시뮬레이션(시드 1~3)에서 안전장치를 지켜도 효과가 +0.5% ~ −0.2%로 들쭉날쭉했어요 → 잘못된 추천을 늘릴 수 있어서 꺼 둬요.
  // 켜는 기준: 여러 시드·모든 유형에서 실제 받은 혜택이 줄지 않고(손해 0), 늘어나는 게 확인될 때.
  canChangeTop: false,
};
// 내 기록 조정을 잠깐 끄고 계산하기 (안전장치에서 "조정 없는 점수"를 구할 때)
function withoutModel(fn){ const keep=S.useModel; S.useModel=false; try{ return fn(); } finally{ S.useModel=keep; } }

// ---------- 기록 기간과 반영도 ----------
// 기록 기간 = 최근 30일 안에서 첫 기록 날부터 오늘까지 날 수
let _mCache=null, _mKey="";
function modelCache(d){
  const key=S.usage.length+"|"+iso(d)+"|"+(S.useModel===false?0:1);
  if(key!==_mKey){ _mCache={}; _mKey=key; }
  return _mCache;
}
function modelDays(d){
  const c=modelCache(d); if(c.days!=null) return c.days;
  const from=iso(new Date(d.getFullYear(), d.getMonth(), d.getDate()-MODEL.window)), to=iso(d);
  let first=null;
  for(const u of S.usage){ if(u.card==="현금" || u.date<from || u.date>to) continue; if(!first || u.date<first) first=u.date; }
  return (c.days = first ? Math.round((D(to)-D(first))/864e5)+1 : 0);
}
function modelWeight(d){
  if(S.useModel===false) return 0;
  const n=modelDays(d||today());
  return n<MODEL.minDays ? 0 : MODEL.wmax*n/(n+MODEL.k);
}

// ---------- ③ 카드별 하루 지출 (평균·분산) ----------
// 최근 기록 기간의 날마다 그 카드 실적 합계(실적 제외 결제는 빼요). 기록 없는 날은 0원으로 쳐요.
function dailySpend(card, d){
  const c=modelCache(d), key="ds|"+card; if(c[key]) return c[key];
  const n=modelDays(d); if(!n) return (c[key]={mean:0, sd:0, n:0});
  const to=iso(d), from=iso(new Date(d.getFullYear(), d.getMonth(), d.getDate()-n+1));
  const byDay={};
  for(const u of S.usage) if(u.card===card && u.date>=from && u.date<=to && u.counts!==false) byDay[u.date]=(byDay[u.date]||0)+u.amount;
  const vals=Object.values(byDay); while(vals.length<n) vals.push(0);
  const mean=vals.reduce((a,b)=>a+b,0)/n;
  const sd=Math.sqrt(vals.reduce((a,b)=>a+(b-mean)**2,0)/Math.max(1,n-1));
  return (c[key]={mean, sd, n});
}
// 표준정규 누적분포 (오차 1e-7 정도의 근사식)
function normCdf(z){
  const t=1/(1+0.2316419*Math.abs(z)), p=t*(0.319381530+t*(-0.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))));
  const q=Math.exp(-z*z/2)/Math.sqrt(2*Math.PI)*p;
  return z>=0 ? 1-q : q;
}
// 이 달 남은 날 동안 그 카드로 더 쓸 금액 R이 a원 이상일 확률
function pRemainAtLeast(card, a, d){
  if(a<=0) return 1;
  const dim=new Date(d.getFullYear(), d.getMonth()+1, 0).getDate(), left=dim-d.getDate();   // 오늘은 빼고 남은 날
  if(left<=0) return 0;
  const s=dailySpend(card, d), mu=s.mean*left, sd=s.sd*Math.sqrt(left);
  if(sd<1) return mu>=a ? 1 : 0;
  return 1-normCdf((a-mu)/sd);
}
// 이 결제(amount원)를 이 카드로 냈을 때, 월말에 각 실적 구간에 닿을 확률이 얼마나 오르나 × 그 구간에서 늘어나는 통합한도
//   반환: {gain: 늘어날 통합한도의 기댓값(원), p: 이 결제 덕에 어떤 구간에든 새로 닿을 확률}
function modelNextGain(cardName, amount, d, counts){
  const c=CARDS.find(x=>x.name===cardName); const tiers=(c && DATA.pools[c.pool])||[];
  if(!tiers.length || !counts) return {gain:0, p:0};
  const now=monthSpend(cardName, d);
  let gain=0, p=0, prevLim=poolLimit(c.pool, 0);
  for(const [lo,,lim] of tiers){
    if(lo<=0){ prevLim=lim; continue; }
    const dp = pRemainAtLeast(cardName, lo-now-amount, d) - pRemainAtLeast(cardName, lo-now, d);
    if(dp>0){ gain += dp*Math.max(0, lim-prevLim); p=Math.max(p, dp); }
    prevLim=lim;
  }
  return {gain, p};
}

// 설정 화면에 보여줄 한 줄 ("최근 기록 12일 · 지금 반영 14%")
function modelInfo(){
  const d=today(), n=modelDays(d), w=modelWeight(d);
  if(S.useModel===false) return "(꺼져 있어요)";
  const trial = MODEL.canChangeTop ? "" : " · 시험 중이라 1위 추천은 바꾸지 않아요";
  if(n<MODEL.minDays) return `(기록이 ${MODEL.minDays}일 이상 쌓이면 시작해요${n?` · 지금 ${n}일`:""}${trial})`;
  return `(최근 기록 ${n}일 · 반영 ${Math.round(w*100)}%, 최대 ${Math.round(MODEL.wmax*100)}%${trial})`;
}

// ---------- ② 혜택별 한 달 결제 건수 (기록 기간으로 나눠서) ----------
//   cur: 지금 방식의 한 달 건수 (60일 건수 ÷ 2), n: 60일 동안 해당 결제 건수
//   기록 기간이 30일보다 짧으면 그 기간으로 나눠서 한 달(30일) 건수로 바꿔요.
function modelPerMonth(b, d, cur, countIn){
  const w=modelWeight(d); if(!w) return cur;
  const n=modelDays(d), from=iso(new Date(d.getFullYear(), d.getMonth(), d.getDate()-n+1));
  const est=countIn(from)/n*30;
  return (1-w)*cur + w*est;
}
