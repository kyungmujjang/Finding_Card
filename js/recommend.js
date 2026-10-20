// 어떤 카드 낼까 — 추천
// 가진 카드들의 혜택을 비교해 순위를 매겨요. 동점이면 다음 달 통합한도가 더 오르는 카드를 앞에 둬요.

// ---------- 실적 (동점 처리용) ----------
function monthSpend(card, d){
  const m=iso(d).slice(0,7);
  const base = (S.baseMonth===null || S.baseMonth===m) ? (S.base[card]||0) : 0;
  return base + S.usage.filter(u=>u.card===card && u.date.startsWith(m) && u.counts!==false).reduce((t,u)=>t+u.amount,0);
}
function countsForPerf(card, list){ // KB는 후불교통 이용액이 실적에서 빠짐
  return !(card==="KB국민 나라사랑" && list.some(b=>b.cat==="대중교통"));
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

// ---------- 추천 ----------
let last=null, lastFromVoice=false;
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
    const list=[...base, ...universalFor(c.name).filter(b=>!base.includes(b))];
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
  rank.forEach(r=>{ r.counts=countsForPerf(r.card.name, r.list); r.nm=nextMonthGain(r.card.name, amount, d, r.counts); r.sc=scoreCard(r,d); });
  if(S.scoreMode==="amount") rank.sort((a,b)=> b.total-a.total || b.nm.gain-a.nm.gain || a.nm.gap-b.nm.gap);
  else rank.sort((a,b)=> b.sc.score-a.sc.score || b.total-a.total || b.nm.gain-a.nm.gain || a.nm.gap-b.nm.gap);
  if(tied.length>1 && rank[0].total===top && (S.scoreMode==="amount" || rank.filter(r=>r.total===top && Math.abs(r.sc.score-rank[0].sc.score)<0.5).length>1)) res.tie = tied.length;
  res.reason = S.scoreMode==="amount" ? "" : scoreReason(rank);
  res.rank=rank; res.top=rank[0].total;
  return res;
}
