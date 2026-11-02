/* =====================================================================
 * 어떤 카드 낼까 — 가계부 (book.js)
 * ---------------------------------------------------------------------
 * 화면 순서 (위 → 아래)
 *   1. 가계부 달력                renderBookCal   날짜마다 쓴 금액과 🎯💰⏳ 표시
 *   2. 고른 날의 상세             renderBookDay   그날 기록, 그날 혜택, "이 날 기록 추가"
 *   3. 이 달에 쓴 돈·아낀 돈·예산
 *   ("이번 달 받을 수 있는 혜택"은 따로 "이번 달 혜택" 탭으로 옮겼어요 → plan.js renderBookBenefits)
 *   5. 받는 방식별 합계, 들어올 돈, 분류별·카드별 합계
 *   6. 이 달 전체 내역 (접어 둠), 직접 기록하기, 설정
 * ===================================================================== */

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
  // 이번 달 혜택 상자와 달력
  renderBookCal(m, list);
  // 이 달 전체 내역 (접어 둔 목록)
  let html="", lastDay="";
  list.forEach(u=>{ if(u.date!==lastDay){ const d=new Date(u.date+"T12:00:00"); html+=`<div class="day">${d.getMonth()+1}월 ${d.getDate()}일 (${DOW[d.getDay()]})</div>`; lastDay=u.date; } html+=entryRow(u); });
  $("list").innerHTML = html || `<p class="empty">카드 추천 탭에서 "결제했어요"를 누르거나, 아래 버튼으로 직접 기록해 보세요.</p>`;
  bindEdit($("list"));
}
// ---------- 가계부 달력 ----------
let bkDay=null;   // 달력에서 고른 날 "YYYY-MM-DD"
// 달력 칸에 짧게 쓰는 금액: 12,500 → "1.3만", 8,000 → "8천"
function shortWon(n){
  if(n>=10000) return (Math.round(n/1000)/10).toString().replace(/\.0$/,"")+"만";
  if(n>=1000) return Math.round(n/1000)+"천";
  return String(n);
}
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
    cells+=`<button type="button" class="${cls}" data-bday="${day}" aria-label="${mo}월 ${dd}일${spent?`, ${won(spent)}원 씀`:""}${es.length?`, 일정 ${es.length}개`:""}">
      <span>${dd}</span><em>${spent?shortWon(spent):""}</em><i>${[...new Set(es.map(e=>e.icon))].join("")}</i></button>`;
  }
  $("bk-cal").innerHTML=`<div class="cal">${"일월화수목금토".split("").map(w=>`<span class="wd">${w}</span>`).join("")}${cells}</div>
    <p class="legend">숫자: 그날 쓴 돈 · 🎯 혜택 있는 날 · 💰 캐시백·적금 · ⏳ 혜택 끝남${typeof svcInfo==="function"&&svcInfo(today())?" · 💵 월급 · 🏖️ 휴가 · 🎖️ 진급 · 🎉 전역":""}</p>`;
  $("bk-cal").querySelectorAll("[data-bday]").forEach(b=>b.onclick=()=>{ bkDay = bkDay===b.dataset.bday ? null : b.dataset.bday; renderBookCal(m, list); });
  renderBookDay(ev);
}
// 고른 날의 상세: 그날 혜택 일정 + 그날 기록 + 기록 추가 버튼
function renderBookDay(ev){
  const box=$("bk-day");
  if(!bkDay){ box.innerHTML=`<p class="empty">달력에서 날짜를 누르면 그날 기록과 혜택을 볼 수 있어요.</p>`; return; }
  const dt=new Date(bkDay+"T12:00:00"), es=ev[bkDay]||[];
  const recs=S.usage.filter(u=>u.date===bkDay);
  const sum=recs.reduce((t,u)=>t+u.amount,0), saved=recs.reduce((t,u)=>t+(u.value||0),0);
  box.innerHTML=`<div class="bdh"><b>${dt.getMonth()+1}월 ${dt.getDate()}일 (${DOW[dt.getDay()]})</b>${recs.length?`<span>${won(sum)}원 · 혜택 ${won(saved)}원</span>`:""}</div>
    ${es.length?`<div class="bdev">${es.map(e=>`<div>${e.icon} ${esc(e.text)}</div>`).join("")}</div>`:""}
    <div class="bdlist">${recs.length?recs.map(entryRow).join(""):`<p class="empty">이 날은 기록이 없어요.</p>`}</div>
    <button type="button" class="add" id="bk-add">+ 이 날 기록 추가</button>`;
  bindEdit(box);
  $("bk-add").onclick=()=>openEntry(null, bkDay);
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
  const u = editing || {date:date||iso(today()), place:"", amount:"", cat:"기타", card:"현금", value:0, memo:""};
  $("dtitle").textContent = editing ? "기록 고치기" : "직접 기록하기";
  $("f-date").value=u.date; $("f-amount").value=u.amount; $("f-place").value=u.place;
  $("f-cat").innerHTML=CAT_LIST.map(c=>`<option ${c===(u.cat||inferCat(u.place))?"selected":""}>${esc(c)}</option>`).join("");
  $("f-card").innerHTML=[...new Set([...myCards().map(c=>c.name),u.card].filter(n=>n && n!=="현금")),"현금"].map(n=>`<option value="${n}" ${n===u.card?"selected":""}>${esc(payName(n))}</option>`).join("");
  $("f-value").value=u.value||0; $("f-memo").value=u.memo||"";
  $("f-ev").checked=!!u.cuEvent; syncEv();
  $("f-sd").checked=u.selfdev===true;     // 자기개발비 지원 대상 (selfdev.js)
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
  // 자기개발비: 체크하면 대상. 체크를 끄면 "아님"(false)으로 남겨서 군 생활 탭에서 다시 묻지 않아요
  //   (새 기록인데 체크 안 했으면 아직 안 정한 것으로 두고, 교육·도서 분류면 군 생활 탭에서 물어봐요)
  if($("f-sd").checked) v.selfdev=true; else if(editing && editing.selfdev===true) v.selfdev=false;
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
$("f-del").onclick=()=>{ if(editing && confirm("이 기록을 지울까요?")){ S.usage=S.usage.filter(u=>u!==editing); recalcAll(); save(); $("dlg").close(); renderAll(); if(last) run(last.text,false);} };

function renderSettings(){
  const f=$("setform");
  const mine=myCards().map(c=>c.name), hasIBK=mine.includes("IBK 나라사랑");
  f.innerHTML=`<div class="head">내가 가진 카드</div>
  <div class="full mycards">${myCards().map(c=>`<span>${esc(c.short)}</span>`).join("")}<button type="button" id="pickCards">카드 고르기</button></div>
  ${myCards().some(c=>c.group==="나라사랑")?`<label class="full">군 급여 받는 은행 (나라사랑카드)<select id="salary">${[["KB","KB"],["하나","하나"],["신한","신한"],["IBK","IBK"],["","해당 없음"]].map(([v,l])=>`<option value="${v}" ${S.salary===v?"selected":""}>${l}</option>`).join("")}</select></label>`:""}
  <div class="full prof"><span>소비 유형: <b>${esc(profileLabel())}</b></span><button type="button" id="redoSurvey">${S.profile?"설문 다시 하기":"설문 하기"}</button></div>
  <label class="full">추천 기준<select id="scoreMode"><option value="value" ${S.scoreMode!=="amount"?"selected":""}>체감 가치 (받는 형태·횟수 아끼기·다음 달 한도까지)</option><option value="amount" ${S.scoreMode==="amount"?"selected":""}>금액만</option></select></label>
  <label class="full chk"><span><input type="checkbox" id="noPoints" ${S.noPoints?"checked":""}> 포인트는 잘 안 써요</span></label>
  <label class="full chk"><span><input type="checkbox" id="useModel" ${S.useModel!==false?"checked":""}> 내 기록으로 추천 조정 (시험 중)
    <small class="muted">${modelInfo()}</small></span></label>
  ${appsInMine().map(a=>`<label class="full chk"><span><input type="checkbox" data-app="${a.id}" ${usesApp(a.id)?"checked":""}> ${esc(a.setting)}</span></label>`).join("")}
  ${hasIBK?`<label class="full chk"><span><input type="checkbox" id="ibkSoldier" ${S.ibkSoldier!==false?"checked":""}> IBK 현역병 인정 (IBK 장병내일준비적금 보유, 또는 복무확인서 제출)</span></label>`:""}
  ${typeof svcSettingsHtml==="function"?svcSettingsHtml():""}
  <div class="head">지난달 실적 (이번 달 한도를 정해요) <small class="muted">매달 1일 기록으로 자동으로 넘어가요</small></div>
  ${myCards().map(c=>`<label>${c.short}<input type="number" inputmode="numeric" step="10000" data-last="${c.name}" value="${S.last[c.name]||0}"></label>`).join("")}
  <div class="head">이번 달 지금까지 쓴 금액 (기록 전)</div>
  ${myCards().map(c=>`<label>${c.short}<input type="number" inputmode="numeric" step="10000" data-base="${c.name}" value="${S.base[c.name]||0}"></label>`).join("")}
  <label class="full">신한 캐시백 입금 시기<select id="shPay">
    <option value="unknown" ${S.shinhanPay==="unknown"?"selected":""}>모름</option>
    <option value="3biz" ${S.shinhanPay==="3biz"?"selected":""}>결제 후 3영업일 안</option>
    <option value="next20" ${S.shinhanPay==="next20"?"selected":""}>다음 달 20일 (주말이면 다음 영업일)</option></select></label>
  <label class="full">날짜 바꿔서 테스트 (비우면 오늘)<input type="date" id="testDate" value="${S.testDate||""}"></label>
  ${typeof TEST_PLACES!=="undefined" ? `<label class="full">근처 가게 테스트 위치 (개발용 · 이 기기에만 저장)<select id="testLoc"><option value="">실제 내 위치 (기본)</option>${TEST_PLACES.map(p=>`<option value="${p.id}">${p.label}</option>`).join("")}<option value="custom">직접 입력 (위도, 경도)</option></select></label>
  <label class="full" id="testLocCustomWrap" hidden>위도, 경도 (지도 앱에서 복사해 붙여 넣기)<input id="testLocCustom" inputmode="decimal" autocomplete="off" placeholder="예: 37.4979, 127.0276"></label>` : ""}
  ${typeof KAKAO_JS_KEY!=="undefined" && !KAKAO_JS_KEY ? `<label class="full">지도 키 (개발용 · 카카오 JavaScript 키, 이 기기에만 저장)<input id="kakaoKey" autocomplete="off" spellcheck="false" placeholder="비우면 근처 가게 버튼이 안 보여요"></label>` : ""}`;
  // 개발용 지도 키: 팀 키(map.js의 KAKAO_JS_KEY)가 아직 없을 때만 보여요. S(백업 대상)가 아니라 따로 저장해요.
  // 근처 가게 테스트 위치: 고르면 바로 저장. "직접 입력"은 아래 칸에 좌표를 넣었을 때 저장해요.
  if($("testLoc")){
    const cur=testLoc(), wrap=$("testLocCustomWrap"), inp=$("testLocCustom");
    const preset=cur && TEST_PLACES.find(p=>p.lat===cur.lat && p.lng===cur.lng);
    $("testLoc").value = !cur ? "" : preset ? preset.id : "custom";
    wrap.hidden = $("testLoc").value!=="custom";
    if(cur && !preset) inp.value=`${cur.lat}, ${cur.lng}`;
    $("testLoc").onchange=e=>{
      const v=e.target.value; wrap.hidden = v!=="custom";
      if(v==="custom"){ inp.focus(); return; }
      const p=TEST_PLACES.find(x=>x.id===v);
      setTestLoc(p ? {label:p.label, lat:p.lat, lng:p.lng} : null);
    };
    inp.onchange=()=>{
      const v=parseLatLng(inp.value);
      if(!v){ inp.setCustomValidity("위도, 경도 순서로 숫자 두 개를 넣어 주세요"); inp.reportValidity(); return; }
      inp.setCustomValidity(""); setTestLoc(v);
    };
  }
  if($("kakaoKey")){
    try{ $("kakaoKey").value=localStorage.getItem(MAP_DEV_KEY)||""; }catch(e){}
    $("kakaoKey").onchange=e=>{ try{ localStorage.setItem(MAP_DEV_KEY, e.target.value.trim()); }catch(err){} renderNearBtn(); };
  }
  if($("salary")) $("salary").onchange=e=>{S.salary=e.target.value;changed();};
  // 카드 고르기: 처음 화면과 같은 "카드사 → 종류 → 카드" 화면을 열어요
  $("pickCards").onclick=()=>openOnboard("cardsOnly");
  $("scoreMode").onchange=e=>{S.scoreMode=e.target.value;changed();};
  // 설문만 다시 하기 (처음 화면의 설문 단계부터)
  $("redoSurvey").onclick=()=>{ openOnboard("survey"); };
  $("noPoints").onchange=e=>{S.noPoints=e.target.checked;changed();};
  $("useModel").onchange=e=>{S.useModel=e.target.checked;changed();};
  if($("ibkSoldier")) $("ibkSoldier").onchange=e=>{S.ibkSoldier=e.target.checked;changed();};
  f.querySelectorAll("[data-app]").forEach(i=>i.onchange=()=>{ S.payApps={...(S.payApps||{}), [i.dataset.app]:i.checked}; changed(); });
  // 설정에서 고친 지난달 실적은 "직접 입력(확정)"으로 표시
  f.querySelectorAll("[data-last]").forEach(i=>i.onchange=()=>{ setLast(i.dataset.last, i.value, "user"); changed(); });
  f.querySelectorAll("[data-base]").forEach(i=>i.onchange=()=>{S.base[i.dataset.base]=+i.value||0;changed();});
  $("shPay").onchange=e=>{S.shinhanPay=e.target.value;changed();};
  $("testDate").onchange=e=>{S.testDate=e.target.value;changed();};
  // 군 복무 칸 (service.js). 입대일·진급일은 카드 혜택 계산과 상관없어서 changed() 대신 화면만 다시 그려요
  if(typeof bindSvcSettings==="function") bindSvcSettings(f);
  $("speakToggle").textContent = S.speak ? "결과 읽어주기 켜짐" : "결과 읽어주기 꺼짐";
}
function changed(){ recalcAll(); save(); renderAll(); if(last) run(last.text,false); else if(lastSearch) renderSearch(lastSearch); }
function renderAll(){
  renderBook();
  const d=today(); const sp=SPECIAL.includes(iso(d).slice(5));
  $("today").textContent=`${d.getMonth()+1}월 ${d.getDate()}일${S.testDate?" (테스트 날짜)":""}${sp?" · 기념일 혜택일":""}`;
  renderSettings(); renderMyCards(); renderHist(); renderBackup(); renderInstall(); renderRollover();
  if(typeof renderService==="function") renderService();   // 전역일 D-day (service.js)
  if(typeof renderSvcTab==="function") renderSvcTab();     // 군 생활 탭 (service.js)
  updateTipButton();
}

// 입력 하나로 두 가지를 해요 (예전 "카드 추천" + "내 카드 혜택 찾기"를 합쳤어요)
//   금액이 있으면  → 카드별로 받을 금액을 계산해서 한 장 추천 (recommend.js, ui.js)
//   금액이 없으면  → 그곳·그 분야에서 내 카드들이 주는 혜택 모아 보기 (cards.js renderSearch)
let lastSearch=null;
function run(text, fromVoice){
  text=fixSpeech(text); if(!text) return;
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
