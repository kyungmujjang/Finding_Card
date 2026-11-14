/* =====================================================================
 * 맞후임 — 가계부 (book.js)
 * ---------------------------------------------------------------------
 * 화면 순서 (위 → 아래)
 *   1. 가계부 달력                renderBookCal   날짜마다 쓴 금액과 🎯💰⏳ 표시
 *   2. 고른 날의 상세             renderBookDay   그날 기록, 그날 혜택, "이 날 기록 추가"
 *   3. 이 달에 쓴 돈·아낀 돈·예산
 *   4. 돈 관련 군 생활 칸: 💵 월급 · 💰 적금 (service.js renderMoneyParts, 2026-11 군 생활 탭에서 옮김)
 *   ("이번 달 받을 수 있는 혜택"은 카드 추천 탭의 "이번 달 챙길 혜택" 상자 → plan.js renderBookBenefits)
 *   5. 받는 방식별 합계, 들어올 돈, 분류별·카드별 합계
 *   6. 이 달 전체 내역 (접어 둠), 직접 기록하기, 설정
 * ===================================================================== */

// ---------- 가계부 ----------
let viewMonth=null;

// ---------- 한 달 예산 ----------
// 사용자가 직접 넣은 예산만 써요. 넣지 않으면 예산 줄도, "월급 ○% 씀" 같은 경고도 없어요.
//   (2026-11 사용자 결정: 앱 방향은 절약 코치가 아니라 "군 생활 편의 지원"이라, 월급을 얼마나 썼는지 먼저 따지지 않아요.
//    잠깐 "예산이 없으면 월급을 예산으로 + 80% 넘게 쓰면 경고"를 넣었다가 뺐어요. 다시 넣지 마세요)
// 돌려주는 값: {amount} 또는 null
function budgetFor(d){ return S.budget>0 ? {amount:+S.budget} : null; }
// 그달 쓴 돈 (현금 포함 모든 기록)
function monthSpent(d){ const m=iso(d).slice(0,7); return S.usage.filter(u=>u.date.startsWith(m)).reduce((t,u)=>t+(+u.amount||0),0); }
const DOW="일월화수목금토";
function renderBook(){
  const cur=iso(today()).slice(0,7); const m=viewMonth||cur;
  const [y,mo]=m.split("-").map(Number);
  $("mlabel").textContent=`${y}년 ${mo}월`;
  // 다음 달: 예전엔 이번 달까지만 볼 수 있었어요. 휴가를 이 달력에서 미리 칠하게 되면서(2026-11)
  //   입대일이 있으면 전역하는 달까지 넘겨 볼 수 있게 했어요 (앞으로의 월급날·진급·전역도 같이 보여요)
  const maxM = bookMaxMonth();
  $("mnext").disabled = m>=maxM;
  const list=S.usage.filter(u=>u.date.startsWith(m)).reverse().sort((a,b)=>b.date.localeCompare(a.date));
  const spent=list.reduce((t,u)=>t+u.amount,0), saved=list.reduce((t,u)=>t+(u.value||0),0);
  $("spent").innerHTML=`${won(spent)}<small>원 썼어요</small>`;
  $("saved").innerHTML = list.length ? `카드 혜택으로 <b>${won(saved)}원</b> 아꼈어요 · ${list.length}건` : "이 달에는 기록이 없어요.";
  // 예산 (직접 넣은 사람만, budgetFor)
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
  // 위 네 칸은 "이 달에 결제한 것"의 혜택이에요. 아래 "앞으로 들어올 돈"은 지난달 결제분까지 모든 달이라
  //   숫자가 달라요 → 이름으로 구분해요 (2026-11 사용 후기 3: "입금 예정 9,310원"과 "들어올 돈 30,310원"이 헷갈렸어요)
  $("grid4").innerHTML=`<div><span>결제 때 바로 할인</span><b>${won(inst)}원</b></div><div><span>이 달 결제분 · 입금됨</span><b>${won(done+other)}원</b></div>
    <div><span>이 달 결제분 · 입금 전</span><b>${won(pend)}원</b></div><div><span>포인트 적립</span><b>${won(pt)}P</b></div>`;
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
  // 이번 달 혜택 상자와 달력
  renderBookCal(m, list);
  // 이 달 전체 내역 (접어 둔 목록)
  let html="", lastDay="";
  list.forEach(u=>{ if(u.date!==lastDay){ const d=new Date(u.date+"T12:00:00"); html+=`<div class="day">${d.getMonth()+1}월 ${d.getDate()}일 (${DOW[d.getDay()]})</div>`; lastDay=u.date; } html+=entryRow(u); });
  $("list").innerHTML = html || `<p class="empty">카드 추천 탭에서 "결제했어요"를 누르거나, 아래 버튼으로 직접 기록해 보세요.</p>`;
  bindEdit($("list"));
  if(typeof renderMoneyParts==="function") renderMoneyParts();   // 💵 월급 · 💰 적금 (service.js)
}
// ---------- 📱 통신비 자동납부 (2026-11) ----------
// 통신비는 통신사가 매달 정한 날에 카드에서 빠져나가요. 그날로 기록해야 "월 1회"·"매월 첫 건" 혜택과 입금 예정일이 맞아요.
// 그래서 ⚙️ 설정 탭 💳 내 카드에 "매달 ○일 · ○원 · 카드"를 한 번 넣어 두면
//   - 달력의 그날마다 📱 일정이 뜨고 (plan.js planEvents)
//   - 그날이 지났는데 아직 기록이 없으면 그날 보기에 "📱 통신비 ○원 기록하기" 버튼이 나와요
// 몰래 저절로 기록하지는 않아요: 요금이 달마다 조금씩 다르고, 잘못 쌓이면 실적·혜택 계산이 틀려져서 한 번 눌러서 확인하게 했어요.
// 저장: S.autopay = {day:25, amount:30000, card:"신한 나라사랑"} (없으면 null)
function autopayDay(ym){   // 그달 자동납부 날 "YYYY-MM-DD" (31일로 넣었는데 30일까지인 달은 마지막 날)
  const a=S.autopay; if(!a || !(+a.day>0)) return null;
  const [y,m]=ym.split("-").map(Number), dim=new Date(y,m,0).getDate();
  return `${ym}-${String(Math.min(+a.day,dim)).padStart(2,"0")}`;
}
function autopayDone(day){ return S.usage.some(u=>u.date===day && u.cat==="통신"); }   // 그날 통신 기록이 있으면 기록한 걸로 봐요
function autopayEvents(ym){
  const day=autopayDay(ym); if(!day) return [];
  const a=S.autopay;
  return [{day, icon:"📱", text:`통신비 자동납부${+a.amount>0?` ${won(a.amount)}원`:""} · ${payName(a.card||"현금")}${autopayDone(day)?" ✓ 기록함":""}`}];
}
// 그날 버튼으로 기록: 입력창에 말한 것처럼 run()에 넘겨서, 혜택 계산·기록을 평소와 똑같이 해요
//   예: "11월 25일 통신비 30000원 신한으로 썼어" (카드는 카드사 이름으로만 알아요, parse.js intentOf)
function autopayRecord(day){
  const a=S.autopay; if(!a) return;
  const d=new Date(day+"T12:00:00"), c=CARDS.find(x=>x.name===a.card);
  const by = !c ? "현금으로" : `${({"신한카드":"신한","KB국민카드":"KB","IBK기업은행":"IBK","하나카드":"하나"})[c.issuer]||c.short}으로`;
  run(`${d.getMonth()+1}월 ${d.getDate()}일 통신비 ${+a.amount||10000}원 ${by} 썼어`);
}

// ---------- 가계부 달력 ----------
let bkDay=null;   // 달력에서 고른 날 "YYYY-MM-DD"
// 달력 칸 금액: 반올림 없이 정확한 금액 ("6,500", "125,000") — 2026-11 사용자 결정 "반올림하지 말고 정확한 금액으로".
//   예전엔 "1.3만"·"7천"처럼 줄여서 6,500원이 "7천", 9,800원이 "10천"으로 보였어요.
//   좁은 칸(320px 폭에서 한 칸 약 37px)에 들어가게 자릿수가 많으면 글자를 줄여요(css .cal .cd em.n6·.n8)
function calWon(n){ return won(n); }
function calWonCls(n){ const len=won(n).length; return len>=8 ? "n8" : len>=6 ? "n6" : ""; }
function renderBookCal(m, list){
  const [y,mo]=m.split("-").map(Number), d=today();
  // 고른 날이 이 달이 아니면: 이번 달은 오늘, 지난 달은 선택 없음
  if(!bkDay || !bkDay.startsWith(m)) bkDay = m===ymOf(d) ? iso(d) : null;
  const ev=planEvents(m);                       // 🎯 혜택 날 · 💰 입금 · ⏳ 끝나는 날
  const byDay={}; list.forEach(u=>{ byDay[u.date]=(byDay[u.date]||0)+u.amount; });
  const first=new Date(y,mo-1,1), dim=new Date(y,mo,0).getDate();
  let cells=""; for(let i=0;i<first.getDay();i++) cells+=`<span class="cd empty"></span>`;
  for(let dd=1; dd<=dim; dd++){
    const day=iso(new Date(y,mo-1,dd)), es=ev[day]||[], spent=byDay[day]||0;
    const cls=["cd", day===iso(d)?"today":"", day===bkDay?"sel":"", (es.length||spent)?"has":""].join(" ");
    // 휴가 날은 휴가 종류 색으로 칸을 칠해요 (leave.js leaveTypeOn). 칠하기는 이 달력에서 날짜를 꾹 눌러서 해요 (leave.js bindLeavePaint, 2026-11)
    const lv=typeof leaveTypeOn==="function" ? leaveTypeOn(day) : null;
    // 휴가통제·훈련 기간은 빨간 빗금 (휴가 색 위에 겹쳐요, leave.js leaveBlockOn)
    const blk=typeof leaveBlockOn==="function" && leaveBlockOn(day);
    cells+=`<button type="button" class="${cls}${lv?" lv":""}${blk?" blk":""}" data-bday="${day}"${lv?` style="--lv:${leaveColor(lv)}"`:""} aria-label="${mo}월 ${dd}일${lv?`, ${lv}`:""}${blk?", 휴가 못 쓰는 날":""}${spent?`, ${won(spent)}원 씀`:""}${es.length?`, 일정 ${es.length}개`:""}">
      <span>${dd}</span><em${spent&&calWonCls(spent)?` class="${calWonCls(spent)}"`:""}>${spent?calWon(spent):""}</em><i>${[...new Set(es.filter(e=>e.cell!==false).map(e=>e.icon))].join("")}</i></button>`;
  }
  // 맨 위 [가계부] [휴가 칠하기] (leave.js bookModeHtml). 휴가 칠하기 모드면 아래 가계부 칸을 숨기고 휴가 정리 표
  if(typeof bookModeHtml==="function"){
    const mb=$("bk-mode"); mb.innerHTML=bookModeHtml();
    mb.querySelectorAll("[data-bkmode]").forEach(b=>b.onclick=()=>{ leaveMode(b.dataset.bkmode==="leave"); renderBookCal(m, list); });
    $("tab-book").classList.toggle("lvmode", !!lvOpen);
    const bl=$("bk-leave"); bl.hidden=!lvOpen; bl.innerHTML=lvOpen ? bookLeaveHtml() : "";
  }
  // 달력 위 휴가 종류 버튼(휴가 칠하기 모드일 때만) + 달력
  $("bk-cal").innerHTML=(typeof leaveBrushHtml==="function"?leaveBrushHtml():"")+`<div class="cal">${"일월화수목금토".split("").map(w=>`<span class="wd">${w}</span>`).join("")}${cells}</div>
    <p class="legend">🎯 혜택 · 💰 입금 · ⏳ 끝남${typeof svcInfo==="function"&&svcInfo(today())?" · 💵 월급 · 🎖️ 진급 · 🎉 전역 · 빨간 빗금: 휴가 못 쓰는 날":""}</p>`;
  $("bk-cal").querySelectorAll("[data-bday]").forEach(b=>b.onclick=()=>{ bkDay = bkDay===b.dataset.bday ? null : b.dataset.bday; renderBookCal(m, list); });
  if(typeof bindLeavePaint==="function") bindLeavePaint($("bk-cal"), ()=>renderBookCal(m, list));
  renderBookDay(ev);
}
// 고른 날의 상세: 그날 혜택 일정 + 그날 기록 + 기록 추가 버튼
function renderBookDay(ev){
  const box=$("bk-day");
  // 휴가 칠하기 중(종류를 고른 동안)엔 날짜를 누르면 칠해져서 "그날 기록을 볼 수 있어요" 안내가 틀려요 → 비워 둬요 (2026-11 사용자 테스트)
  if(!bkDay){ box.innerHTML = typeof lvOpen!=="undefined" && lvOpen && lvBrush ? "" : `<p class="empty">달력에서 날짜를 누르면 그날 기록과 혜택을 볼 수 있어요.</p>`; return; }
  const dt=new Date(bkDay+"T12:00:00"), es=ev[bkDay]||[];
  const recs=S.usage.filter(u=>u.date===bkDay);
  const sum=recs.reduce((t,u)=>t+u.amount,0), saved=recs.reduce((t,u)=>t+(u.value||0),0);
  box.innerHTML=`<div class="bdh"><b>${dt.getMonth()+1}월 ${dt.getDate()}일 (${DOW[dt.getDay()]})</b>${recs.length?`<span>${won(sum)}원 · 혜택 ${won(saved)}원</span>`:""}</div>
    ${es.length?`<div class="bdev">${es.map(e=>`<div>${e.icon} ${esc(e.text)}</div>`).join("")}</div>`:""}
    <div class="bdlist">${recs.length?recs.map(entryRow).join(""):`<p class="empty">이 날은 기록이 없어요.</p>`}</div>
    ${autopayDay(bkDay.slice(0,7))===bkDay && bkDay<=iso(today()) && !autopayDone(bkDay) ? `<button type="button" class="add" id="bk-autopay">통신비 ${won(+S.autopay.amount||10000)}원 기록하기</button>` : ""}
    <button type="button" class="add" id="bk-add">+ 이 날 기록 추가</button>`;
  bindEdit(box);
  $("bk-add").onclick=()=>openEntry(null, bkDay);
  if($("bk-autopay")) $("bk-autopay").onclick=()=>autopayRecord(bkDay);
}
// 달력에서 넘겨 볼 수 있는 마지막 달 ("YYYY-MM")
//   입대일이 있으면 전역하는 달까지(앞으로의 월급날·진급·전역·휴가 칠하기), 없으면 12달 뒤까지 (2026-11)
function bookMaxMonth(){
  const cur=iso(today()).slice(0,7);
  const si=typeof svcInfo==="function" ? svcInfo(today()) : null;
  if(si){ const e=iso(si.end).slice(0,7); return e>cur ? e : cur; }
  const [yy,mm]=cur.split("-").map(Number); return iso(new Date(yy, mm-1+12, 1, 12)).slice(0,7);
}
// ---------- 년·월 눌러서 바로 가기 (바텀시트, 2026-11 사용자 의견 "위에 년 월 눌러서 다른 날짜로 이동") ----------
//   예전엔 ‹ › 로 한 달씩만 넘겨서, 몇 달 뒤 휴가를 칠하거나 지난 기록을 보려면 여러 번 눌러야 했어요.
//   [‹ 2026년 ›] + 1~12월 버튼. 갈 수 있는 끝 달(bookMaxMonth) 뒤는 꺼 두고, 앞쪽은 입대한 해·가장 오래된 기록의 해까지
function monthPickOpen(){
  const cur=iso(today()).slice(0,7), view=viewMonth||cur, maxM=bookMaxMonth();
  const si=typeof svcInfo==="function" ? svcInfo(today()) : null;
  const firstRec=(S.usage||[]).reduce((a,u)=>!a||u.date<a?u.date:a, "");
  const minY=Math.min(+cur.slice(0,4), si?si.start.getFullYear():9999, firstRec?+firstRec.slice(0,4):9999), maxY=+maxM.slice(0,4);
  let y=+view.slice(0,4);
  let d=$("mpdlg");
  if(!d){ d=document.createElement("dialog"); d.id="mpdlg"; d.className="mpdlg sheet"; document.body.appendChild(d);   // 바텀시트 (util.js sheetHead)
    d.addEventListener("click", e=>{ if(e.target===d) d.close(); }); }
  const draw=()=>{
    const ms=[...Array(12)].map((_,i)=>{ const k=`${y}-${String(i+1).padStart(2,"0")}`;
      return `<button type="button" data-mpm="${k}" class="${k===view?"on":""}${k===cur?" now":""}"${k>maxM?" disabled":""}>${i+1}월</button>`; }).join("");
    d.setAttribute("aria-label","달 고르기");
    // 제목은 안 달아요: 년·월을 눌러서 연 창이라 "어느 달로 갈까요?"는 너무 당연한 말이에요 (2026-11 사용자 의견)
    d.innerHTML=`${sheetHead("")}
      <div class="mpy"><button type="button" id="mpPrev" aria-label="이전 해"${y<=minY?" disabled":""}>‹</button><b>${y}년</b><button type="button" id="mpNext" aria-label="다음 해"${y>=maxY?" disabled":""}>›</button></div>
      <div class="mpgrid">${ms}</div>
      <div class="sfoot"><button type="button" id="mpToday">이번 달</button><button type="button" id="mpClose">닫기</button></div>`;
    $("mpPrev").onclick=()=>{ y--; draw(); }; $("mpNext").onclick=()=>{ y++; draw(); };
    d.querySelectorAll("[data-mpm]").forEach(b=>b.onclick=()=>{ d.close(); viewMonth=b.dataset.mpm===cur?null:b.dataset.mpm; renderBook(); });
    $("mpToday").onclick=()=>{ d.close(); viewMonth=null; renderBook(); };
    $("mpClose").onclick=()=>d.close();
  };
  draw();
  if(!d.open) d.showModal();
}
function shiftMonth(n){
  const cur=iso(today()).slice(0,7); const [y,m]=(viewMonth||cur).split("-").map(Number);
  const d=new Date(y,m-1+n,1); viewMonth=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`; renderBook();
}

// ---------- 기록 고치기 ----------
let editing=null;
// id가 있으면 그 기록 고치기, 없으면 새로 기록 (date를 주면 그 날짜로 시작)
function openEntry(id, date){
  editing = id ? S.usage.find(u=>u.id===id) : null;
  // 새로 직접 기록할 때 결제 수단은 마지막으로 기록한 수단 (2026-11, 예전엔 늘 "현금"이라 카드로 낸 걸 적을 때 매번 바꿔야 했어요)
  const lastCard=(S.usage[S.usage.length-1]||{}).card || "현금";
  const u = editing || {date:date||iso(today()), place:"", amount:"", cat:"기타", card:lastCard, value:0, memo:""};
  $("dtitle").textContent = editing ? "기록 고치기" : "직접 기록하기";
  catPicked=false;
  $("f-date").value=u.date; $("f-amount").value=u.amount; $("f-place").value=u.place;
  const curCat=u.cat||inferCat(u.place), cats=CAT_LIST.includes(curCat) ? CAT_LIST : [curCat, ...CAT_LIST];   // 목록에 없는 예전 분류도 지워지지 않게
  $("f-cat").innerHTML=cats.map(c=>`<option ${c===curCat?"selected":""}>${esc(c)}</option>`).join("");
  // 결제 수단: 가진 카드(최대 4장) + 현금이라 고르기 상자 대신 큰 버튼 줄 (CLAUDE.md 버튼 규칙 ⑤, 2026-11 통일성 점검).
  //   지금 기록의 카드를 뺀 경우(그 카드를 내 카드에서 뺐을 때)도 버튼은 남겨요. 값은 숨은 칸 #f-card 그대로
  const payOpts=[...new Set([...myCards().map(c=>c.name),u.card].filter(n=>n && n!=="현금")),"현금"].map(n=>[n, payName(n)]);
  $("f-card-wrap").innerHTML=pickRowHtml("f-card", "결제 수단", payOpts, u.card);
  $("f-value").value=u.value||0; $("f-memo").value=u.memo||"";
  $("f-ev").checked=!!u.cuEvent; syncEv();
  $("f-del").hidden=!editing;
  renderWhy(editing);
  $("dlg").showModal();
}
function syncEv(){ $("f-ev-wrap").hidden = !(/cu|씨유|gs|지에스|이마트24|편의점/i.test($("f-place").value) || $("f-cat").value==="편의점"); }
// 새 기록: 사용처를 치는 동안 분류를 바로 맞춰요(inferCat). 예전엔 칸을 벗어날 때(change)만 바뀌어서
//   사용처만 치고 바로 저장하면 "기타"로 남는 일이 있었어요 (2026-11 사용 후기 3). 분류를 직접 고르면 그 뒤로는 안 바꿔요
let catPicked=false;
$("f-place").addEventListener("input",()=>{ if(!editing && !catPicked){ const c=inferCat($("f-place").value); if([...$("f-cat").options].some(o=>o.value===c)) $("f-cat").value=c; } syncEv(); });
$("f-cat").addEventListener("change",()=>{ catPicked=true; syncEv(); });
$("dform").onsubmit=e=>{
  e.preventDefault();
  const v={date:$("f-date").value, amount:+$("f-amount").value||0, place:$("f-place").value.trim()||"기타", cat:$("f-cat").value, card:$("f-card").value, value:+$("f-value").value||0, memo:$("f-memo").value.trim()};
  v.cuEvent=$("f-ev").checked;
  v.catManual = v.cat!==inferCat(v.place);
  v.counts = v.card!=="현금" && countsForPerf(v.card, [], v.cat, v.place);   // 저장 뒤 recalcAll에서 받은 혜택까지 보고 다시 정해요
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
// 지우기: 폰 기본 확인 창(confirm) 대신 바로 지우고 아래에 "되돌리기"를 잠깐 띄워요 (2026-11 사용 후기 3).
//   confirm 창은 브라우저가 그려서 앱 말투(tone.js)가 안 먹고, 지운 뒤엔 되돌릴 수도 없었어요
$("f-del").onclick=()=>{
  if(!editing) return;
  const gone=editing, at=S.usage.indexOf(gone);
  const redo=()=>{ recalcAll(); save(); renderAll(); if(last) run(last.text,false); };
  S.usage=S.usage.filter(u=>u!==gone); $("dlg").close(); redo();
  undoSnack(`${gone.place} ${won(gone.amount)}원 기록을 지웠어요`, ()=>{ S.usage.splice(Math.min(at,S.usage.length),0,gone); redo(); });
};

// ---------- 설정 탭 (2026-11) ----------
// 예전엔 화면 맨 아래 접힌 "내 정보 설정" 하나에 다 있었어요. 이제 탭 하나로 빼고, 성격대로 칸을 나눴어요.
//   💳 내 카드 · 🏦 군 급여 계좌 · 🎖️ 군 복무 · 🎯 추천 방식 · 🖥️ 화면·소리   ← 여기(#setform)에 그려요
//   ℹ️ 앱 정보(약관·기록 지우기·테스트 날짜)                                  ← index.html에 그대로 있어요 (✉️ 문의하기는 2026-11에 없앴어요)
// 칸 모양은 군 생활 탭과 같은 흰 카드(.svsec)예요. 머리줄은 .sth
const THEMES_UI=[["auto","폰 설정 따라가기"],["light","밝게"],["dark","어둡게"]];
// 설정 "군 급여 받는 은행" 아래 한 줄: 이번 달 들어오는 돈 = 봉급 − 적금 (pay.js payInfo)
function salaryIncomeLine(){
  const p=typeof payInfo==="function" ? payInfo(today()) : null;
  if(!p || !p.amount) return "";
  return `<p class="bs">이번 달 들어오는 돈 <b>${won(p.left)}원</b> (봉급 ${man(p.amount)}${p.saving?` − 적금 ${man(p.saving)}`:""})</p>`;
}
// 화면 테마: S.theme이 light·dark면 <html data-theme="…">로 고정, auto(기본)면 폰 설정(prefers-color-scheme)을 따라가요.
//   색은 css :root[data-theme="dark"] 등에 이미 있어요
function applyTheme(){
  const t=S.theme, r=document.documentElement;
  if(t==="light"||t==="dark") r.dataset.theme=t; else delete r.dataset.theme;
}
function renderSettings(){
  const f=$("setform");
  const mine=myCards().map(c=>c.name);
  // 2026-11 "설정 탭이 너무 복잡해요": 칸마다 한 줄(제목 + 지금 값)로 접어 두고, 누르면 입력 칸이 펼쳐져요 (폰 설정 앱처럼).
  //   right: 접힌 줄 오른쪽에 보일 지금 값 (예: "신한은행", "2027.7.11 전역")
  //   다시 그려도 펼친 칸은 펼친 채로 둬요 (아래 open 기억)
  const open={}; f.querySelectorAll("details[data-key]").forEach(d=>open[d.dataset.key]=d.open);
  // 줄 앞 아이콘 (util.js ICONS, 모래색 배지, 2026-11 "B 모래색 네모 배지")
  const SET_ICON={"st-cards":"card","st-perf":"chart","st-sal":"bank","st-svc":"star","st-reco":"sliders","st-view":"contrast"};
  const sec=(key,title,right,body)=>`<details class="svsec svfold stfold" data-key="${key}"${open[key]?" open":""}><summary class="ddh">${ico(SET_ICON[key])}<b>${title}</b>${right?`<span class="stv">${right}</span>`:""}</summary><div class="set">${body}</div></details>`;
  const lastIn=myCards().filter(c=>lastBadge(c.name)==="입력 전").length;
  const banks=typeof salaryBanks==="function" ? salaryBanks().map(salaryBankLabel) : [];
  const si=typeof svcInfo==="function" ? svcInfo(today()) : null;
  const themeL=(THEMES_UI.find(([v])=>v===(S.theme||"auto"))||THEMES_UI[0])[1];
  f.innerHTML =
  sec("st-cards","내 카드", `${mine.length}장`, `
    <div class="full mycards">${myCards().map(c=>`<span>${esc(c.short)}</span>`).join("")}<button type="button" id="pickCards">카드 고르기</button></div>
    <div class="full apay"><b>통신비 자동납부</b>
      <label>매달<select id="apDay"><option value="">안 함</option>${Array.from({length:31},(_,i)=>`<option value="${i+1}" ${+(S.autopay||{}).day===i+1?"selected":""}>${i+1}일</option>`).join("")}</select></label>
      <label>금액 (원)<input type="number" inputmode="numeric" step="1000" min="0" id="apAmt" value="${(S.autopay||{}).amount||""}" placeholder="예: 30000"></label>
      ${pickRowHtml("apCard","카드",[...myCards().map(c=>[c.name,c.short.replace(" 나라사랑","")]),["현금","현금"]],(S.autopay||{}).card||myCards()[0]?.name)}
      <button type="button" class="ddok" id="apSave">저장</button></div>
    ${pickRowHtml("stCarrier","쓰는 통신사",[["","잘 모름"],...CARRIERS.map(([n])=>[n,n])],S.carrier||"")}
    ${typeof payNotiSettingsHtml==="function" ? payNotiSettingsHtml() : ""}
    ${pickRowHtml("stMain","실적 모을 카드",[["","자동"],...myCards().map(c=>[c.name,c.short.replace(" 나라사랑","")])],S.mainCard||"")}
`) +
  // 오른쪽 값: 입력 전 카드가 있으면 "입력 전 n장", 다 넣었으면 카드 2장까지는 "신한 30만원 · 하나 30만원", 3장 이상은 "n장 입력" (2026-11 사용 후기 3)
  sec("st-perf","지난달 실적", lastIn?`<em class="warnc">입력 전 ${lastIn}장</em>`
    : myCards().length<=2 ? esc(myCards().map(c=>`${c.short.split(" ")[0]} ${man(S.last[c.name]||0)}`).join(" · ")) : `${myCards().length}장 입력`, `
    ${myCards().map(c=>`<label>${c.short}<input type="number" inputmode="numeric" step="10000" data-last="${c.name}" value="${S.last[c.name]||0}"></label>`).join("")}
    <details class="fold full" data-key="st-perf-more"><summary>더 고치기</summary><div class="set">
      <div class="head">이번 달 기록 전에 쓴 금액</div>
      ${myCards().map(c=>`<label>${c.short}<input type="number" inputmode="numeric" step="10000" data-base="${c.name}" value="${S.base[c.name]||0}"></label>`).join("")}
      ${mine.includes("신한 나라사랑")?pickRowHtml("shPay","신한 캐시백 입금 시기",[["unknown","모름"],["3biz","3영업일 안"],["next20","다음 달 20일"]],S.shinhanPay||"unknown"):""}</div></details>`) +
  sec("st-sal","군 급여 받는 은행", banks.length?esc(banks.join("·")):`<em class="warnc">입력 전</em>`,
      `<div class="full">${salaryFormHtml("st")}${salaryIncomeLine()}<button type="button" class="ddok stsave" id="salSave">저장</button></div>`) +
  (typeof svcSettingsHtml==="function" ? sec("st-svc","군 복무", si?`${esc(si.br.label)} · ${si.end.getFullYear()%100}.${si.end.getMonth()+1}.${si.end.getDate()} ${si.br.end}`:`<em class="warnc">입대일 입력 전</em>`, svcSettingsHtml("sv")) : "") +
  // 화면 이름은 쉬운 말로 (2026-11 사용 후기 3: "체감 가치"가 무슨 뜻인지 몰랐어요). 코드 값(value·amount)은 그대로
  sec("st-reco","추천 방식", esc(S.scoreMode==="amount"?"금액 큰 순":"받기 쉬운 것 먼저"), `
    ${pickRowHtml("scoreMode","추천 기준",[["value","받기 쉬운 것 먼저","바로 할인·확실한 혜택"],["amount","금액 큰 순"]],S.scoreMode==="amount"?"amount":"value")}
    <label class="full chk"><span><input type="checkbox" id="noPoints" ${S.noPoints?"checked":""}> 포인트는 잘 안 써요</span></label>
    <label class="full chk"><span><input type="checkbox" id="useModel" ${S.useModel!==false?"checked":""}> 내 기록으로 추천 조정 (시험 중)</span></label>`) +
  sec("st-view","화면·소리", esc(themeL), `
    ${pickRowHtml("stTheme","화면 색",THEMES_UI,S.theme||"auto")}
    ${typeof MAP_APPS!=="undefined"?pickRowHtml("stMapApp","지도 앱",MAP_APPS,S.mapApp||"naver"):""}
    ${pickRowHtml("stTone","말투",[["rank","후임 말투","다나까"],["plain","해요체"]],S.toneMode==="plain"?"plain":"rank")}
    <label class="full chk"><span><input type="checkbox" id="stSpeak" ${S.speak?"checked":""}> 결과를 소리로 읽어 주기</span></label>`);
  // 급여 계좌: 칸마다 바로 저장하면 설정 화면이 다시 그려져서 다음 칸을 못 눌러요 → 버튼으로 한 번에
  bindSalaryForm("st");
  $("salSave").onclick=()=>{ setSalaryAccts(readSalaryForm("st")); changed(); };
  // 카드 고르기: 처음 화면과 같은 "나라사랑카드 4장 중 고르기" 화면을 열어요
  $("pickCards").onclick=()=>openOnboard("cardsOnly");
  // 쓰는 통신사: "통신비"라고만 해도 그 통신사 혜택으로 계산해요 (parse.js carrierOK, 2026-11)
  $("stCarrier").onchange=e=>{ S.carrier=e.target.value; changed(); };
  // 실적 모을 카드(S.mainCard, 2026-11): 혜택이 같거나 없는 결제를 어느 카드 실적에 쌓을지. 비우면 앱이 다음 실적 조건에 가까운 카드로 (recommend.js byPerf)
  $("stMain").onchange=e=>{ S.mainCard=e.target.value; changed(); };
  if(typeof bindPayNotiSettings==="function") bindPayNotiSettings();   // 📲 결제 알림 자동 기록 (앱에서만, sms.js)
  // 통신비 자동납부: "저장"을 눌러야 저장해요 (칸마다 저장하면 다시 그려져서 다음 칸을 못 눌러요)
  $("apSave").onclick=()=>{ const day=+$("apDay").value;
    S.autopay = day ? {day, amount:Math.max(0,+$("apAmt").value||0), card:$("apCard").value} : null; save(); renderAll(); hint(day?`매달 ${day}일 통신비 자동납부를 달력에 넣었어요.`:"통신비 자동납부를 뺐어요."); };
  $("scoreMode").onchange=e=>{S.scoreMode=e.target.value;changed();};
  $("noPoints").onchange=e=>{S.noPoints=e.target.checked;changed();};
  $("useModel").onchange=e=>{S.useModel=e.target.checked;changed();};
  // "IBK 현역병 인정" 체크칸은 2026-11에 없앴어요. 입대일·전역일로 판단해요 (calc.js soldierAt)
  // 설정에서 고친 지난달 실적은 "직접 입력(확정)"으로 표시
  f.querySelectorAll("[data-last]").forEach(i=>i.onchange=()=>{ setLast(i.dataset.last, i.value, "user"); changed(); });
  f.querySelectorAll("[data-base]").forEach(i=>i.onchange=()=>{S.base[i.dataset.base]=+i.value||0;changed();});
  if($("shPay")) $("shPay").onchange=e=>{S.shinhanPay=e.target.value;changed();};
  // 화면·소리: 카드 혜택 계산과 상관없어서 저장만 해요 (changed()로 전부 다시 계산할 필요 없어요)
  $("stTheme").onchange=e=>{ S.theme=e.target.value; save(); applyTheme(); };
  if($("stMapApp")) $("stMapApp").onchange=e=>{ S.mapApp=e.target.value; save(); };   // 할인업소 탭은 열 때 다시 그려서 바로 반영돼요
  $("stSpeak").onchange=e=>{ S.speak=e.target.checked; save(); };
  // 말투 (tone.js): 바꾸면 화면 글자를 원래 글에서 다시 바꿔요
  $("stTone").onchange=e=>{ S.toneMode=e.target.value; save(); renderAll(); if(typeof toneRefresh==="function") toneRefresh(); };
  // 군 복무 칸 (service.js). 입대일·진급일은 카드 혜택 계산과 상관없어서 changed() 대신 화면만 다시 그려요
  if(typeof bindSvcSettings==="function") bindSvcSettings(f, "sv");
  // 아래 "앱 정보" 칸(index.html에 그대로 있는 칸)의 값
  $("testDate").value=S.testDate||"";
  // "홈 화면에 추가" 안내(예전 install.js)는 2026-11에 없앴어요. 카드 추천 탭 맨 위를 크게 차지해서
  // 추천 결과가 입력 칸 뒤로 가려졌거든요. 
}
function changed(){ recalcAll(); save(); renderAll(); if(last) run(last.text,false); else if(lastSearch) renderSearch(lastSearch); }
// 보이는 탭만 그려요 (2026-11 성능 점검): 예전엔 기록 한 번에 안 보이는 달력·가계부·설정·군 생활 탭까지 다 다시 그려서
//   폰에서 0.5초 넘게 멈췄어요. 안 보이는 탭은 그 탭을 열 때 그려요 (main.js showTab이 renderBook·renderSettings·renderSvcTab을 불러요)
const tabShown = k => { const t=$("tab-"+k); return !!t && !t.hidden; };
function renderAll(){
  if(tabShown("book")) renderBook();
  const d=today(); const sp=SPECIAL.includes(iso(d).slice(5));
  $("today").textContent=`${d.getMonth()+1}월 ${d.getDate()}일${S.testDate?" (테스트 날짜)":""}${sp?" · 기념일 혜택일":""}`;
  applyTheme(); if(tabShown("set")) renderSettings(); renderMyCards(); renderRollover(); renderPerfAsk();
  if(typeof renderSvcTab==="function" && tabShown("svc")) renderSvcTab();     // 군 생활 탭 (service.js)
  if(typeof renderBookBenefits==="function") renderBookBenefits(ymOf(today()));   // 카드 추천 탭의 "이번 달 챙길 혜택" (plan.js)
  updateTipButton();
  // 앱은 군 생활 탭부터 열려요. 카드 추천 탭에 "새 달 실적 확인" 상자(rollover.js)가 떠 있으면
  // 놓치지 않게 탭 이름 옆에 작은 점을 찍어요 (css .tabs button.dot)
  $("t-reco").classList.toggle("dot", !$("rollover").hidden);
  if(typeof toneRefresh==="function") toneRefresh();   // 날짜·계급이 바뀌면 말투도 (tone.js)
  if(typeof toneNameRefresh==="function") toneNameRefresh();   // 앱 이름: 늘 "맞후임" (tone.js)
}

// 입력 하나로 두 가지를 해요 (예전 "카드 추천" + "내 카드 혜택 찾기"를 합쳤어요)
//   금액이 있으면  → 카드별로 받을 금액을 계산해서 한 장 추천 (recommend.js, ui.js)
//   금액이 없으면  → 그곳·그 분야에서 내 카드들이 주는 혜택 모아 보기 (cards.js renderSearch)
let lastSearch=null;
function run(text, fromVoice){
  // 결제 문자를 입력창에 붙여넣었으면 기록 미리 보기로 (sms.js, 2026-11). 음성 입력은 문자일 리 없어서 빼요
  if(!fromVoice && typeof smsLike==="function" && smsLike(text)){ last=null; lastSearch=null; hint(""); smsPreview(smsParse(text), $("result")); return; }
  text=fixSpeech(text); if(!text) return;
  if(fromVoice && !S.voiceUsed){ S.voiceUsed=true; save(); }   // 음성을 한 번 쓰면 💡 TIP "🎤 말해도 돼요" 안내가 빠져요 (alerts.js refTips)
  const it=intentOf(text);
  const pd=parseDate(text, today()), pq=parseQuery(pd.rest);
  if(pq.amount==null){
    last=null;
    if(it.record){ renderResult(null); lastSearch=null;
      hint("얼마였는지도 알려주세요. 예: 어제 편의점 4천원 썼어", true);
      if(fromVoice && S.speak) say("얼마였는지도 말해 주세요"); return; }
    if(!pq.place){ renderResult({error:"어디서 쓰는지 알려주세요. 예: 스타벅스, 카페, 여행"}); return; }
    lastSearch=pq.place;
    const r=renderSearch(pq.place);
    if(fromVoice && S.speak && r){
      const names=r.cards.filter(x=>x.live).map(x=>x.c.short).slice(0,3);
      say(names.length ? `${r.label} 혜택은 ${names.join(", ")} 카드에 있어요. 금액도 말하면 한 장 골라 드려요.` : `${r.label}에서 지금 받을 수 있는 전용 혜택은 없어요.`);
    }
    return;
  }
  lastSearch=null;
  const res=recommend(text); renderResult(res);
  if(it.record && res.rank){
    if(it.card){ pay(it.card, fromVoice); return; }
    hint(it.missing ? `${it.missing} 나라사랑카드는 내 카드에 없어요. 어떤 카드로 냈는지 아래에서 골라 주세요.` : "어떤 카드로 냈는지 아래에서 골라 주세요.");
    if(fromVoice && S.speak) say("어떤 카드로 냈는지 골라 주세요");
    return;
  }
  if(fromVoice && S.speak && res.rank) speak(res);
}
// 소리로 읽기 (마이크로 물어봤을 때만, 설정 S.speak — 기본 켜짐)
//  - 목소리: 앱이 고르지 않아요. 언어만 "ko-KR"로 정하면 폰에 깔린 기본 한국어 목소리로 읽어요
//    (아이폰: 설정 → 손쉬운 사용 → 읽기 및 말하기에서 고른 목소리, 안드로이드: Google 음성 등).
//    그래서 폰마다 목소리가 달라요. 목소리 파일을 앱에 넣거나 서버로 보내지 않아요.
//  - 말투: 화면 글자와 같게 계급 말투로 바꿔서 읽어요 (tone.js toneText).
//  - 기본으로 켜져 있어서, 처음 한 번만 "설정에서 끌 수 있어요"를 안내 줄에 붙여요 (S.speakSeen).
function say(msg){
  if(!("speechSynthesis" in window)) return;
  if(typeof toneText==="function") msg=toneText(msg, toneMode());
  const u=new SpeechSynthesisUtterance(msg); u.lang="ko-KR"; speechSynthesis.cancel(); speechSynthesis.speak(u);
  if(!S.speakSeen){
    S.speakSeen=true; save();
    const h=$("hint"), note="🔊 소리로 읽었어요 · ⚙️ 설정 탭 → 화면·소리에서 끌 수 있어요";
    h.textContent = h.textContent ? `${h.textContent} ${note}` : note;
  }
}
function speak(res){
  if(!("speechSynthesis" in window)) return;
  const w=res.rank[0];
  const msg = res.unknown ? "모르는 사용처예요. 다시 말해 주세요."
    : res.top>0 ? `${w.card.short} 카드로 결제하세요. ${won(res.top)}원 혜택이에요.`
    : `혜택 있는 카드가 없어요. 실적을 위해 ${w.card.short} 카드를 쓰세요.`;
  say(msg);
}
