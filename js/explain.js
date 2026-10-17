// 어떤 카드 낼까 — 혜택 설명
// 가계부에서 기록을 누르면, 어떤 혜택을 어떤 조건으로 받았는지(또는 왜 못 받았는지) 보여줘요.

function benefitName(b){
  const card=(CARDS.find(c=>c.name===b.card)||{short:b.card}).short;
  const amt = b.rate ? `${Math.round(b.rate*100)}%` : b.fixed ? `${won(b.fixed)}원` : "";
  const merch = String(b.merch||"").replace(/\(.*?\)/g,"").trim();
  return `${card} ${b.grp} · ${merch} ${amt}`.trim();
}
function benefitConds(b, d){
  const c=[], sal=salaryAt(b), perf=String(b.perf||"없음");
  if(perf==="없음") c.push("실적 조건 없음");
  else if(perf.includes("현역병")) c.push("현역병 인정 또는 급여이체");
  else if(perf.includes("급여이체")) c.push("군 급여이체");
  else c.push(`지난달 실적 ${perf}${b.perf_sal_free?" (급여이체 시 면제)":""}`);
  if(b.min) c.push(`${man(b.min)} 이상 결제`);
  if(b.under) c.push(`${man(b.under)} 미만 결제`);
  if(b.per_max) c.push(`건당 최대 ${won(b.per_max)}원`);
  for(const [f,lab] of [["day_cnt","하루"],["mon_cnt","월"],["q_cnt","분기"],["yr_cnt","연"]]){
    let lim=b[f]; if(sal && b[f+"_sal"]!=null) lim=b[f+"_sal"];
    if(lim) c.push(lim>=9999 ? `${lab} 횟수 제한 없음` : `${lab} ${lim}회${b.cnt_ids?" (같은 묶음 합산)":""}`);
  }
  if(b.day_lim) c.push(`하루 ${won(b.day_lim)}원 한도`);
  if(b.mon_lim) c.push(`월 ${won(b.mon_lim)}원 한도`);
  if(b.pool){ const lim=poolLimit(b.pool, perfFor(b.card,d)); c.push(`통합한도 ${b.pool.replace(/_/g," ")} (이번 달 ${won(lim)}원)`); }
  if(b.date) c.push(b.date);
  if(b.until) c.push(`${b.until}까지`);
  if(b.pay) c.push(b.pay);
  return c;
}
// 이 기록보다 앞선 기록만 있는 상태에서 다시 계산 (그때 기준 한도·횟수로)
function replayBefore(u, fn){
  const all=S.usage;
  const order=all.map((x,i)=>[x,i]).sort((a,b)=>a[0].date.localeCompare(b[0].date)||a[1]-b[1]).map(x=>x[0]);
  S.usage=order.slice(0, order.indexOf(u));
  try{ return fn(); } finally { S.usage=all; }
}
function evalCard(u, cardName){
  const f=findBenefits(u.place);
  const list=(f.list||DATA.benefits.filter(b=>b.cat===u.cat && genericOK(b))).filter(b=>b.card===cardName);
  if(!list.length) return {value:0, combo:[], results:[]};
  const d=D(u.date), results=list.map(b=>calc(b,u.amount,d,u.cuEvent));
  const combo=bestForCard(results,u.amount,d,u.cuEvent);
  return {value:combo.reduce((t,x)=>t+x.value,0), combo, results};
}
function renderWhy(u){
  const box=$("f-why");
  if(!u || u.card==="현금"){ box.hidden=true; return; }
  const d=D(u.date);
  let h="";
  if(u.items && u.items.length){
    h+=`<b>받은 혜택 ${won(u.value)}원</b>`;
    u.items.forEach(it=>{
      const b=BMAP[it.id]; if(!b) return;
      const p=payoutOf(b,u.date);
      const how = p.k==="instant" ? "결제할 때 바로 할인" : p.k==="point" ? "포인트 적립" : `${p.how}${p.eta?` · ${md(p.eta)}`:""}`;
      h+=`<div class="it"><span class="nm">${esc(benefitName(b))}</span><span class="v">${won(it.value)}원 · ${esc(how)}</span>
        <small>조건: ${esc(benefitConds(b,d).join(" · "))}</small>${b.check?`<small class="warn">확인 필요: ${esc(b.check)}</small>`:""}</div>`;
    });
    if(u.manual) h+=`<small>받은 혜택 금액은 직접 고친 값이에요.</small>`;
  } else {
    const r=replayBefore(u,()=>evalCard(u,u.card));
    let why=[...new Set(r.results.map(x=>x.why).filter(Boolean))];
    const real=why.filter(w=>!/이상 결제부터|미만만/.test(w));  // 금액 구간이 안 맞는 혜택은 이유에서 빼기
    why=(real.length?real:why).slice(0,3);
    h+=`<b>받은 혜택 없음</b>`;
    h+= why.length ? `<div class="it"><small>이유: ${esc(why.join(" / "))}</small></div>` : `<div class="it"><small>${esc(payName(u.card))} 카드에는 이 사용처 혜택이 없어요.</small></div>`;
    if(u.manual && u.value) h+=`<small>받은 혜택 ${won(u.value)}원은 직접 입력한 값이에요.</small>`;
  }
  // 다른 카드였다면
  const alt=replayBefore(u,()=>myCards().filter(c=>c.name!==u.card).map(c=>({c, ...evalCard(u,c.name)})))
    .filter(x=>x.value>(u.value||0)).sort((a,b)=>b.value-a.value)[0];
  if(alt) h+=`<div class="tip">${esc(alt.c.short)} 카드로 냈다면 ${won(alt.value)}원 받을 수 있었어요 (${esc(benefitName(alt.combo[0].b))})</div>`;
  box.innerHTML=h; box.hidden=false;
}
