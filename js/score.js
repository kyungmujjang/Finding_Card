// 어떤 카드 낼까 — 체감 가치 점수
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
  if(/메가오더|KB Pay/.test(p)) return "each";   // 매번 특정 앱(메가오더·KB Pay)으로 결제해야 하는 혜택
  if(/마이태그|인증|쿠폰|등록|외화 하나머니|해외겸용/.test(p)) return "once";
  return "none";
}
// 받는 형태 가중치. 기본값(SCORE)에 설문 결과(survey.js userWeights)를 더한 값을 써요.
function formWeight(f){
  const W=userWeights();
  let w=W.form[f]??1;
  if(S.noPoints && (f==="point"||f==="partner")) w-=SCORE.noPointsCut;
  return w;
}
function itemWeight(b){
  const prep=prepOf(b);
  const W=userWeights();   // 설문으로 조정된 수고 계수
  return formWeight(formOf(b)) * (b.check?SCORE.check:1) * (prep==="each"?W.effortEach:prep==="once"?W.effortOnce:1);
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
  const futNow = (r.counts && r.nm && r.nm.gain>0) ? r.nm.gain*use : 0;
  const w = modelWeight(d);
  const mg = (w && r.counts && r.nm) ? modelNextGain(r.card.name, r.nm.after-r.nm.before, d, r.counts) : {gain:0, p:0};
  const futModel = mg.gain*use;
  const fut = (1-w)*futNow + w*futModel;
  // α(기회비용 반영도)와 β(다음 달 가치 반영도)도 설문 결과로 사람마다 조금씩 달라요
  const W=userWeights();
  const score = eff - W.alpha*opp + W.beta*fut;
  return {score, eff, opp, oppInfo, fut, futNow, futModel, w, parts:nominalForms};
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
    why.push(`${lead.card.short} 혜택은 ${per} ${o.lim}회뿐이라, 평소 결제(혜택 약 ${won(o.typical)}원)를 위해 아껴두는 게 나아요`);
  }
  if(top.sc.fut>0 && top.nm && top.nm.gain>0) why.push(`${top.card.short}로 내면 다음 달 통합한도가 ${won(top.nm.gain)}원 올라가요`);
  else if(top.sc.fut>0) why.push(`최근 기록을 보면 ${top.card.short}는 이번 달 실적 구간에 가까워서, 이 결제가 다음 달 통합한도에 도움이 될 수 있어요 (내 기록 기준 예측)`);
  if(!why.length) return "";
  return `금액은 ${lead.card.short}가 ${won(lead.total-top.total)}원 더 많지만, ${why.join(". ")}. 그래서 ${top.card.short} 카드를 추천해요.`;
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
