// 어떤 카드 낼까 — 가계부
// 월별 지출, 들어올 돈, 분류별 집계, 기록 고치기 창이에요.

// ---------- 가계부 ----------
let viewMonth=null;
const DOW="일월화수목금토";
function renderBook(){
  const cur=iso(today()).slice(0,7); const m=viewMonth||cur;
  const [y,mo]=m.split("-").map(Number);
  $("mlabel").textContent=`${y}년 ${mo}월`;
  $("mnext").disabled = m>=cur;
  const list=S.usage.filter(u=>u.date.startsWith(m)).reverse().sort((a,b)=>b.date.localeCompare(a.date));
  const spent=list.reduce((t,u)=>t+u.amount,0), saved=list.reduce((t,u)=>t+(u.value||0),0);
  $("spent").innerHTML=`${won(spent)}<small>원 썼어요</small>`;
  $("saved").innerHTML = list.length ? `카드 혜택으로 <b>${won(saved)}원</b> 아꼈어요 · ${list.length}건` : "이 달에는 기록이 없어요.";
  // 예산
  let b=`<label>한 달 예산 <input type="number" inputmode="numeric" step="10000" id="budgetIn" value="${S.budget||""}" placeholder="예: 400000">원</label>`;
  if(S.budget>0){
    const left=S.budget-spent, pct=Math.min(100,spent/S.budget*100);
    let extra="";
    if(m===cur){ const d=today(); const days=new Date(y,mo,0).getDate()-d.getDate()+1; if(left>0) extra=` · 남은 ${days}일 동안 하루 ${won(Math.floor(left/days))}원`; }
    b=`<div class="bar"><i class="${left<0?"over":""}" style="width:${pct}%"></i></div><div>${left>=0?`예산 ${won(S.budget)}원 중 ${won(left)}원 남았어요${extra}`:`예산보다 ${won(-left)}원 더 썼어요`}</div>`+b;
  }
  $("budget").innerHTML=b;
  $("budgetIn").onchange=e=>{ S.budget=+e.target.value||0; save(); renderBook(); };
  // 받는 방식별
  const now=iso(today()); let inst=0, done=0, pend=0, pt=0, other=0;
  list.forEach(u=>{ const o=breakdown(entryParts(u),u.date); inst+=o.instant; pt+=o.point; other+=o.other;
    o.cash.forEach(c=>{ if(c.eta && c.eta<=now) done+=c.value; else pend+=c.value; }); });
  $("grid4").innerHTML=`<div><span>결제 때 바로 할인</span><b>${won(inst)}원</b></div><div><span>계좌로 받은 돈 (예상)</span><b>${won(done+other)}원</b></div>
    <div><span>입금 예정</span><b>${won(pend)}원</b></div><div><span>포인트 적립</span><b>${won(pt)}P</b></div>`;
  const ups=[]; S.usage.forEach(u=>breakdown(entryParts(u),u.date).cash.forEach(c=>{ if(!c.eta || c.eta>now) ups.push({...c, card:u.card, place:u.place}); }));
  const byEta={}; ups.forEach(c=>{ const k=(c.eta||"미확인")+"|"+c.card; byEta[k]=byEta[k]||{eta:c.eta,card:c.card,v:0,n:0}; byEta[k].v+=c.value; byEta[k].n++; });
  const ul=Object.values(byEta).sort((a,b)=>(a.eta||"9").localeCompare(b.eta||"9"));
  $("upcoming").innerHTML = ul.length ? ul.map(x=>`<div><span><i style="background:${payColor(x.card)}"></i>${x.eta?md(x.eta):"날짜 미확인"} · ${esc(payName(x.card))} ${x.n}건</span><b>${won(x.v)}원</b></div>`).join("")
    : `<p class="empty">아직 들어올 캐시백·환급이 없어요.</p>`;
  // 분류별
  const byCat={}; list.forEach(u=>{ const c=u.cat||inferCat(u.place); byCat[c]=(byCat[c]||0)+u.amount; });
  const cats=Object.entries(byCat).sort((a,b)=>b[1]-a[1]); const max=cats.length?cats[0][1]:1;
  $("cats").innerHTML = cats.length ? cats.map(([c,v])=>`<div class="ct"><span>${esc(c)}</span><div class="bar"><i style="width:${v/max*100}%"></i></div><span>${won(v)}원</span></div>`).join("") : `<p class="empty">기록이 쌓이면 분류별로 보여드려요.</p>`;
  const byCard={}; list.forEach(u=>{ byCard[u.card]=byCard[u.card]||{a:0,v:0}; byCard[u.card].a+=u.amount; byCard[u.card].v+=u.value||0; });
  $("cardsum").innerHTML=Object.entries(byCard).sort((a,b)=>b[1].a-a[1].a).map(([n,o])=>`<span><i style="background:${payColor(n)}"></i>${esc(payName(n))} ${won(o.a)}원${o.v?` · 혜택 ${won(o.v)}원`:""}</span>`).join("");
  // 날짜별 내역
  let html="", lastDay="";
  list.forEach(u=>{ if(u.date!==lastDay){ const d=new Date(u.date+"T12:00:00"); html+=`<div class="day">${d.getMonth()+1}월 ${d.getDate()}일 (${DOW[d.getDay()]})</div>`; lastDay=u.date; } html+=entryRow(u); });
  $("list").innerHTML = html || `<p class="empty">카드 추천 탭에서 "결제했어요"를 누르거나, 아래 버튼으로 직접 기록해 보세요.</p>`;
  bindEdit($("list"));
}
function shiftMonth(n){
  const cur=iso(today()).slice(0,7); const [y,m]=(viewMonth||cur).split("-").map(Number);
  const d=new Date(y,m-1+n,1); viewMonth=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`; renderBook();
}

// ---------- 기록 고치기 ----------
let editing=null;
function openEntry(id){
  editing = id ? S.usage.find(u=>u.id===id) : null;
  const u = editing || {date:iso(today()), place:"", amount:"", cat:"기타", card:"현금", value:0, memo:""};
  $("dtitle").textContent = editing ? "기록 고치기" : "직접 기록하기";
  $("f-date").value=u.date; $("f-amount").value=u.amount; $("f-place").value=u.place;
  $("f-cat").innerHTML=CAT_LIST.map(c=>`<option ${c===(u.cat||inferCat(u.place))?"selected":""}>${esc(c)}</option>`).join("");
  $("f-card").innerHTML=[...new Set([...myCards().map(c=>c.name),u.card].filter(n=>n && n!=="현금")),"현금"].map(n=>`<option value="${n}" ${n===u.card?"selected":""}>${esc(payName(n))}</option>`).join("");
  $("f-value").value=u.value||0; $("f-memo").value=u.memo||"";
  $("f-ev").checked=!!u.cuEvent; syncEv();
  $("f-del").hidden=!editing;
  renderWhy(editing);
  $("dlg").showModal();
}
function syncEv(){ $("f-ev-wrap").hidden = !(/cu|씨유|gs|지에스|이마트24|편의점/i.test($("f-place").value) || $("f-cat").value==="편의점"); }
$("f-place").addEventListener("change",()=>{ if(!editing) $("f-cat").value=inferCat($("f-place").value); syncEv(); });
$("f-cat").addEventListener("change",syncEv);
$("dform").onsubmit=e=>{
  e.preventDefault();
  const v={date:$("f-date").value, amount:+$("f-amount").value||0, place:$("f-place").value.trim()||"기타", cat:$("f-cat").value, card:$("f-card").value, value:+$("f-value").value||0, memo:$("f-memo").value.trim()};
  v.cuEvent=$("f-ev").checked;
  v.catManual = v.cat!==inferCat(v.place);
  v.counts = v.card!=="현금" && !(v.card==="KB국민 나라사랑" && v.cat==="대중교통");
  if(editing){
    const valueTyped = v.value!==editing.value && v.card===editing.card && v.amount===editing.amount && v.date===editing.date && v.place===editing.place && v.cuEvent===!!editing.cuEvent;
    v.manual = valueTyped ? true : (editing.manual && v.card===editing.card && v.amount===editing.amount ? true : false);
    if(valueTyped){ const it=editing.items||[]; if(it.length){ const rest=it.slice(1).reduce((t,i)=>t+i.value,0); it[0].value=Math.max(v.value-rest,0); } }
    Object.assign(editing,v);
  } else {
    v.manual = v.value>0;
    S.usage.push({id:newId(), ...v, items:[]});
  }
  recalcAll(); save(); $("dlg").close(); renderAll(); if(last) run(last.text,false);
};
$("f-cancel").onclick=()=>$("dlg").close();
$("f-del").onclick=()=>{ if(editing && confirm("이 기록을 지울까요?")){ S.usage=S.usage.filter(u=>u!==editing); recalcAll(); save(); $("dlg").close(); renderAll(); if(last) run(last.text,false);} };

function renderSettings(){
  const f=$("setform");
  const mine=myCards().map(c=>c.name), hasIBK=mine.includes("IBK 나라사랑");
  f.innerHTML=`<div class="head">내가 가진 카드</div>
  ${CARDS.map(c=>`<label class="chk"><span><input type="checkbox" data-mine="${c.name}" ${mine.includes(c.name)?"checked":""}> ${c.short}</span></label>`).join("")}
  <label class="full">군 급여 받는 은행<select id="salary">${[["KB","KB"],["하나","하나"],["신한","신한"],["IBK","IBK"],["","해당 없음"]].map(([v,l])=>`<option value="${v}" ${S.salary===v?"selected":""}>${l}</option>`).join("")}</select></label>
  <div class="full prof"><span>소비 유형: <b>${esc(profileLabel())}</b></span><button type="button" id="redoSurvey">${S.profile?"설문 다시 하기":"설문 하기"}</button></div>
  <label class="full">추천 기준<select id="scoreMode"><option value="value" ${S.scoreMode!=="amount"?"selected":""}>체감 가치 (받는 형태·횟수 아끼기·다음 달 한도까지)</option><option value="amount" ${S.scoreMode==="amount"?"selected":""}>금액만</option></select></label>
  <label class="full chk"><span><input type="checkbox" id="noPoints" ${S.noPoints?"checked":""}> 포인트는 잘 안 써요</span></label>
  ${hasIBK?`<label class="full chk"><span><input type="checkbox" id="ibkSoldier" ${S.ibkSoldier!==false?"checked":""}> IBK 현역병 인정 (IBK 장병내일준비적금 보유, 또는 복무확인서 제출)</span></label>`:""}
  <div class="head">지난달 실적 (이번 달 한도를 정해요) <small class="muted">매달 1일 기록으로 자동으로 넘어가요</small></div>
  ${myCards().map(c=>`<label>${c.short}<input type="number" inputmode="numeric" step="10000" data-last="${c.name}" value="${S.last[c.name]||0}"></label>`).join("")}
  <div class="head">이번 달 지금까지 쓴 금액 (기록 전)</div>
  ${myCards().map(c=>`<label>${c.short}<input type="number" inputmode="numeric" step="10000" data-base="${c.name}" value="${S.base[c.name]||0}"></label>`).join("")}
  <label class="full">신한 캐시백 입금 시기<select id="shPay">
    <option value="unknown" ${S.shinhanPay==="unknown"?"selected":""}>모름</option>
    <option value="3biz" ${S.shinhanPay==="3biz"?"selected":""}>결제 후 3영업일 안</option>
    <option value="next20" ${S.shinhanPay==="next20"?"selected":""}>다음 달 20일 (주말이면 다음 영업일)</option></select></label>
  <label class="full">날짜 바꿔서 테스트 (비우면 오늘)<input type="date" id="testDate" value="${S.testDate||""}"></label>`;
  $("salary").onchange=e=>{S.salary=e.target.value;changed();};
  f.querySelectorAll("[data-mine]").forEach(i=>i.onchange=()=>{
    const sel=[...f.querySelectorAll("[data-mine]")].filter(x=>x.checked).map(x=>x.dataset.mine);
    if(!sel.length){ i.checked=true; return; }
    S.myCards = sel.length===CARDS.length ? null : sel; changed(); renderSettings(); });
  $("scoreMode").onchange=e=>{S.scoreMode=e.target.value;changed();};
  // 설문만 다시 하기 (처음 화면의 설문 단계부터)
  $("redoSurvey").onclick=()=>{ openOnboard("survey"); };
  $("noPoints").onchange=e=>{S.noPoints=e.target.checked;changed();};
  if($("ibkSoldier")) $("ibkSoldier").onchange=e=>{S.ibkSoldier=e.target.checked;changed();};
  // 설정에서 고친 지난달 실적은 "직접 입력(확정)"으로 표시
  f.querySelectorAll("[data-last]").forEach(i=>i.onchange=()=>{ setLast(i.dataset.last, i.value, "user"); changed(); });
  f.querySelectorAll("[data-base]").forEach(i=>i.onchange=()=>{S.base[i.dataset.base]=+i.value||0;changed();});
  $("shPay").onchange=e=>{S.shinhanPay=e.target.value;changed();};
  $("testDate").onchange=e=>{S.testDate=e.target.value;changed();};
  $("speakToggle").textContent = S.speak ? "결과 읽어주기 켜짐" : "결과 읽어주기 꺼짐";
}
function changed(){ recalcAll(); save(); renderAll(); if(last) run(last.text,false); }
function renderAll(){
  renderBook();
  const d=today(); const sp=SPECIAL.includes(iso(d).slice(5));
  $("today").textContent=`${d.getMonth()+1}월 ${d.getDate()}일${S.testDate?" (테스트 날짜)":""}${sp?" · 기념일 혜택일":""}`;
  renderSettings(); renderMonth(); renderHist(); renderBackup(); renderInstall(); renderRollover();
}

function run(text, fromVoice){
  text=fixSpeech(text); if(!text) return;
  const it=intentOf(text);
  const res=recommend(text); renderResult(res);
  if(it.record && res.rank){
    if(it.card){ pay(it.card, fromVoice); return; }
    hint("어떤 카드로 냈는지 아래에서 골라 주세요.");
    if(fromVoice && S.speak) say("어떤 카드로 냈는지 골라 주세요");
    return;
  }
  if(fromVoice && S.speak && res.rank) speak(res);
}
function say(msg){
  if(!("speechSynthesis" in window)) return;
  const u=new SpeechSynthesisUtterance(msg); u.lang="ko-KR"; speechSynthesis.cancel(); speechSynthesis.speak(u);
}
function speak(res){
  if(!("speechSynthesis" in window)) return;
  const w=res.rank[0];
  const msg = res.unknown ? "모르는 사용처예요. 다시 말해 주세요."
    : res.top>0 ? `${w.card.short} 카드로 결제하세요. ${won(res.top)}원 혜택이에요.`
    : `혜택 있는 카드가 없어요. 실적을 위해 ${w.card.short} 카드를 쓰세요.`;
  say(msg);
}
