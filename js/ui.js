// 어떤 카드 낼까 — 추천 결과 화면과 기록하기

// ---------- 화면 ----------
function renderResult(res){
  const el=$("result"); last=res;
  if(!res){ el.innerHTML=""; return; }
  if(res.error){ el.innerHTML=`<p class="hint err">${res.error}</p>`; return; }
  const q=`<div class="query">${iso(res.d)!==iso(today())?md(iso(res.d))+" · ":""}${esc(res.label)} ${won(res.amount)}원${res.assumed?" (금액을 못 들어서 1만원으로 계산)":""}</div>`;
  if(res.unknown){
    el.innerHTML=q+`<div class="slab none"><div class="name">"${esc(res.place)}"은(는) 혜택 목록에 없는 곳이에요</div><div class="amt">혜택 없음</div><div class="what">가진 카드 모두 할인이 없어요. 가계부에는 '기타'로 기록할 수 있어요.</div></div>
      <div class="rec">${[...myCards().map(c=>c.name),"현금"].map(n=>`<button data-pay="${n}">${payName(n)}로 기록</button>`).join("")}</div>`;
    el.querySelectorAll("[data-pay]").forEach(b=>b.onclick=()=>pay(b.dataset.pay));
    return;
  }
  const w=res.rank[0], c=w.card;
  let slab, notes=[], tie="";
  if(res.top>0){
    const names=w.combo.map(x=>`${String(x.b.merch).replace(/\(.*?\)/g,"").trim()} ${x.b.rate?Math.round(x.b.rate*100)+"%":""} ${x.b.typ}`).join(" + ");
    slab=`<div class="slab" style="background:${c.color};color:${c.ink}"><div class="name">${c.name}</div><div class="amt">${won(res.top)}<small>원 혜택</small></div><div class="what">${esc(names)}</div></div>`;
    w.combo.forEach(x=>x.notes.forEach(n=>notes.push(n)));
    w.combo.forEach(x=>{ if(x.poolLeft!=null) notes.push({t:`통합한도 남은 금액 ${won(x.poolLeft)}원 (이번 결제 전)`}); });
  } else {
    slab=`<div class="slab none"><div class="name">어느 카드도 받을 혜택이 없어요</div><div class="amt">${c.short} 카드로 실적 채우기</div><div class="what">혜택이 같으니 다음 달 혜택에 도움 되는 카드를 골랐어요</div></div>`;
  }
  let payout="";
  if(res.top>0){
    const o=breakdown(w.combo.map(x=>({b:x.b,value:x.value})), iso(res.d));
    const rows=[];
    if(o.instant) rows.push(`<div><span>결제할 때 바로 할인</span><span>${won(o.instant)}원<small>실제 결제 금액 ${won(res.amount-o.instant)}원</small></span></div>`);
    // 입금일: 신용카드는 대금 청구 때 빠지고, 신한 체크만 설정에서 고를 수 있어요
    o.cash.forEach(c=>rows.push(`<div><span>${c.how}</span><span>${won(c.value)}원<small>${c.eta?md(c.eta)+"쯤 입금 예정":/대금/.test(c.how)?"카드 대금 청구 때 반영":"입금일 미확인 · 설정에서 선택"}</small></span></div>`));
    if(o.point) rows.push(`<div><span>포인트 적립</span><span>${won(o.point)}P<small>마이신한포인트</small></span></div>`);
    payout=`<div class="payout">${rows.join("")}</div>`;
  }
  if(res.reason) tie=`<div class="tie">${esc(res.reason)}</div>`;
  else if(res.tie || res.top===0){
    const n=w.nm;
    let msg;
    if(!w.counts) msg=`${c.short} 카드는 이 결제가 실적에 들어가지 않아요.`;
    else if(!c.pool) msg=`${res.tie?`같은 금액을 주는 카드가 ${res.tie}장이에요. `:""}${c.short} 카드는 실적 구간이 아니라 영역별 한도로 혜택을 줘요. 다음 달 실적 조건을 채우려는 카드가 있다면 그 카드로 내도 돼요.`;
    else if(n.gain>0) msg=`동점이라 ${c.short} 카드를 추천해요. 이번 결제로 이번 달 실적이 ${man(n.before)} → ${man(n.after)}가 되어, 다음 달 통합한도가 ${won(n.limBefore)}원 → ${won(n.limAfter)}원으로 올라가요.`;
    else if(n.nextAt) msg=`${res.top>0?"동점이라 ":""}다음 구간에 가장 가까운 ${c.short} 카드를 추천해요. 결제 후 이번 달 실적 ${man(n.after)}, ${man(n.gap)} 더 쓰면 다음 달 통합한도가 ${won(n.nextLimit)}원이 돼요.`;
    else msg=`${c.short} 카드는 이미 최고 구간이에요.`;
    tie=`<div class="tie">${msg}</div>`;
  }
  const otherRow=r=>{
    let sub = r.total>0 ? r.combo.map(x=>`${String(x.b.merch).replace(/\(.*?\)/g,"").trim()} ${x.b.rate?Math.round(x.b.rate*100)+"%":""}`).join(" + ") : (r.why||"해당 혜택 없음");
    if(S.scoreMode!=="amount" && r.total>0 && Math.abs(r.sc.score-r.total)>=Math.max(100,r.total*0.1)) sub+=` · 체감 ${won(Math.max(0,Math.round(r.sc.score)))}원`;
    return `<div class="row"><span class="sw" style="background:${r.card.color}"></span><div><div class="n">${r.card.name}</div><div class="r">${esc(sub)}</div></div><div><div class="v">${won(r.total)}원</div><button class="p" data-pay="${r.card.name}">이 카드로 결제</button></div></div>`;
  };
  // 2·3순위만 보이고, 나머지 카드는 접어 둬요
  const rest=res.rank.slice(3);
  const others=res.rank.slice(1,3).map(otherRow).join("")+
    (rest.length?`<details class="fold"><summary>다른 카드 ${rest.length}장 더 보기</summary>${rest.map(otherRow).join("")}</details>`:"");
  if(res.branded && res.branded.length){
    const names=[...new Set(res.branded.map(b=>`${(CARDS.find(c=>c.name===b.card)||{}).short} ${String(b.merch).replace(/\(.*?\)/g,"").split(/[,·]/)[0].trim()}${b.rate?" "+Math.round(b.rate*100)+"%":""}`))].slice(0,4);
    notes.push({t:`가맹점 이름을 말하면 혜택이 더 있을 수 있어요: ${names.join(", ")}`});
  }
  // 1위 카드의 혜택이 지난달 실적에 달려 있는데 실적이 확정 전(추정·미입력)이면 알려주기
  if(w && w.combo.some(x=>/\d+만원 이상/.test(String(x.b.perf||""))) && !lastConfirmed(w.card.name))
    notes.push({t:`${w.card.short} 지난달 실적(${won(S.last[w.card.name]||0)}원)이 ${lastBadge(w.card.name)} 값이에요. 카드사 앱 숫자로 고치면 추천이 더 정확해져요. (이번 달 현황 → 고치기)`, warn:true});
  // 다른 카드가 "지난달 실적 부족"으로 혜택이 빠졌는데, 그 실적이 확정 전이면 알려주기 (1개만)
  const perfMiss = res.rank.slice(1).find(r=>!lastConfirmed(r.card.name) && (r.results||[]).some(x=>/^지난달 실적 .*\(기준/.test(x.why)));
  if(perfMiss) notes.push({t:`${perfMiss.card.short}는 지난달 실적(${won(S.last[perfMiss.card.name]||0)}원, ${lastBadge(perfMiss.card.name)})이 기준보다 낮아 빠진 혜택이 있어요. 실제 실적이 더 많다면 고쳐 주세요.`, warn:true});
  let appHint="";
  if(res.appHint){ const h=res.appHint;
    appHint=`<div class="apphint"><span>${esc(h.app.name)}로 결제하면 <b>${esc(h.card.short)}</b> ${won(h.total)}원 (지금보다 ${won(h.more)}원 더)</span><button type="button" data-useapp="${h.app.id}">${esc(h.app.name)} 써요</button></div>`; }
  if(res.eventNote) notes.push({t:"행사상품이나 주요품목(간편식·음료·아이스크림)이면 추가 할인이 있어요. 기록한 뒤 가계부에서 그 기록을 눌러 체크하면 반영돼요."});
  { const seen=new Set(); notes=notes.filter(n=>!seen.has(n.t) && seen.add(n.t)); }   // 같은 안내 두 번 안 보이게
  // 한 화면에 경고 1줄 + 확인 1줄만 (alerts.js). 나머지 설명은 "자세히"에 접어 둬요.
  const al=resultAlerts(res);
  const alerts=(al.warn?`<div class="alert warn"><span aria-hidden="true">⚠️</span> ${esc(al.warn)}</div>`:"")+(al.ok?`<div class="alert ok"><span aria-hidden="true">✓</span> ${esc(al.ok)}</div>`:"");
  const more=(tie||notes.length)?`<details class="fold"><summary>자세히</summary>${tie}${notes.length?`<ul class="notes">${notes.map(n=>`<li class="${n.warn?"warn":""}">${esc(n.t)}</li>`).join("")}</ul>`:""}</details>`:"";
  el.innerHTML = q+slab+alerts+appHint+payout+
    `<button class="pay" data-pay="${c.name}">${c.short} 카드로 결제했어요</button>${more}<div class="others">${others}</div><div class="rec"><button data-pay="현금">현금·다른 카드로 냈어요</button></div>`;
  el.querySelectorAll("[data-pay]").forEach(b=>b.onclick=()=>pay(b.dataset.pay));
  // "KB Pay 써요": 설정에 저장하고 바로 다시 추천 (설정 → 결제 앱에서 끌 수 있어요)
  el.querySelectorAll("[data-useapp]").forEach(b=>b.onclick=()=>{ S.payApps={...(S.payApps||{}), [b.dataset.useapp]:true}; hint(`${b.textContent.replace(/ 써요$/,"")}로 결제하는 걸로 설정했어요. 설정에서 바꿀 수 있어요.`); changed(); });
}
function esc(s){ return String(s).replace(/[&<>"]/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[m])); }

function pay(cardName, quiet){
  if(!last || !last.rank) return;
  const r=last.rank.find(x=>x.card.name===cardName);
  const items = r ? r.combo.map(x=>({id:x.b.id,pool:x.b.pool||null,value:x.value})) : [];
  const value = r ? r.total : 0;
  const amount=last.amount;
  const top=last.rank[0];  // 그때 보여준 1위 (나중에 개인별 가중치 자동 보정에 써요)
  const recInfo = top ? {card:top.card.name, total:top.total, form: top.combo[0]?formOf(top.combo[0].b):null, mode:S.scoreMode||"value"} : null;
  S.usage.push({id:newId(), date:iso(last.d), card:cardName, place:last.label, cat:last.cat, amount, value, items, counts: r ? r.counts : false, memo:"", rec:recInfo});
  if(S.usage.length>600) S.usage=S.usage.slice(-600);
  if(S.baseMonth===null) S.baseMonth=iso(last.d).slice(0,7);
  recalcAll(); save();
  const rec=S.usage[S.usage.length-1]; const value2=rec?rec.value:value;
  const ds = iso(last.d)!==iso(today()) ? `${md(iso(last.d))} 날짜로 ` : "";
  const msg=`${ds}${payName(cardName)} ${won(amount)}원을 기록했어요${value2?`. 혜택 ${won(value2)}원`:""}.`;
  hint(msg);
  if(quiet && S.speak) say(msg.replace(/\.$/,""));
  last=null; renderResult(null); renderAll();
  $("q").value=""; syncClr();
}

function renderMonth(){
  const d=today();
  $("month").innerHTML=myCards().map(c=>{
    // 통합한도가 없는 카드(영역별 한도만 있는 카드)는 한도 대신 실적만 보여줘요
    const lim=c.pool?poolLimit(c.pool,S.last[c.name]||0):0, used=c.pool?usedOf("pool",c.pool,"month",d)[0]:0;
    const spend=monthSpend(c.name,d), t=tierInfo(c.name,spend);
    const pct = t.nextAt ? Math.min(100, spend/t.nextAt*100) : 100;
    const next = t.nextAt ? `${man(t.nextAt-spend)} 더 쓰면 다음 달 통합한도 ${won(t.nextLimit)}원` : "다음 달도 최고 구간";
    return `<div class="c"><div class="h"><span>${c.name}</span><span>${c.pool?`남은 한도 ${won(Math.max(lim-used,0))}원`:"영역별 한도"}</span></div>
      <div class="bar" aria-hidden="true"><i style="width:${pct}%;background:${c.color}"></i></div>
      <div class="lastrow" data-lastrow="${esc(c.name)}">지난달 실적 <b>${won(S.last[c.name]||0)}원</b>
        <span class="badge ${lastConfirmed(c.name)?"ok":"est"}">${lastBadge(c.name)}</span>
        <button type="button" class="link" data-editlast="${esc(c.name)}">고치기</button></div>
      <div class="s">이번 달 기록 ${man(spend)} (기록한 결제만)${c.pool?` · 지금 통합한도 ${won(lim)}원 중 ${won(used)}원 사용 · ${next}`:""}</div></div>`;
  }).join("");
  // "고치기": 그 자리에서 입력칸으로 바꾸기
  $("month").querySelectorAll("[data-editlast]").forEach(b=>b.onclick=()=>{
    const card=b.dataset.editlast, row=b.closest(".lastrow");
    row.innerHTML=`지난달 실적 <input type="number" inputmode="numeric" min="0" step="1000" value="${S.last[card]||0}" aria-label="지난달 실적">원
      <button type="button" class="link" data-savelast>저장</button>`;
    const inp=row.querySelector("input"); inp.focus(); inp.select();
    const done=()=>{ setLast(card, inp.value, "user"); changed(); hint(`${(CARDS.find(c=>c.name===card)||{}).short} 지난달 실적을 저장했어요.`); };
    row.querySelector("[data-savelast]").onclick=done;
    inp.onkeydown=e=>{ if(e.key==="Enter") done(); };
  });
}
function entryRow(u){
  const d=new Date(u.date+"T12:00:00");
  return `<button type="button" class="entry" data-edit="${u.id}"><span class="sw" style="background:${payColor(u.card)}"></span>
    <span><span class="t">${esc(u.place)}</span><br><span class="m">${d.getMonth()+1}/${d.getDate()} · ${esc(u.cat||inferCat(u.place))} · ${esc(payName(u.card))}${u.memo?` · ${esc(u.memo)}`:""}</span></span>
    <span class="a">${won(u.amount)}원${u.value?`<small>혜택 ${won(u.value)}원${entryStatus(u)}</small>`:""}</span></button>`;
}
function entryStatus(u){
  const o=breakdown(entryParts(u), u.date), now=iso(today());
  const pend=o.cash.filter(c=>!c.eta || c.eta>now);
  if(pend.length) return " · "+(pend[0].eta? md(pend[0].eta)+" 입금 예정" : "입금 예정");
  if(o.cash.length) return " · 입금됨";
  if(o.instant) return " · 바로 할인";
  if(o.point) return " · 포인트";
  return "";
}
function bindEdit(root){ root.querySelectorAll("[data-edit]").forEach(b=>b.onclick=()=>openEntry(b.dataset.edit)); }
function renderHist(){
  const rows=S.usage.slice(-3).reverse();
  $("hist").innerHTML = rows.length ? rows.map(entryRow).join("")
    : `<p class="empty">추천받은 카드로 결제한 뒤 "결제했어요"를 누르면 가계부에 기록되고, 한도와 실적에 반영돼요.</p>`;
  bindEdit($("hist"));
}
