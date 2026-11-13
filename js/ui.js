// 맞후임 — 추천 결과 화면과 기록하기

// ---------- 화면 ----------
// 결과 카드가 바뀔 때만 "지갑에서 꺼내는" 움직임을 보여줘요 (같은 카드로 다시 그릴 때는 안 움직여요)
let lastSlabCard=null;
function renderResult(res){
  const el=$("result"); last=res;
  if(!res){ el.innerHTML=""; return; }
  if(res.error){ el.innerHTML=`<p class="hint err">${res.error}</p>`; return; }
  // "통신비"처럼 통신사를 말하지 않았고 설정에도 없으면, 결과 위에서 한 번 고르게 해요 (parse.js carrierOK, 2026-11)
  //   고르면 S.carrier에 저장하고 다시 계산해요(changed → run). ⚙️ 설정 탭 💳 내 카드에서도 바꿀 수 있어요
  const askCarrier = res.cat==="통신" && !S.carrier && typeof carriersIn==="function" && !carriersIn(res.label).length;
  // 날짜를 말했거나 금액을 못 들은 경우(.dated)는 키 작은 폰에서도 이 줄을 남겨요 (css 높이 600px 이하)
  const q=`<div class="query${iso(res.d)!==iso(today())||res.assumed?" dated":""}">${iso(res.d)!==iso(today())?md(iso(res.d))+" · ":""}${esc(res.label)} ${won(res.amount)}원${res.assumed?" (금액을 못 들어서 1만원으로 계산)":""}</div>`
    + (askCarrier ? `<div class="chips carrier"><span class="muted">쓰는 통신사</span>${CARRIERS.map(([n])=>`<button type="button" data-carrier="${esc(n)}">${esc(n)}</button>`).join("")}</div>` : "");
  // 목록에 없는 곳(종로 김밥·엄마 생일 선물)도 아래 "혜택 없음" 화면 하나로 그려요 (2026-11 사용자 결정).
  //   예전엔 목록에 없는 곳만 [○○으로 기록] 버튼 3개 모양이라 "혜택 없음 화면이 두 가지"였어요
  const w=res.rank[0], c=w.card;
  let slab, notes=[], tie="";
  if(res.top>0){
    // 1회 최대 금액에 걸리면 같이 적어요: "군마트 50% (최대 1,000원)" — 예전엔 "50%"만 보여서 1만원이면 5천원 받는 줄 알았어요 (2026-11)
    //   하루·한 달 한도도 같아요: 쿠팡 3만원 "20%"인데 1,000원이면 "(하루 최대 1,000원)" (2026-11 사용 후기, capNote)
    //   가격고정(CGV 6천원)은 몇 장인지 몰라 1장 기준으로 계산해서 "(1장 기준)"을 붙여요 (calc.js)
    const names=w.combo.map(x=>`${String(x.b.merch).replace(/\s*\(.*?\)/g,"").trim()} ${benefitSizeText(x.b)}${capNote(x)}${isPriceFixed(x.b)?` (${x.qty||1}장 기준)`:""} ${x.b.typ}`).join(" + ");
    // 카드 위에: 카드사·체크/신용 → 카드 이름 → (한도가 걸렸으면) 한도 상태 → 금액 → 혜택 이름
    const lim=limitedBy(w), isNew=lastSlabCard!==c.name; lastSlabCard=c.name;
    slab=`<div class="pick">지갑에서 이 카드를 꺼내세요</div><div class="slab${isNew?" new":""}" style="background:${c.color};color:${c.ink}"><div class="meta">${esc(c.issuer||"")}${c.kind?` · ${esc(c.kind)}`:""}</div><div class="name">${esc(c.short)}</div>${lim?`<div class="lim">${esc(limitText(lim,res.d))}</div>`:""}<div class="amt">${won(res.top)}<small>원 아껴요</small></div><div class="what">${esc(names)}</div></div>`;
    w.combo.forEach(x=>x.notes.forEach(n=>notes.push(n)));
    w.combo.forEach(x=>{ if(x.poolLeft!=null) notes.push({t:`혜택 한도 남은 금액 ${won(x.poolLeft)}원 (이번 결제 전)`}); });
  } else {
    lastSlabCard=null;
    // 혜택이 없을 땐 한 줄로 짧게 (2026-11: 2주에 9번 큰 회색 상자를 보니 맥이 빠졌어요). 다른 카드 줄·이유는 "자세히" 안에
    // (2026-11 사용자 결정) 혜택이 없으면 "실적은 ○○에 쌓기"처럼 카드를 골라 주지 않아요. 대신 아래 perfGaugeRows가
    //   가진 카드마다 이번 달 사용액 / 다음 실적 게이지를 보여주고, 사용자가 낸 카드 줄을 누르면 기록해요
    slab=`<div class="slab none compact"><div class="name">혜택 없음${res.unknown?" · 혜택 목록에 없는 곳":""}</div></div>`;
  }
  let payout="";
  if(res.top>0){
    const o=breakdown(w.combo.map(x=>({b:x.b,value:x.value})), iso(res.d));
    const rows=[];
    if(o.instant) rows.push(`<div><span>결제할 때 바로 할인</span><span>${won(o.instant)}원<small>실제 결제 금액 ${won(res.amount-o.instant)}원</small></span></div>`);
    // 입금일: 신용카드는 대금 청구 때 빠지고, 신한 체크만 설정에서 고를 수 있어요.
    //   "설정에서 선택"은 신한 캐시백(how "연결계좌로 캐시백", parse.js payoutOf)일 때만 붙여요.
    //   예전엔 IBK 청구할인에도 붙었는데 IBK는 고르는 칸이 없어서 설정에 가도 찾을 수 없었어요 (2026-11)
    o.cash.forEach(c=>rows.push(`<div><span>${c.how}</span><span>${won(c.value)}원<small>${c.eta?md(c.eta)+"쯤 입금 예정":/대금/.test(c.how)?"카드 대금 청구 때 반영":/연결계좌/.test(c.how)?"입금일 미확인 · ⚙️ 설정 탭에서 선택":"입금일 미확인"}</small></span></div>`));
    if(o.point) rows.push(`<div><span>포인트 적립</span><span>${won(o.point)}P<small>${esc(o.pointNames.join("·"))}</small></span></div>`);
    payout=`<div class="payout">${rows.join("")}</div>`;
  }
  if(res.reason) tie=`<div class="tie">${esc(res.reason)}</div>`;
  else if(res.tie && res.top>0){   // 혜택 0원일 땐 카드를 골라 주지 않아서 "○○에 실적을 쌓아요" 설명도 없어요 (2026-11)
    const n=w.nm;
    let msg;
    if(!w.counts) msg=`${c.short} 카드는 이 결제가 실적에 들어가지 않아요.`;
    else if(n.gain>0) msg=`동점이라 ${c.short} 카드를 추천해요. 이번 결제로 이번 달 실적이 ${man(n.before)} → ${man(n.after)}가 되어, 다음 달 혜택 한도가 ${won(n.limBefore)}원 → ${won(n.limAfter)}원으로 올라가요.`;
    // 다음 실적 조건까지 가장 가까운 카드 (recommend.js perfGapOf). "○원 더 쓰면"은 쓰지 않아요 (소비를 부추기지 않게, 2026-11)
    else if(S.mainCard===c.name) msg=`${res.tie?`같은 금액을 주는 카드가 ${res.tie}장이에요. `:""}설정에서 고른 실적 모을 카드(${c.short})에 쌓아요. 결제 후 이번 달 실적 ${man(n.after)}.`;
    else if(w.pg && w.pg.level) msg=`${res.tie?`같은 금액을 주는 카드가 ${res.tie}장이에요. `:""}다음 달 혜택 조건에 가장 가까운 ${c.short} 카드에 실적을 쌓아요. 결제 후 이번 달 실적 ${man(n.after)} · 다음 조건 ${man(w.pg.level)}.`;
    else msg=`${c.short} 카드는 이미 가장 높은 실적 구간이에요.`;
    tie=`<div class="tie">${msg}</div>`;
  }
  const otherRow=r=>{
    let sub = r.total>0 ? r.combo.map(x=>`${String(x.b.merch).replace(/\s*\(.*?\)/g,"").trim()} ${benefitSizeText(x.b)}`).join(" + ") : (r.why||"해당 혜택 없음");
    // 한도·횟수 때문에 덜 받는 카드는 얼마나 썼는지, 언제 다시 생기는지 같이 보여줘요
    const L=limitedBy(r);
    if(L) sub=(r.total>0?sub+" · ":"")+limitText(L, res.d);
    // 금액과 순위 점수(score.js 체감 가치)가 크게 다르면 왜 다른지 짧게 붙여요.
    //   예전엔 "체감 588원"만 적어서 "체감"이 무슨 뜻인지 몰랐어요 (2026-11) → "확인 필요라 값어치 약 588원"처럼 까닭을 앞에
    if(S.scoreMode!=="amount" && r.total>0 && Math.abs(r.sc.score-r.total)>=Math.max(100,r.total*0.1)){
      const v=won(Math.max(0,Math.round(r.sc.score)));
      const lowp=(r.sc.parts||[]).find(p=>p.x && p.x.b && p.x.b.check) || (r.sc.parts||[]).find(p=>p.w<=0.9);
      const cause=lowp ? (lowp.x && lowp.x.b && lowp.x.b.check ? "확인 필요" : SCORE.formName[lowp.form]) : "";
      // 점수가 금액보다 크면 다음 달 혜택(통합한도·실적 채우기)까지 더한 거예요
      sub+= r.sc.score>r.total ? ` · 다음 달 혜택까지 치면 약 ${v}원`
        : cause ? ` · ${josa(cause,"이라","라")} 값어치 약 ${v}원` : ` · 따져 보면 약 ${v}원`;
    }
    // 받는 금액이 있으면 카드사 색 띠, 0원이면 회색으로 낮춰요 (혜택 없는 카드가 눈에 띄지 않게)
    const has=r.total>0, kind=r.card.kind?`<span class="k">${esc(r.card.kind)}</span>`:"";
    return `<div class="row ${has?"strip":"zero"}"${has?` style="background:${r.card.color};color:${r.card.ink}"`:""}><span class="sw" style="background:${has?r.card.color:"var(--line)"}"></span><div><div class="n">${esc(r.card.short)}${kind}</div><div class="r">${esc(sub)}</div></div><div><div class="v">${has?`${won(r.total)}원`:"혜택 없음"}</div><button class="p" data-pay="${r.card.name}">이 카드로 결제</button></div></div>`;
  };
  // 2·3순위만 보이고, 나머지 카드는 접어 둬요
  //   혜택 0원이면 1위가 없으니 모든 카드가 "다른 카드"예요(왜 0원인지 줄마다), 순서는 카드 목록 순서
  const orank = res.top>0 ? res.rank.slice(1) : zeroOrder(res);
  const rest=orank.slice(2);
  const others=orank.slice(0,2).map(otherRow).join("")+
    (rest.length?`<details class="fold"><summary>다른 카드 ${rest.length}장 더 보기</summary>${rest.map(otherRow).join("")}</details>`:"");
  if(res.branded && res.branded.length){
    const names=[...new Set(res.branded.map(b=>`${(CARDS.find(c=>c.name===b.card)||{}).short} ${String(b.merch).replace(/\s*\(.*?\)/g,"").split(/[,·]/)[0].trim()}${b.rate?" "+pct(b.rate):""}`))].slice(0,4);
    notes.push({t:`가맹점 이름을 말하면 혜택이 더 있을 수 있어요: ${names.join(", ")}`});
  }
  // "영화 1만5천원"처럼 분류만 말해서 0원이면, 혜택이 있는 가맹점을 버튼으로 바로 고르게 해요 (2026-11).
  //   예전엔 이 안내가 "자세히" 안 notes에만 있었는데, 0원 화면은 notes를 안 그려서 아예 안 보였어요
  const brandPick = res.top>0 ? "" : brandChipsHtml(res);
  // "혜택 없음"인데 그 까닭이 "지난달 실적 입력 전"이면 결과 화면에 바로 스티커로 (2026-11 사용 후기 2).
  //   예전엔 [자세히] 안에만 적혀서, 처음 화면에서 "모르겠어요"를 누른 사람은 어디서나 "혜택 없음"만 보고 까닭을 몰랐어요.
  //   내용: 실적을 넣으면 받는 혜택(카드마다 하나) + "지난달 실적 넣기" (누르면 결과를 닫고 실적 넣기 상자를 펼쳐요)
  const lockedHtml = res.top>0 ? "" : perfLockedTag(res);
  // 1위 카드의 혜택이 지난달 실적에 달려 있는데 실적이 확정 전(추정·미입력)이면 알려주기
  if(w && w.combo.some(x=>/\d+만원 이상/.test(String(x.b.perf||""))) && !lastConfirmed(w.card.name))
    notes.push({t:`${w.card.short} 지난달 실적(${won(S.last[w.card.name]||0)}원)이 ${lastBadge(w.card.name)} 값이에요. 카드사 앱 숫자로 고치면 추천이 더 정확해져요. (아래 내 카드 → 고치기)`, warn:true});
  // 다른 카드가 "지난달 실적 부족"으로 혜택이 빠졌는데, 그 실적이 확정 전이면 알려주기 (1개만)
  const perfMiss = res.rank.slice(1).find(r=>!lastConfirmed(r.card.name) && (r.results||[]).some(x=>/^지난달 실적 .*\(기준/.test(x.why)));
  if(perfMiss) notes.push({t:`${josa(perfMiss.card.short,"은","는")} 지난달 실적(${won(S.last[perfMiss.card.name]||0)}원, ${lastBadge(perfMiss.card.name)})이 기준보다 낮아 빠진 혜택이 있어요. 실제 실적이 더 많다면 고쳐 주세요.`, warn:true});
  // 실적 채우기 안내 (recommend.js fillHint): 기록만으로는 이번 달 실적을 확신할 수 없어서 추천에는 안 넣은 경우
  //   "더 쓰세요"가 아니라, 이 결제를 어느 카드로 낼지 판단할 정보만 줘요.
  if(res.fillHint){ const h=res.fillHint;
    notes.push({t:`${josa(h.card.short,"은","는")} 기록상 이번 달 실적이 ${man(h.now)}이라, 이 결제로 ${man(h.level)}을 넘기면 다음 달 혜택이 살아날 수 있어요 (최근 기록 기준 한 달 약 ${won(h.raw)}원). `+
      `기록하지 않은 결제가 있으면 이미 넘었을 수 있어서 추천에는 넣지 않았어요. 지난달 실적을 카드사 앱 숫자로 넣어 두면(아래 내 카드 → 고치기) 기록이 얼마나 빠졌는지 알 수 있어서 다음부터 추천에 넣을 수 있어요.`}); }
  if(w) w.combo.forEach(x=>{ if(x.b.check && checkPayoutOnly(x.b.check)) notes.push({t:`확인 필요: ${x.b.check}`}); });   // 받는 방식만 확인할 일 (alerts.js)
  if(res.unknown) notes.push({t:"혜택 목록에 없는 곳이라 모든 가맹점에 주는 기본 혜택만 계산했어요."});
  if(res.eventNote) notes.push({t:"행사상품이나 주요품목(간편식·음료·아이스크림)이면 추가 할인이 있어요. 기록한 뒤 가계부에서 그 기록을 눌러 체크하면 반영돼요."});
  { const seen=new Set(); notes=notes.filter(n=>!seen.has(n.t) && seen.add(n.t)); }   // 같은 안내 두 번 안 보이게
  // 한 화면에 경고 1줄 + 확인 1줄만 (alerts.js). 나머지 설명은 "자세히"에 접어 둬요.
  const al=resultAlerts(res);
  // 스티커(아닌 이유 🔄 · 경고 ⚠)는 한 줄에 나란히 (.wtags). 펼친 스티커만 한 줄 전체를 써요 (css)
  const sw=switchWhy(res), tagRow=[sw, al.warn?warnTag(esc(al.warnTag||"주의"), esc(al.warn)):""].join("");
  const alerts=(tagRow?`<div class="wtags">${tagRow}</div>`:"")+(al.ok?`<div class="alert ok"><span aria-hidden="true">✓</span> ${esc(al.ok)}</div>`:"");
  const noteList=`${tie}${notes.length?`<ul class="notes">${notes.map(n=>`<li class="${n.warn?"warn":""}">${esc(n.t)}</li>`).join("")}</ul>`:""}`;
  // 이 사용처에서 내 카드들이 주는 혜택 조건 전체 (예전 "내 카드" 탭의 혜택 찾기)
  const sr=searchBenefits(res.label), sh=sr?searchHTML(sr):{n:0};
  const all = sh.n ? `<h3 class="rsh">${esc(sr.label)} 혜택 조건 (내 카드 ${sh.n}장)</h3>${sh.html}` : "";
  // 한 화면에 다 들어가게 (2026-11 "카드 추천 탭이 아직도 위아래로 스크롤돼요, 한 화면에서 움직이는 게 없었으면"):
  //   결과 화면엔 카드 상자 · 경고 스티커 · 결제 버튼 · [다른 카드·현금으로 냈어요] · [나눠 내기 ›][자세히 ›]만 두고,
  //   입금 안내·PX 남은 혜택·이유·다른 카드·혜택 조건은 "자세히"를 누르면 화면 전체 창(새 창 + 뒤로가기, main.js)으로 봐요.
  //   결과가 있는 동안 이번 달 챙길 혜택·내 카드 상자는 숨겨요 (css "카드 추천 탭: 움직이는 곳 없애기")
  const detail = `<details class="rsfold" data-key="rs-more"><summary><b>자세히</b></summary>${payout}${res.top>0 && res.cat==="PX"?pxLeftHtml(res.d):""}${noteList}
    <h3 class="rsh">${res.top>0?"다른 카드":"카드별"}</h3><div class="others">${others}</div>${all}</details>`;
  // (2026-11 사용자 의견 "맨 아래 버튼 세 개 기능이 완전히 다른데 똑같이 생겨서 헷갈려요")
  //   예전 [나눠 내기 ›][자세히 ›][현금·다른 카드]는 같은 알약이었는데, 앞의 둘은 창을 여는 것이고 마지막은 누르자마자 "현금"으로
  //   기록하는 버튼이었어요. 그래서 두 묶음으로 나눴어요:
  //   ① 기록하는 버튼 — 결제 버튼 바로 아래 테두리 버튼 [다른 카드·현금으로 냈어요] → 바텀시트에서 낸 걸 고르면 기록 (altPayOpen)
  //      혜택 없음 화면은 카드 줄이 이미 다 있어서 [현금·기타로 냈어요]가 바로 기록해요
  //   ② 보러 가는 줄 — [나눠 내기 · +○원 ›][자세히 ›]는 설정 메뉴처럼 테두리 없는 한 줄 메뉴(.rsrow)
  const altBtn = res.top>0 ? `<button type="button" class="payalt" id="payAlt">다른 카드·현금으로 냈어요</button>`
    : `<button type="button" class="payalt" data-pay="현금">현금·기타로 냈어요</button>`;
  const rowBtns = altBtn+`<div class="rsrow">${splitHtml(res)}${detail}</div>`;
  // 결제 버튼은 카드 상자·경고 스티커 바로 아래 (경고 스티커(한 줄)는 결제 전에 봐야 해서 위에 둬요)
  if(res.top>0) el.innerHTML = q+slab+alerts+
    `<button class="pay" data-pay="${c.name}">${c.short} 카드로 결제했어요</button>`+rowBtns;
  else el.innerHTML = q+slab+brandPick+((sw||lockedHtml)?`<div class="wtags">${sw}${lockedHtml}</div>`:"")+
    perfGaugeRows(res)+rowBtns;
  el.querySelectorAll("[data-pay]").forEach(payBind);
  if($("payAlt")) $("payAlt").onclick=altPayOpen;
  el.querySelectorAll("[data-split]").forEach(b=>b.onclick=()=>paySplit(b.dataset.split));
  el.querySelectorAll("[data-perfgo]").forEach(b=>b.onclick=perfAskOpen);
  // 실적을 "대략"으로 넣었는데 기준보다 낮으면: ⚙️ 설정 탭 "지난달 실적" 칸으로 (guide.js guideOpen)
  el.querySelectorAll("[data-perffix]").forEach(b=>b.onclick=()=>guideOpen("set", '[data-key="st-perf"]'));
  el.querySelectorAll("[data-brand]").forEach(b=>b.onclick=()=>{ const t=`${b.dataset.brand} ${res.amount}원`; $("q").value=t; run(t); });
  el.querySelectorAll("[data-carrier]").forEach(b=>b.onclick=()=>{ S.carrier=b.dataset.carrier; changed(); });
  revealPay(el);
}
// "○○ 카드로 결제했어요" 버튼이 아래 입력 칸(.dock, 화면 아래에 붙어 있어요)에 가려지면 그만큼만 살짝 올려요 (2026-11).
//   카드 상자·경고가 길면 버튼이 입력 칸 뒤로 숨어서, 기록하려면 직접 스크롤해야 했어요 (390×844 화면에서 확인).
//   단, 결과 맨 윗줄(사용처·금액)이 탭 줄 아래로 사라질 만큼은 올리지 않아요
//   (2026-11) 입력 칸이 탭 맨 위로 올라가서, 이제는 결제 버튼이 화면 아래 끝(또는 폰 키보드) 밖으로 나갈 때만 올려요
function revealPay(el){
  const all=el.querySelectorAll("button.pay"), btn=all[all.length-1];   // 혜택 없음이면 카드 줄이 여러 개 → 마지막 줄까지 보이게
  if(!btn || !btn.getBoundingClientRect || el.closest("[hidden]")) return;
  requestAnimationFrame(()=>{
    const b=btn.getBoundingClientRect(), top=el.getBoundingClientRect().top;
    const vh=window.visualViewport ? window.visualViewport.height : window.innerHeight;
    const need=b.bottom-(vh-10), room=top-70;   // 70px: 위에 붙은 탭 줄 높이쯤 (결과 맨 윗줄이 안 가려지게)
    if(need>0 && room>0) window.scrollBy({top:Math.min(need, room), behavior:"smooth"});
  });
}
// ---------- 다른 카드·현금으로 냈을 때 (바텀시트, 2026-11) ----------
// 추천과 다른 걸로 냈으면 여기서 고르면 기록해요. 카드마다 이 결제로 받는 혜택을 같이 보여줘요(받을 게 없으면 "혜택 없음").
//   예전엔 [현금·다른 카드]가 누르자마자 현금으로 기록돼서, 다른 카드를 보려던 사람이 현금 기록을 남겼어요
function altPayOpen(){
  if(!last || !last.rank) return;
  let d=$("altdlg");
  if(!d){ d=document.createElement("dialog"); d.id="altdlg"; d.className="altdlg sheet"; document.body.appendChild(d);   // 바텀시트 (util.js sheetHead)
    d.addEventListener("click", e=>{ if(e.target===d) d.close(); }); }
  const row=(name, label, color, v)=>`<button type="button" class="altrow" data-altpay="${esc(name)}"><span class="sw" style="background:${color}"></span>`+
    `<b>${esc(label)}</b><span class="v">${v}</span></button>`;
  d.setAttribute("aria-label","낸 카드·현금 고르기");
  // 제목 없이 손잡이만: [다른 카드·현금으로 냈어요]를 눌러 연 창이라 "무엇으로 냈어요?"는 당연한 말이에요 (2026-11 사용자 의견)
  d.innerHTML=`${sheetHead("")}<div class="altlist">${
    last.rank.slice(1).map(r=>row(r.card.name, r.card.short, r.card.color, r.total>0?`${won(r.total)}원`:`<span class="muted">혜택 없음</span>`)).join("")
    }${row("현금", "현금·기타", "var(--line)", "")}</div><div class="sfoot"><button type="button" id="altClose">닫기</button></div>`;
  d.querySelectorAll("[data-altpay]").forEach(b=>b.onclick=()=>{ d.close(); pay(b.dataset.altpay); });
  $("altClose").onclick=()=>d.close();
  if(!d.open) d.showModal();
}
// ---------- 혜택 없음: 가진 카드마다 실적 게이지 (2026-11 사용자 결정) ----------
// 혜택이 없는 결제는 어느 카드로 내도 받는 게 없어서, 앱이 "실적은 ○○에 쌓기"처럼 카드를 골라 주지 않아요.
//   대신 카드마다 [이번 달 사용액 / 다음 실적 조건] 게이지를 보여주고, 실제로 낸 카드 줄을 누르면 그 카드로 기록해요.
//   - 사용액은 기록한 결제(+ 설정의 기록 전 금액) 기준이라 "약"이에요 (alerts.js perfStatus·recommend.js monthSpend)
//   - 이 결제가 실적에 들어가면 게이지에 옅은 칸으로 이번 결제만큼 같이 보여줘요. 실적에서 빠지는 곳이면 "실적 제외"
//   - "○원 더 쓰면" 같은 말은 쓰지 않아요 (소비를 부추기지 않게)
//   - 순서는 카드 목록 순서 그대로 (순서로 추천하는 것처럼 보이지 않게)
function zeroOrder(res){ const at=n=>CARDS.findIndex(c=>c.name===n); return [...res.rank].sort((a,b)=>at(a.card.name)-at(b.card.name)); }
function perfGaugeRows(res){
  const d=res.d;
  const rows=zeroOrder(res).map(r=>{
    const c=r.card, ps=perfStatus(c.name, d);
    let nums, bar="";
    if(!ps) nums=`이번 달 ${man(monthSpend(c.name,d))} · 실적 조건 없음`;
    else {
      const goal=ps.next||ps.max, now=Math.min(100, ps.spend/goal*100), add=r.counts ? Math.min(100-now, res.amount/goal*100) : 0;
      nums = ps.done ? `✓ ${man(ps.spend)} · 실적 다 채움` : `${man(ps.spend)} / ${man(ps.next)}`;
      bar=`<span class="pbar"><i style="width:${now}%;background:${c.color}"></i>${add>0?`<i class="plus" style="width:${add}%;background:${c.color}"></i>`:""}</span>`;
    }
    const ex = r.counts ? "" : `<em class="zpx">실적 제외</em>`;
    return `<button type="button" class="pay zp" data-pay="${esc(c.name)}"><span class="zpt"><b>${esc(c.short)}</b>${ex}<span class="zpn">${nums}</span></span>${bar}<span class="zpgo">결제했어요</span></button>`;
  }).join("");
  return `<div class="zps" aria-label="카드별 이번 달 실적">${rows}</div>`;
}
// 혜택 크기를 짧게: 할인율이면 "20%", 정액·고정가면 "1,500원" (뒤에 typ "가격고정"이 붙어요) (2026-11).
//   예전엔 할인율만 적어서 정액 혜택은 "CGV 현장할인"처럼 얼마인지 안 보였어요
function benefitSizeText(b){
  if(b.rate) return pct(b.rate);
  if(isPriceFixed(b)) return `${won(b.fixed)}원`;
  return b.fixed ? `${won(b.fixed)}원` : "";
}
// 분류만 말했을 때 혜택이 있는 가맹점 버튼 줄 ("이 가게면 혜택 있어요 [CGV]"). 지금 받을 수 있는 카드가 있는 가맹점만, 4개까지
//   가맹점 이름은 혜택 줄의 첫 이름(괄호 빼고)이에요. 누르면 "CGV 15000원"으로 다시 물어봐요
function brandChipsHtml(res){
  if(!res.branded || !res.branded.length) return "";
  // 분류 이름 자체를 말했을 때만 ("영화", "편의점"). "치킨"(→ 외식)처럼 다른 낱말이면 아웃백 같은 엉뚱한 가게가 나와서 안 보여요
  if(norm(res.place)!==norm(res.cat)) return "";
  let names=[];
  for(const b of res.branded){
    const n=String(b.merch).replace(/\s*\(.*?\)/g,"").split(/[,·]/)[0].trim();
    if(!n || names.includes(n)) continue;
    if(calc(b, res.amount, res.d, false).value>0) names.push(n);
  }
  // "CGV"와 "CGV 2D 관람권"처럼 한쪽이 다른 쪽을 품으면 짧은 이름 하나만 (누르면 둘 다 찾아요)
  names=names.filter(n=>!names.some(o=>o!==n && norm(n).startsWith(norm(o))));
  if(!names.length) return "";
  return `<div class="chips brandpick"><span class="muted">이 가게면 혜택 있어요</span>${names.slice(0,4).map(n=>`<button type="button" data-brand="${esc(n)}">${esc(n)}</button>`).join("")}</div>`;
}
// 한도 사정을 짧게 (다른 카드 줄): "이번 달 한도 4,500/5,000원 받음 · 11/1 다시" / "오늘 1회 다 씀 · 10/22 다시"
function limitText(L, d){
  const when=PERIOD_WORD[L.period]||"이번 달", again=md(iso(resetDay(L.period, d)));
  return L.kind==="cnt" ? `${when} ${L.label} 다 씀 · ${again} 다시` : `${when} 한도 ${won(L.used)}/${won(L.lim)}원 받음 · ${again} 다시`;
}
// "왜 평소 카드가 아니죠?" — 한도·횟수만 아니면 1위였을 카드가 있으면, 그 이유를 결과 바로 아래에 보여줘요.
// 예: 하나 PX 5천원 결제를 반복하면 하나 월 한도 5천원이 차서 신한이 1위가 돼요.
// 지난달 실적을 "입력 전"인 카드가, 실적 조건 때문에 이 결제에서 못 받은 혜택 → "⚠ 지난달 실적 입력 전" 스티커
//   (calc.js checkPerf의 "지난달 실적 ○ (기준 ○)" 이유로 알아봐요. "대략"·"확인됨"처럼 사용자가 넣은 값이면 안 띄워요)
function perfLockedTag(res){
  // 까닭별로 나눠 모아요 (2026-11 사용 후기 4: 입대 1주 전 사람이 6곳 모두 "혜택 없음"만 보고 까닭을 몰랐어요)
  //   pre : 입대 전이라 못 받는 현역병 혜택 (calc.js soldierAt의 "입대 전이라 …" 이유)
  //   none: 지난달 실적 "입력 전"이라 못 받는 혜택
  //   low : 실적을 넣었는데("대략"·"확인됨") 기준보다 낮아서 못 받는 혜택 — "○원 더 쓰세요"는 쓰지 않아요 (소비를 부추기지 않게)
  const pre=[], none=[], low=[];
  const what=b=>`${esc(String(b.merch).replace(/\s*\(.*?\)/g,"").split(/[,·]/)[0].trim())} ${esc(benefitSizeText(b))}`;
  (res.rank||[]).forEach(r=>{
    const results=r.results||[];
    const p0=results.find(x=>/^입대 전이라/.test(x.why||""));
    if(p0) pre.push(`${esc(r.card.short)} · ${what(p0.b)}`);
    const x=results.find(x=>/^지난달 실적 .*\(기준/.test(x.why||"")); if(!x) return;
    const need=String(x.b.perf||"").match(/(\d+)만원 이상/), badge=lastBadge(r.card.name);
    const row=`${esc(r.card.short)} · ${what(x.b)}${need?` · 지난달 ${need[1]}만원 이상부터`:""}`;
    if(badge==="입력 전") none.push(row);
    else low.push({row:row+` (지금 ${badge==="대략"?"대략 ":""}${man(S.last[r.card.name]||0)})`, rough:badge!=="확인됨"});
  });
  let out="";
  if(pre.length){ const info=typeof svcInfo==="function" ? svcInfo(today()) : null;
    out+=warnTag(`입대 후부터${info?` · ${info.start.getMonth()+1}/${info.start.getDate()}`:""}`, pre.join("<br>")+"<br>현역병만 받는 혜택이에요"); }
  if(none.length) out+=warnTag("지난달 실적 입력 전", none.join("<br>")+`<br><button type="button" class="ddok" data-perfgo>지난달 실적 넣기</button>`);
  else if(low.length) out+=warnTag("지난달 실적 부족", low.map(l=>l.row).join("<br>")+(low.some(l=>l.rough)?`<br><button type="button" class="ddok" data-perffix>지난달 실적 고치기</button>`:""));
  return out;
}
// 결과를 닫고 카드 추천 탭의 "지난달 실적 넣기" 상자를 펼쳐요 (결과가 있는 동안엔 css가 그 상자를 숨겨서)
function perfAskOpen(){
  $("q").value=""; syncClr(); hint(""); renderResult(null);
  renderPerfAsk();
  const d=document.querySelector("#perfask details"); if(!d) return;
  d.open=true; d.dispatchEvent(new Event("toggle"));
}
// 할인율 혜택이 한도에 걸려 덜 받을 때 붙일 말 (renderResult 카드 그림의 혜택 이름 뒤)
//   1회 최대(per_max) → 하루 한도(day_lim) → 한 달 한도(mon_lim) 순서로, 이번에 받는 금액이 그 한도와 같으면 붙여요.
//   이미 받은 게 있어서 덜 받는 경우는 카드 그림 위 한도 상태 줄(limitText)이 따로 알려줘요
function capNote(x){
  const b=x.b; if(!b.rate || !(x.value>0)) return "";
  if(b.per_max && x.value>=b.per_max) return ` (최대 ${won(b.per_max)}원)`;
  if(b.day_lim && x.value>=b.day_lim) return ` (하루 최대 ${won(b.day_lim)}원)`;
  if(b.mon_lim && x.value>=b.mon_lim) return ` (한 달 최대 ${won(b.mon_lim)}원)`;
  // 카드 전체 혜택 한도(pool)에 걸린 경우: KB CGV 35%인데 15,000원에 5,000원 → "(이번 달 혜택 한도 남은 5,000원)" (2026-11 사용 후기 2)
  if(b.pool && x.poolLeft!=null && x.value>=x.poolLeft) return ` (이번 달 혜택 한도 남은 ${won(x.poolLeft)}원)`;
  return "";
}
function switchWhy(res){
  // class는 "why"가 아니라 "swhy"예요. "why"는 혜택 원문 설명 칸(#f-why)이라 말투를 안 바꾸는 목록(tone.js TONE_SKIP)에 있어서,
  //   이 상자만 해요체로 남았어요 (2026-11 사용 후기)
  const w=res.rank && res.rank[0]; if(!w) return "";
  // 1위 카드도 혜택이 0원이면(모든 카드 한도를 다 쓴 날) "○○가 아닌 이유"는 헷갈려요: 결과는 "혜택 없음" + 카드별 실적 게이지(perfGaugeRows)이고
  //   화면에 1위 카드가 없어서요. 카드마다 왜 0원인지는 [자세히]에 있어요 (2026-11 사용 후기)
  if(!(w.total>0)) return "";
  const cand=res.rank.slice(1).map(r=>({r, L:limitedBy(r)})).filter(x=>x.L && (x.L.kind==="lim" ? Math.min(x.L.raw, x.L.lim) : x.L.raw)>w.total)
    .sort((a,b)=>b.L.raw-a.L.raw)[0];
  if(!cand) return "";
  const {r,L}=cand, b=L.r.b, when=PERIOD_WORD[L.period]||"이번 달", again=md(iso(resetDay(L.period, res.d)));
  const what=`${String(b.merch).replace(/\s*\(.*?\)/g,"").split(/[,·]/)[0].trim()} ${benefitSizeText(b)}`;
  // 월 한도 5,000원짜리를 "원래 6,000원을 받는 카드"라고 하면 어색해서, 금액 한도에 걸린 거면 한도까지만 말해요 (2026-11)
  const rawShown = L.kind==="lim" ? Math.min(L.raw, L.lim) : L.raw;
  const used = L.kind==="cnt" ? `${when} ${L.label}를 이미 다 써서` : (L.used>=L.lim ? `${when} ${L.label}을 이미 다 받아서` : `${when} ${L.label} 중 ${won(L.used)}원을 이미 받아서`);
  const now = L.now>0 ? `지금은 ${won(L.now)}원만 받아요` : `지금은 못 받아요`;
  // 큰 상자 대신 경고처럼 작은 스티커 (누르면 펼쳐져요). 큰 상자가 끼면 결제 버튼·[자세히] 줄이 화면 밖으로 밀렸어요 (2026-11 사용 후기)
  return `<details class="wtag info swhy"><summary><span aria-hidden="true">🔄</span> ${esc(josa(r.card.short,"이","가"))} 아닌 이유</summary>`+
    `<div class="wtd">원래 ${won(rawShown)}원(${esc(what)})을 받는 카드지만, ${esc(used)} ${now}. ${again}부터 다시 받을 수 있어요.</div></details>`;
}
// 사용자가 넣은 글(가게 이름·메모·닉네임·결제 문자)을 화면 HTML에 넣기 전에 꼭 거쳐요 (코드 심기 XSS 막기).
// 작은따옴표(')도 바꿔서 '…'로 감싼 속성 안에 넣어도 안전해요 (2026-11 보안 점검)
function esc(s){ return String(s).replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[m])); }

// 결제 버튼 모핑 (2026-11 사용자 결정, docs/UI_용어.md "버튼 모핑"): 누르면 버튼이 그 자리에서 모래색 "✓ ○원 기록됨"으로
//   바뀌고(0.2초), 그다음 기록해요. 어디를 눌렀는지·기록됐는지가 손가락 밑에서 바로 보여요.
//   두 번 눌러 두 번 기록되는 것도 막아요(disabled). 움직임 줄이기를 켠 폰은 기다리지 않고 바로 기록해요
const PAY_MORPH_MS = 200;
function payBind(b){
  b.onclick=()=>{
    if(b.disabled) return;
    const amt = last && last.amount ? `${won(last.amount)}원 ` : "";
    b.disabled=true; b.classList.add("morph"); b.textContent=`✓ ${amt}기록됨`;
    const still = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    setTimeout(()=>pay(b.dataset.pay), still ? 0 : PAY_MORPH_MS);
  };
}
function pay(cardName, quiet){
  if(!last || !last.rank) return;
  const r=last.rank.find(x=>x.card.name===cardName);
  const items = r ? r.combo.map(x=>({id:x.b.id,pool:x.b.pool||null,value:x.value})) : [];
  const value = r ? r.total : 0;
  const amount=last.amount;
  const top=last.rank[0];  // 그때 보여준 1위 (나중에 개인별 가중치 자동 보정에 써요)
  const recInfo = top ? {card:top.card.name, total:top.total, form: top.combo[0]?formOf(top.combo[0].b):null, mode:S.scoreMode||"value",
    alts: choiceSet(last.rank)} : null;
  S.usage.push({id:newId(), date:iso(last.d), card:cardName, place:last.label, cat:last.cat, amount, value, items, counts: r ? r.counts : false, memo:"", rec:recInfo, ...(last.qty>1?{qty:last.qty}:{})});   // qty: "CGV 2장" (다시 계산할 때 장수가 필요해요)
  // (예전엔 기록이 600건을 넘으면 오래된 기록을 말없이 지웠어요. 하루 2~3번 쓰면 8개월쯤에 첫 달 가계부가 사라져서 2026-11에 없앴어요.
  //  1천 건이 약 80KB라 폰 저장 공간(보통 5MB)은 충분하고, 계산은 달별 목록(calc.js usageMonths)으로 빠르게 해요)
  if(S.baseMonth===null) S.baseMonth=iso(last.d).slice(0,7);
  recalcAll(); save();
  const rec=S.usage[S.usage.length-1]; const value2=rec?rec.value:value;
  const ds = iso(last.d)!==iso(today()) ? `${md(iso(last.d))} 날짜로 ` : "";
  const msg=`${ds}${payName(cardName)} ${won(amount)}원을 기록했어요${value2?`. 혜택 ${won(value2)}원`:""}.`;
  hint(msg);
  if(quiet && S.speak) say(msg.replace(/\.$/,""));
  last=null; renderResult(null); renderAll();
  // 결과 자리에 "✓ 기록했어요" + 되돌리기 (2026-11). 예전엔 결과가 사라지고 입력 칸 밑 작은 줄에만 나와서,
  //   "카페 4500원 현금으로 썼어"처럼 바로 기록되면 기록됐는지 알기 어려웠어요
  const id=rec && rec.id;
  $("result").innerHTML=`<div class="alert ok recdone"><span aria-hidden="true">✓</span> <span>${esc(msg)}</span>${id?`<button type="button" class="ddlink" id="recUndo">되돌리기</button>`:""}</div>`;
  if(id) $("recUndo").onclick=()=>{ S.usage=S.usage.filter(u=>u.id!==id); recalcAll(); save(); renderAll(); $("result").innerHTML=""; hint("기록을 되돌렸어요."); };
  $("q").value=""; syncClr();
}

// ✂️ 나눠 결제 (recommend.js splitPlan): 접힌 한 줄 "나눠 내기 ○가지 · 최대 ○원", 펼치면 카드 묶음마다
//   카드별 금액·혜택·합계·한 장 대비 차이(+/−)와 "이렇게 냈어요" 버튼. 경우의 수를 모두 보여줘요 (2026-11 사용자 결정).
//   1위 추천은 그대로 두고 접힌 목록으로만 보여줘요 (계산대에서 나눠 결제가 안 될 수도 있어서)
function splitHtml(res){
  const sp=res.split; if(!sp || !sp.options.length) return "";
  const top=sp.options[0];
  const head = top.gain>0 ? `+${won(top.gain)}원` : ``;   // 결과 아래 작은 버튼이라 짧게 (최대 금액은 창 안 줄마다 있어요)
  const diff = g => g>0 ? `<b class="up">+${won(g)}원</b>` : g<0 ? `<span class="down">−${won(-g)}원</span>` : `<span>같음</span>`;
  const rows=sp.options.map((o,i)=>`<div class="splitopt${o.gain>0?" better":""}">`+
    `<div class="payout">${o.parts.map(p=>`<div><span>${esc(p.card.short)} ${man(p.amount)}</span><span>${won(p.value)}원</span></div>`).join("")}</div>`+
    `<div class="splitsum"><span>합계 ${won(o.total)}원 · 한 장 대비 ${diff(o.gain)}</span><button type="button" class="ddlink" data-split="${i}">이렇게 냈어요</button></div></div>`).join("");
  // 결과 화면을 한 화면에 맞추려고 이것도 "새 창"이에요 (rsfold, 2026-11)
  return `<details class="rsfold split" data-key="rs-split"><summary><b>나눠 내기</b>${head?`<span class="stv">${head}</span>`:""}</summary>${rows}`+
    `<p class="muted sm">계산대에서 나눠 결제가 되는지 확인 필요</p></details>`;
}
// 나눠 결제 기록: 고른 묶음(i번째)의 카드마다 한 건씩 (금액은 splitPlan이 나눈 그대로). 혜택은 recalcAll이 다시 계산해요
function paySplit(i){
  if(!last || !last.split) return;
  const sp=last.split.options[+i||0], top=last.rank[0]; if(!sp) return;
  const recInfo = top ? {card:top.card.name, total:top.total, form: top.combo[0]?formOf(top.combo[0].b):null, mode:S.scoreMode||"value", alts: choiceSet(last.rank), split:true} : null;
  const ids=[];
  for(const p of sp.parts){ const id=newId(); ids.push(id);
    S.usage.push({id, date:iso(last.d), card:p.card.name, place:last.label, cat:last.cat, amount:p.amount, value:p.value,
      items:p.combo.map(x=>({id:x.b.id,pool:x.b.pool||null,value:x.value})), counts:true, memo:"나눠 결제", rec:recInfo}); }
  if(S.baseMonth===null) S.baseMonth=iso(last.d).slice(0,7);
  recalcAll(); save();
  const got=S.usage.filter(u=>ids.includes(u.id)).reduce((t,u)=>t+(u.value||0),0);
  const msg=`${sp.parts.map(p=>`${p.card.short} ${won(p.amount)}원`).join(" + ")}을 기록했어요${got?`. 혜택 ${won(got)}원`:""}.`;
  hint(msg); last=null; renderResult(null); renderAll();
  $("result").innerHTML=`<div class="alert ok recdone"><span aria-hidden="true">✓</span> <span>${esc(msg)}</span><button type="button" class="ddlink" id="recUndo">되돌리기</button></div>`;
  $("recUndo").onclick=()=>{ S.usage=S.usage.filter(u=>!ids.includes(u.id)); recalcAll(); save(); renderAll(); $("result").innerHTML=""; hint("기록을 되돌렸어요."); };
  $("q").value=""; syncClr();
}

// "이번 달 현황"은 아래 "내 카드"(cards.js renderMyCards)와 합쳤어요. 예전 이름으로 불러도 같은 화면을 그려요.
function renderMonth(){ renderMyCards(); }
function entryRow(u){
  const d=new Date(u.date+"T12:00:00");
  return `<button type="button" class="entry" data-edit="${u.id}"><span class="sw" style="background:${payColor(u.card)}"></span>
    <span><span class="t">${esc(u.place)}</span><br><span class="m">${d.getMonth()+1}/${d.getDate()} · ${esc(u.cat||inferCat(u.place))} · <span class="pn">${esc(payName(u.card))}</span>${u.memo?` · ${esc(u.memo)}`:""}</span></span>
    <span class="a">${won(u.amount)}원${u.value?`<small>혜택 ${won(u.value)}원</small>${entryStatus(u)?`<small>${entryStatus(u).replace(/^ · /,"")}</small>`:""}`:""}</span></button>`;   // 혜택·입금 상태는 두 줄로 (한 줄이면 왼쪽 카드 이름이 끊겨요)
}
function entryStatus(u){
  const o=breakdown(entryParts(u), u.date), now=iso(today());
  // 입금일이 오늘이면 들어왔는지 아직 몰라서 "오늘 입금"이라고 해요 (달력 그날 보기와 같은 말, 2026-11 사용 후기 3:
  //   예전엔 목록은 "입금됨", 달력은 "입금 예정"으로 서로 달랐어요)
  if(o.cash.some(c=>c.eta===now)) return " · 오늘 입금";
  const pend=o.cash.filter(c=>!c.eta || c.eta>now);
  if(pend.length) return " · "+(pend[0].eta? md(pend[0].eta)+" 입금 예정" : "입금 예정");
  if(o.cash.length) return " · 입금됨";
  if(o.instant) return " · 바로 할인";
  if(o.point) return " · 포인트";
  return "";
}
function bindEdit(root){ root.querySelectorAll("[data-edit]").forEach(b=>b.onclick=()=>openEntry(b.dataset.edit)); }
// (예전 renderHist: 카드 추천 탭의 "최근 기록" 3줄. 2026-11에 카드 추천 탭을 한 화면에 맞추려고 뺐어요. 기록은 가계부 탭에서 봐요)
