// 어떤 카드 낼까 — 추천
// 가진 카드들의 혜택을 비교해 순위를 매겨요. 동점이면 다음 달 통합한도가 더 오르는 카드를 앞에 둬요.

// ---------- 실적 (동점 처리용) ----------
function monthSpend(card, d){
  const m=iso(d).slice(0,7);
  const base = (S.baseMonth===null || S.baseMonth===m) ? (S.base[card]||0) : 0;
  return base + S.usage.filter(u=>u.card===card && u.date.startsWith(m) && u.counts!==false).reduce((t,u)=>t+u.amount,0);
}
// 이 결제가 카드 실적에 들어가는지 (실적 제외 분류는 alerts.js의 PERF_EXCLUDE)
//   place : 사용처 이름, combo : 이 결제에서 받는 혜택 (noperf 혜택을 받으면 실적에서 빠져요. 예: 더넥스트 특화 서비스)
function countsForPerf(card, list, cat, place, combo){
  if(perfExcluded(card, cat, place)) return false;
  if(list.some(b=>b.card===card && !b.all && perfExcluded(card, b.cat, b.merch))) return false;
  return !(combo||[]).some(x=>x.b.noperf && x.value>0);
}
function tierInfo(card, spend){
  const c=CARDS.find(x=>x.name===card); const tiers=DATA.pools[c.pool]||[];
  const now = poolLimit(c.pool, spend);
  const next = tiers.find(([lo])=>lo>spend);
  return {limit:now, nextAt: next?next[0]:null, nextLimit: next?next[2]:null};
}
function nextMonthGain(card, amount, d, counts){
  const before = monthSpend(card,d), after = before + (counts?amount:0);
  const a=tierInfo(card,before), b=tierInfo(card,after);
  return {before, after, gain:b.limit-a.limit, limBefore:a.limit, limAfter:b.limit, gap: b.nextAt? b.nextAt-after : Infinity, nextAt:b.nextAt, nextLimit:b.nextLimit};
}

// 체감 점수 차이가 작으면(SCORE.band 안) 실제로 받는 금액이 큰 카드를 앞에 둬요.
// 예: PX 8천원 — IBK 1,200원(조건 확인 필요라 체감 960원)이 신한 1,000원보다 뒤로 밀리지 않게.
// 체감 점수는 "확실히 더 나은" 경우에만 금액 순서를 뒤집어요.
function keepCloseByAmount(rank){
  const close=(a,b)=> a.sc.score-b.sc.score < SCORE.band*Math.max(a.sc.score,b.sc.score,1);
  for(let moved=true, guard=0; moved && guard<rank.length*rank.length; guard++){
    moved=false;
    for(let i=0;i+1<rank.length;i++){ const a=rank[i], b=rank[i+1];
      if(b.total>a.total && close(a,b)){ rank[i]=b; rank[i+1]=a; moved=true; } }
  }
}

// ---------- 추천 ----------
let last=null, lastFromVoice=false, _appProbe=false;
function recommend(text){
  text=fixSpeech(text);
  const pd=parseDate(text, today());
  const d=pd.date;
  const {place, amount:am} = parseQuery(pd.rest);
  const amount = am ?? 10000;
  const found = findBenefits(place);
  const res = {text, place, amount, assumed: am==null, label:found.label||place, d, cat: inferCat(place)};
  if(!place){ res.error="어디서 쓰는지 알려주세요. 예: 스타벅스 1만원"; return res; }
  res.unknown = !found.list && !found.known;
  res.branded = (found.branded||[]).filter(b=>myCards().some(c=>c.name===b.card));
  const rank = myCards().map(c=>{
    // 이 사용처에 맞는 혜택 + 카드의 기본 혜택(모든 가맹점 1% 등)
    const base=(found.list||[]).filter(b=>b.card===c.name);
    const list=[...base, ...universalFor(c.name, res.cat).filter(b=>!base.includes(b))];
    if(!list.length) return {card:c, total:0, combo:[], why: found.list?"해당 혜택 없음":"", list};
    const results=list.map(b=>calc(b,amount,d,false));
    const combo=bestForCard(results,amount,d,false);
    if(results.some(r=>r.event)) res.eventNote=true;
    const total=combo.reduce((t,x)=>t+x.value,0);
    const why = combo.length?"":[...new Set(results.map(r=>r.why).filter(Boolean))].join(" / ");
    return {card:c,total,combo,why,list,results};   // results: 혜택별 계산 결과 (못 받은 이유 확인용)
  });
  // 동점이면 다음 달 혜택(통합한도)이 더 커지는 카드 우선
  const top = Math.max(...rank.map(r=>r.total));
  const tied = rank.filter(r=>r.total===top);
  rank.forEach(r=>{ r.counts=countsForPerf(r.card.name, r.list, res.cat, res.place, r.combo); r.nm=nextMonthGain(r.card.name, amount, d, r.counts); r.sc=scoreCard(r,d); });
  if(S.scoreMode==="amount") rank.sort((a,b)=> b.total-a.total || b.nm.gain-a.nm.gain || a.nm.gap-b.nm.gap);
  else { rank.sort((a,b)=> b.sc.score-a.sc.score || b.total-a.total || b.nm.gain-a.nm.gain || a.nm.gap-b.nm.gap); keepCloseByAmount(rank); }
  if(tied.length>1 && rank[0].total===top && (S.scoreMode==="amount" || rank.filter(r=>r.total===top && Math.abs(r.sc.score-rank[0].sc.score)<0.5).length>1)) res.tie = tied.length;
  res.reason = S.scoreMode==="amount" ? "" : scoreReason(rank);
  res.rank=rank; res.top=rank[0].total;
  // 결제 앱(KB Pay 등)을 쓰면 더 받는 경우 알려주기 — 1위는 바꾸지 않고 안내만 해요
  if(!_appProbe){
    for(const app of PAY_APPS){
      if(usesApp(app.id) || !rank.some(r=>(r.results||[]).some(x=>x.needApp===app))) continue;
      const keep=S.payApps; _appProbe=true;
      try{ S.payApps={...(keep||{}), [app.id]:true}; const alt=recommend(text);
        const a=alt.rank && alt.rank[0];
        if(a && a.total>res.top) res.appHint={app, card:a.card, total:a.total, more:a.total-res.top};
      } finally { S.payApps=keep; _appProbe=false; }
    }
  }
  // 이번 결제로 1위 카드 혜택의 이번 달(분기·올해) 한도·횟수가 끝나는지: 결제했다고 치고 한 번 더 계산해 봐요
  const w=rank[0];
  if(!_appProbe && w && w.total>=100){
    const keepU=S.usage; _appProbe=true;
    try{
      S.usage=[...keepU, {id:"_probe", date:iso(d), card:w.card.name, place:res.label, cat:res.cat, amount, value:w.total,
        items:w.combo.map(x=>({id:x.b.id,pool:x.b.pool||null,value:x.value})), counts:w.counts}];
      const alt=recommend(text), again=alt.rank && alt.rank.find(r=>r.card.name===w.card.name);
      const main=w.combo[0], after=again && (again.results||[]).find(r=>r.b.id===main.b.id);
      // 같은 결제를 한 번 더 하면 이 카드가 절반도 못 받는지 (한도·횟수 때문에). 0원이면 "끝나요", 아니면 "N원만 남아요"
      const lim = after && after.limit;
      if(again && again.total < w.total*0.5 && lim && lim.used>0){
        const nx = alt.rank.find(r=>r.card.name!==w.card.name && r.total>0);
        res.limitEnd={what: res.label, when: PERIOD_WORD[lim.period]||"이번 달", left: again.total,
          next: nx && nx.total>again.total ? nx.card : null, nextTotal: nx ? nx.total : 0, reset: resetDay(lim.period, d)};
      }
    } finally { S.usage=keepU; _appProbe=false; }
  }
  return res;
}
