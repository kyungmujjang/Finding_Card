// 맞후임 — 추천
// 가진 카드들의 혜택을 비교해 순위를 매겨요. 동점이면 다음 달 통합한도가 더 오르는 카드를 앞에 둬요.

// ---------- 실적 (동점 처리용) ----------
function monthSpend(card, d){
  const m=iso(d).slice(0,7);
  const base = (S.baseMonth===null || S.baseMonth===m) ? (S.base[card]||0) : 0;
  return base + S.usage.filter(u=>u.card===card && u.date.startsWith(m) && u.counts!==false).reduce((t,u)=>t+u.amount,0);
}
// 이 결제가 카드 실적에 들어가는지 (실적 제외 분류는 alerts.js의 PERF_EXCLUDE)
//   place : 사용처 이름, combo : 이 결제에서 받는 혜택 (noperf 혜택을 받으면 실적에서 빠져요. 지금 나라사랑카드 4장엔 없어요)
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
// 결제 후 이번 달 실적에서 "다음 실적 조건"까지 남은 금액 (동점일 때 실적을 어느 카드에 쌓을지 정하는 데 써요, 2026-11)
//   예전엔 통합한도 구간(DATA.pools)만 봐서, 이번 달 실적이 다 0원이면 신한·하나·KB가 모두 10만원으로 같아
//   늘 카드 목록 첫 번째(신한)가 나왔어요. 혜택 줄마다 붙은 조건("지난달 실적 8만원 이상", score.js perfLevelsOf)도 같이 봐요.
//   반환: {gap: 남은 금액(조건이 없으면 Infinity), level: 다음 조건 금액}
function perfGapOf(card, after){
  const c=CARDS.find(x=>x.name===card)||{};
  const levels=[...perfLevelsOf(card), ...(DATA.pools[c.pool]||[]).map(t=>t[0])].filter(L=>L>after);
  if(!levels.length) return {gap:Infinity, level:null};
  const level=Math.min(...levels); return {gap:level-after, level};
}

// 체감 점수 차이가 작으면(SCORE.band 안) 실제로 받는 금액이 큰 카드를 앞에 둬요.
// 예: PX 8천원 — IBK 1,200원(조건 확인 필요라 체감 960원)이 신한 1,000원보다 뒤로 밀리지 않게.
// 체감 점수는 "확실히 더 나은" 경우에만 금액 순서를 뒤집어요.
//   key: 어떤 점수로 볼지 (기본은 r.sc, 내 기록 조정 없이 볼 때는 r.sc0)
function keepCloseByAmount(rank, key=r=>r.sc){
  const close=(a,b)=> key(a).score-key(b).score < SCORE.band*Math.max(key(a).score,key(b).score,1);
  for(let moved=true, guard=0; moved && guard<rank.length*rank.length; guard++){
    moved=false;
    for(let i=0;i+1<rank.length;i++){ const a=rank[i], b=rank[i+1];
      if(b.total>a.total && close(a,b)){ rank[i]=b; rank[i+1]=a; moved=true; } }
  }
}

// ---------- 추천 ----------
let last=null, lastFromVoice=false, _probe=false;   // _probe: "결제했다고 치고" 한 번 더 계산하는 중 (안에서 또 부르지 않게)
// opt.date: 이 날짜로 계산 (카드 추천 첫 안내 recotour.js가 입대 전 사람에게 "입대일에 쓰면"을 보여줄 때만 써요)
// 몇 장·몇 명인지 ("CGV 2장 3만원", "영화 두 장 3만원") → {qty, rest(그 말을 뺀 문장)}. 가격고정 혜택(CGV 6천원) 계산에 써요 (2026-11)
//   숫자 바로 뒤에 장·매·명이 올 때만 봐요 ("명동"처럼 숫자 없는 낱말은 그대로)
const QTY_WORDS = {"한":1, "두":2, "세":3, "네":4, "다섯":5};
function parseQty(text){
  const m=String(text).match(/(^|\s)(\d{1,2}|한|두|세|네|다섯)\s*(장|매|명)(?=\s|$)/);
  if(!m) return {qty:null, rest:text};
  const qty = QTY_WORDS[m[2]] || +m[2];
  return {qty: qty>0 ? qty : null, rest:(text.slice(0,m.index)+m[1]+text.slice(m.index+m[0].length)).replace(/\s+/g," ").trim()};
}
function recommend(text, opt){
  text=fixSpeech(text);
  const pd=parseDate(text, today());
  const d=(opt && opt.date) || pd.date;
  const pq=parseQty(pd.rest);
  const {place, amount:am} = parseQuery(pq.rest);
  const amount = am ?? 10000;
  const found = findBenefits(place);
  // 분류로만 찾았으면(동네 세탁소 → 생활, 치킨 → 외식) 화면·기록엔 사용자가 말한 이름을 그대로 써요 (2026-11).
  //   예전엔 "생활 30,000원"으로 나오고 가계부에도 "생활"로 남아서 어디서 쓴 건지 알 수 없었어요.
  //   가맹점으로 찾은 경우(스벅 → 스타벅스)는 지금처럼 가맹점 이름을 써요
  //   분류 낱말 그대로 말했을 때도 사용자가 쓴 모양 그대로 ("PC방"이 사전 낱말 "pc방"으로 바뀌어 나왔어요, 2026-11 사용자 테스트)
  const label = found.mode==="cat" ? place : (found.label||place);
  const res = {text, place, amount, assumed: am==null, label, d, cat: inferCat(place), qty: pq.qty};
  if(!place){ res.error="어디서 쓰는지 알려주세요. 예: 스타벅스 1만원"; return res; }
  res.unknown = !found.list && !found.known;
  res.branded = (found.branded||[]).filter(b=>myCards().some(c=>c.name===b.card));
  const rank = myCards().map(c=>{
    // 이 사용처에 맞는 혜택 + 카드의 기본 혜택(모든 가맹점 1% 등)
    const base=(found.list||[]).filter(b=>b.card===c.name);
    const list=[...base, ...universalFor(c.name, res.cat).filter(b=>!base.includes(b))];
    if(!list.length) return {card:c, total:0, combo:[], why: found.list?"해당 혜택 없음":"", list};
    const results=list.map(b=>calc(b,amount,d,false,res.qty));
    const combo=bestForCard(results,amount,d,false);
    if(results.some(r=>r.event)) res.eventNote=true;
    const total=combo.reduce((t,x)=>t+x.value,0);
    const why = combo.length?"":whyLine(results);
    return {card:c,total,combo,why,list,results};   // results: 혜택별 계산 결과 (못 받은 이유 확인용)
  });
  // 동점이면 다음 달 혜택(통합한도)이 더 커지는 카드 우선
  const top = Math.max(...rank.map(r=>r.total));
  const tied = rank.filter(r=>r.total===top);
  // sc0: 내 기록 조정(model.js) 없이 본 점수. 조정이 꺼져 있거나 기록이 짧으면 sc와 같아요.
  const mw = S.scoreMode==="amount" ? 0 : modelWeight(d);
  rank.forEach(r=>{ r.counts=countsForPerf(r.card.name, r.list, res.cat, res.place, r.combo); r.nm=nextMonthGain(r.card.name, amount, d, r.counts);
    r.pg = r.counts ? perfGapOf(r.card.name, r.nm.after) : {gap:Infinity, level:null}; r.sc=scoreCard(r,d);
    r.sc0 = mw ? withoutModel(()=>scoreCard(r,d)) : r.sc; });
  // 같은 점수·같은 금액이면: 다음 달 통합한도 → 실적 채우기로 살아나는 혜택 → 다음 구간까지 가까운 순
  // 실적 채우기는 기록을 믿을 수 있을 때만 써요. 못 믿는 정보로 동점 순서를 정해도 시뮬레이션에서 가끔 손해였어요.
  const fillRaw = r => (r.sc && r.sc.fill && r.sc.fill.trusted) ? r.sc.fill.raw : 0;
  //   그다음은 이 결제가 실적에 들어가는 카드 → 사용자가 고른 "실적 모을 카드"(설정 S.mainCard) → 다음 실적 조건까지 가까운 카드(perfGapOf) 순이에요
  const isMain = r => S.mainCard && r.card.name===S.mainCard ? 1 : 0;
  const byPerf = (a,b)=> (b.counts?1:0)-(a.counts?1:0) || isMain(b)-isMain(a) || a.pg.gap-b.pg.gap || a.nm.gap-b.nm.gap;
  const byScore = key => (a,b)=> key(b).score-key(a).score || b.total-a.total || b.nm.gain-a.nm.gain || fillRaw(b)-fillRaw(a) || byPerf(a,b);
  if(S.scoreMode==="amount") rank.sort((a,b)=> b.total-a.total || b.nm.gain-a.nm.gain || byPerf(a,b));
  else { rank.sort(byScore(r=>r.sc)); keepCloseByAmount(rank); }
  // 잘못된 추천을 줄이는 안전장치: 내 기록 조정(예측)이 1위를 바꿀 수 있는 건 아래 둘을 모두 지킬 때뿐이에요.
  //   ① 새 1위가 원래 1위보다 "지금 받는 금액"이 적지 않을 것 (예측 때문에 지금 덜 받는 카드를 추천하지 않기)
  //   ② 조정 없이 본 점수 차이가 MODEL.guard(30원 또는 5%) 안일 것 (원래 거의 비슷한 카드들 사이에서만)
  // 하나라도 어기면 조정 없는 순서로 되돌려요. 예측이 틀려도 "지금 확실히 더 받는 카드"를 놓치지 않게요.
  // 그리고 지금은 관찰 모드(MODEL.canChangeTop=false)라 위 둘을 지켜도 1위는 바꾸지 않아요 (res.modelWould에 남기기만).
  // (시뮬레이션에서 ①이 없을 때, 예측으로 1위가 바뀐 결제의 일부가 실제로 손해였어요)
  if(mw){
    const base=[...rank].sort(byScore(r=>r.sc0)); keepCloseByAmount(base, r=>r.sc0);
    if(base[0]!==rank[0]){
      const gap=base[0].sc0.score-rank[0].sc0.score;
      if(rank[0].total < base[0].total || gap > Math.max(MODEL.guardWon, MODEL.guardPct*Math.abs(base[0].sc0.score))){ rank.splice(0, rank.length, ...base); res.modelGuard=true; }
      else if(!MODEL.canChangeTop){ res.modelWould={from:base[0].card.name, to:rank[0].card.name}; rank.splice(0, rank.length, ...base); }
      else res.modelChanged={from:base[0].card.name, fromTotal:base[0].total};   // 비슷한 카드 사이에서 조정이 1위를 정했어요 (원래 1위)
    }
    // 조정 없는 순서를 쓰는 경우(관찰 모드·안전장치)에는 화면 설명("체감 ○원", 순위가 바뀐 이유)과 저장하는 선택지도
    // 조정 없는 점수로 맞춰요. 안 그러면 "최근 기록을 보면…" 같은 이유가 실제 순위와 다르게 나올 수 있어요.
    // 예측이 섞인 점수는 r.scModel에 남겨 둬요 (시뮬레이터·나중 분석용).
    if(!MODEL.canChangeTop || res.modelGuard) rank.forEach(r=>{ r.scModel=r.sc; r.sc=r.sc0; });
  }
  // 실적 채우기 안내: 기록을 못 믿어서 점수에 안 넣었지만, 넣었다면 1위였을 카드가 있으면 한 줄로 알려줘요 (ui.js)
  if(S.scoreMode!=="amount"){
    const beta=SCORE.beta;
    const h=rank.slice(1).find(r=>r.sc.fill && !r.sc.fill.trusted && r.sc.score + beta*r.sc.fill.raw*r.sc.fill.factor > rank[0].sc.score);
    if(h) res.fillHint={card:h.card, level:h.sc.fill.level, now:h.nm.before, raw:h.sc.fill.raw, coverage:h.sc.fill.coverage};
  }
  if(tied.length>1 && rank[0].total===top && (S.scoreMode==="amount" || rank.filter(r=>r.total===top && Math.abs(r.sc.score-rank[0].sc.score)<0.5).length>1)) res.tie = tied.length;
  res.reason = S.scoreMode==="amount" ? "" : scoreReason(rank);
  res.rank=rank; res.top=rank[0].total;
  if(!_probe) res.split = splitPlan(rank, amount, d);
  // 이번 결제로 1위 카드 혜택의 이번 달(분기·올해) 한도·횟수가 끝나는지: 결제했다고 치고 한 번 더 계산해 봐요
  const w=rank[0];
  if(!_probe && w && w.total>=100){
    const keepU=S.usage; _probe=true;
    try{
      S.usage=[...keepU, {id:"_probe", date:iso(d), card:w.card.name, place:res.label, cat:res.cat, amount, value:w.total,
        items:w.combo.map(x=>({id:x.b.id,pool:x.b.pool||null,value:x.value})), counts:w.counts}];
      const alt=recommend(text), again=alt.rank && alt.rank.find(r=>r.card.name===w.card.name);
      const main=w.combo[0], after=again && (again.results||[]).find(r=>r.b.id===main.b.id);
      // 같은 결제를 한 번 더 하면 이 카드가 절반도 못 받는지 (한도·횟수 때문에). 0원이면 "끝나요", 아니면 "N원만 남아요"
      const lim = after && after.limit;
      if(again && again.total < w.total*0.5 && lim && lim.used>0){
        const nx = alt.rank.find(r=>r.card.name!==w.card.name && r.total>0);
        // 하루 한도에 걸렸는데 이번 달 한도까지 같이 끝났는지: 내일 같은 결제를 해 봐요 (같은 달일 때만).
        //   예전엔 하루 한도만 보고 "결제 후 오늘 한도 끝"이라 했는데, 실제론 이번 달 한도도 끝나서 내일도 0원이었어요 (2026-11 사용 후기, 하나 PX 10/5)
        let period=lim.period;
        const tmr=resetDay("day", d);
        if(period==="day" && tmr.getMonth()===d.getMonth()){
          const alt2=recommend(text, {date:tmr}), again2=alt2.rank && alt2.rank.find(r=>r.card.name===w.card.name);
          if(again2 && again2.total < w.total*0.5) period="month";
        }
        res.limitEnd={what: res.label, when: PERIOD_WORD[period]||"이번 달", left: again.total,
          next: nx && nx.total>again.total ? nx.card : null, nextTotal: nx ? nx.total : 0, reset: resetDay(period, d)};
      }
    } finally { S.usage=keepU; _probe=false; }
  }
  return res;
}

// ---------- 나눠 결제 (2026-11) ----------
// 같은 금액을 카드 여러 장으로 나눠 내면 더 받는 경우가 있어요. 쓰는 돈은 그대로라 소비를 부추기지 않아요.
//   예: PX 3만원 — 신한 한 장이면 3만원 이상 20% = 6,000원, 하나 1.7만원(30%, 월 5천원 한도) + IBK 1.3만원(15%) = 6,950원
//   카드마다 혜택이 "건당 1천원까지", "월 5천원까지", "3만원 이상부터"처럼 금액 구간이 있어서 생겨요.
// 경우의 수를 모두 보여줘요 (2026-11 사용자 결정, 예전엔 가장 좋은 것 하나만·500원/10% 이상일 때만 보였어요):
//   혜택이 있는 카드 2장·3장·4장의 모든 묶음마다 가장 많이 받게 나누는 방법 하나씩. 한 장보다 덜 받는 묶음도 보여주고 차이를 적어요.
//   나누는 금액은 1천원 단위(금액이 크면 60칸)이고, 묶음 안의 카드는 모두 혜택을 받아야 해요(0원인 카드는 그 카드를 뺀 묶음과 같아서).
//   한도·횟수를 다 쓴 카드(예: 하나 PX 이번 달 5천원 다 받음)는 calc가 0원을 주니 묶음에 안 들어가요.
// 찾는 방법: 묶음마다 "앞 카드에 x원, 나머지를 뒤 카드들에" 를 기억하며(memo) 다 따져 봐요. 카드 4장·60칸이라 수십 ms 안에 끝나요.
//   ⚠ 횟수·한도를 여러 장 쓰게 되는 건 점수(기회비용)에 안 넣었어요. 그래서 1위 추천은 그대로 두고 접힌 목록으로만 보여줘요
const SPLIT = { maxSteps:60, minAmount:2000 };
function splitPlan(rank, amount, d){
  if(amount<SPLIT.minAmount) return null;
  // 가격고정(CGV 6천원 관람권)은 표를 사는 값이라 금액을 카드 두 장으로 나눌 수 없어요 (2026-11 사용자 테스트: "+14,500원"이 나왔어요)
  if(rank.some(r=>(r.combo||[]).some(x=>isPriceFixed(x.b)))) return null;
  const cards=rank.filter(r=>r.list && r.list.length);
  if(cards.length<2) return null;
  const best1=Math.max(0, ...rank.map(r=>r.total));
  const step=Math.max(1000, Math.ceil(amount/SPLIT.maxSteps/1000)*1000);
  const memo=new Map();
  const valueAt=(r, amt)=>{ const k=r.card.name+"|"+amt; if(memo.has(k)) return memo.get(k);
    const results=r.list.map(b=>calc(b, amt, d, false)), combo=bestForCard(results, amt, d, false);
    const v={value:combo.reduce((t,x)=>t+x.value,0), combo}; memo.set(k,v); return v; };
  // group의 카드들(i번째부터)로 amt원을 나눠 낼 때 가장 많이 받는 방법. 모든 카드가 1칸(step) 이상, 혜택 0원보다 커야 해요
  const bestSplit=(group, i, amt, m)=>{
    const key=i+"|"+amt; if(m.has(key)) return m.get(key);
    let top=null;
    if(i===group.length-1){ const v=valueAt(group[i], amt); if(v.value>0) top={total:v.value, parts:[{card:group[i].card, amount:amt, value:v.value, combo:v.combo}]}; }
    else for(let x=step; x<=amt-step*(group.length-1-i); x+=step){
      const v=valueAt(group[i], x); if(!(v.value>0)) continue;
      const rest=bestSplit(group, i+1, amt-x, m); if(!rest) continue;
      const total=v.value+rest.total;
      if(!top || total>top.total) top={total, parts:[{card:group[i].card, amount:x, value:v.value, combo:v.combo}, ...rest.parts]};
    }
    m.set(key, top); return top;
  };
  const options=[];
  const n=cards.length;
  for(let mask=1; mask<(1<<n); mask++){
    const group=cards.filter((_,k)=>mask & (1<<k));
    if(group.length<2 || amount<step*group.length) continue;
    const top=bestSplit(group, 0, amount, new Map());
    if(!top) continue;
    top.parts.sort((p,q)=>q.amount-p.amount);
    options.push({...top, gain: top.total-best1});
  }
  if(!options.length) return null;
  // 많이 받는 순, 같으면 카드 수가 적은 순 (계산대에서 덜 번거롭게)
  options.sort((a,b)=>b.total-a.total || a.parts.length-b.parts.length);
  return {best1, options};
}

// 혜택 0원인 카드 줄의 "왜 못 받는지" 한 줄 (2026-11)
//   예전엔 혜택 줄마다 이유를 다 이어 붙여서 "지난달 실적 0원 (기준 8만원) / 행사상품일 때만 / 지난달 실적 0원 (기준 25만원)"처럼
//   같은 말이 겹쳐 나왔어요. 그래서
//     - 실적 부족 이유는 하나로 합치고 가장 낮은 기준만 보여줘요 (그 금액부터 혜택이 생기니까)
//     - 실적 이유를 맨 앞에, 나머지 이유는 1개까지만 (전부 보려면 "혜택 조건 모두 보기")
function whyLine(results){
  const all=[...new Set(results.map(r=>r.why).filter(Boolean))];
  const perf=all.map(w=>w.match(/^지난달 실적 (.+?) \(기준 (.+?)\)$/)).filter(Boolean);
  const toWon=t=>{ const m=String(t).match(/([\d.]+)만원/); return m ? +m[1]*10000 : +String(t).replace(/[^\d]/g,"")||0; };
  const low=perf.sort((a,b)=>toWon(a[2])-toWon(b[2]))[0];
  const rest=all.filter(w=>!/^지난달 실적 .+\(기준 /.test(w));
  return [low ? `지난달 실적 ${low[1]} (${low[2]}부터 혜택)` : null, ...rest].filter(Boolean).slice(0,2).join(" / ");
}
