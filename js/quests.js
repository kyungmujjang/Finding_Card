/* =====================================================================
 * 어떤 카드 낼까 — 퀘스트 (quests.js)
 * ---------------------------------------------------------------------
 * 군 생활 중 "챙기면 받을 수 있는 것"(적금 매칭지원금, 급여이체 혜택, 자기개발비, 포상휴가, 청원휴가…)을
 * 게임 퀘스트처럼 단계별로 보여줘요. 단계를 체크하거나, 앱이 알아서 확인할 수 있는 건 자동으로 완료돼요.
 * "소비를 부추기지 않아요" 원칙에 맞게, 돈을 쓰게 만드는 퀘스트는 넣지 않아요 (받을 것·아낄 것만).
 *
 *   - QUESTS            : 퀘스트 목록 (아래 표). 새 퀘스트는 여기에 한 줄 추가
 *   - questList(d)      : 지금 보여줄 퀘스트와 상태 [{q, steps:[체크], done, auto, hidden}]
 *   - questHtml() / bindQuest() : "군 생활" 탭의 퀘스트 칸 (service.js renderSvcTab이 불러요)
 *
 * 저장: S.quests = { 퀘스트 id: { steps:[true,false,…], done:true, hide:true } }  (기기에만 저장)
 *
 * 퀘스트 한 줄의 모양
 *   id, icon, title, reward(받는 것), steps(할 일 순서), ask(어디에 물어보면 되는지)
 *   show(ctx) : 이 사람에게 보여줄지 (없으면 항상)   auto(ctx): 앱이 알 수 있는 "이미 했어요" (없으면 체크로만)
 *   check     : 확인이 필요한 내용 (화면에 "확인 필요"로 나와요)
 *   ctx = { d:오늘, info:svcInfo, sv:savingsInfo, mine:가진 카드 이름 Set, banks:급여 은행 }
 *
 * ⚠ 숫자를 지어내지 않아요. 적금 내용은 국방부 장병내일준비적금 안내(2025-01)와 2026년 매칭 100%(2026-11 확인)만 썼고,
 *   포상휴가·청원휴가·e-book처럼 부대·해마다 다른 건 "어디에 확인하는지"만 적었어요.
 * ===================================================================== */

const QUESTS = [
  {id:"sv-join", icon:"💰", title:"장병내일준비적금 가입하기",
   reward:"전역할 때 넣은 돈만큼 나라에서 더 줘요 (2024~2026년 납입분은 원금의 100%)",
   steps:["나라사랑포털 앱에서 '장병내일준비적금 가입신청' 누르기", "가입자격확인서 신청·발급", "'장병내일준비적금 가입하기' → 은행 고르기", "은행 앱에서 적금 가입 (서로 다른 은행 2계좌까지)", "가계부 탭의 적금 칸에 한 달 납입액 넣기"],
   ask:"남은 복무 기간이 1개월 이상일 때만 새로 가입할 수 있어요. 문의: 국군재정관리단",
   show:c=>c.info.left>30, auto:c=>!!c.sv},
  {id:"sv-first", icon:"🗓️", title:"적금 첫 달은 직접 넣기",
   reward:"첫 달을 빠뜨리지 않으면 그달 매칭지원금도 받아요",
   steps:["적금 은행 이름과 계좌번호를 메모해 두기", "이번 달 납입액을 은행 앱으로 직접 넣기"],
   ask:"가입한 첫 달은 급여에서 자동으로 빠지지 않아요 (중앙공제·자동이체 모두 다음 달부터)",
   show:c=>!!c.sv && c.sv.from===iso(c.d).slice(0,7)},
  {id:"sal-bank", icon:"🏦", title:"급여 받는 은행 넣고 급여이체 혜택 챙기기",
   reward:"급여를 받는 은행의 나라사랑카드는 실적 조건이 면제되거나 혜택 횟수가 늘어나요",
   steps:["⚙️ 설정 탭의 '군 급여 받는 계좌'에 은행 넣기 (2개까지)"],
   show:c=>c.mineBanks.length>0, auto:c=>c.banks.some(b=>c.mineBanks.includes(b))},
  {id:"ibk-soldier", icon:"🪖", title:"IBK 현역병 인정 받기",
   reward:"IBK 나라사랑카드의 현역병 혜택 (PX 할인 등)",
   steps:["IBK 장병내일준비적금 가입, 또는 복무확인서 제출", "설정에서 'IBK 현역병 인정' 켜기"],
   show:c=>c.mine.has("IBK 나라사랑")},
  {id:"selfdev", icon:"📚", title:"자기개발비 지원 받기",
   reward:"책·강의·자격증 비용 일부를 지원받아요",
   steps:["부대 공지로 올해 한도·대상 확인", "결제하고 영수증 보관 (가계부 기록 메모에 '자기개발비'라고 적어 두면 찾기 쉬워요)", "청구하기"],
   ask:"한도·지원 비율은 해마다 달라요. 부대 공지나 인사담당에게 확인해요",
   form:"selfdev"},   // 올해 한도·청구한 금액을 넣으면 남은 금액을 보여줘요 (아래 selfdevLeft, 💸 놓치면 손해 칸에도 나와요)
  {id:"ebook", icon:"📖", title:"e-book 지원 받기",
   reward:"전자책을 지원받아 읽을 수 있어요",
   steps:["부대·국방부 공지에서 신청 방법 확인", "신청하기", "받으면 완료 체크"],
   check:"지원 방법·금액은 해마다 바뀌어서 공지로 확인이 필요해요"},
  {id:"memorial-leave", icon:"🎖️", title:"현충시설 방문하고 포상휴가 받기",
   reward:"포상휴가",
   steps:["우리 부대에 현충시설 방문 포상휴가 제도가 있는지 확인", "휴가·외출 때 현충시설 방문", "방문 인증(사진 등) 부대에 제출", "포상휴가를 받으면 '휴가' 칸에 넣기"],
   check:"부대·군마다 제도와 인정 기준이 달라요. 인사담당에게 확인해요"},
  {id:"job-leave", icon:"💼", title:"구직 청원휴가 받기",
   reward:"전역 전 면접·시험을 보러 갈 수 있는 청원휴가",
   steps:["인사담당에게 대상·일수 확인", "면접·시험 일정 증빙 준비", "휴가 신청", "승인되면 '휴가' 칸에 청원휴가로 넣기"],
   check:"대상과 일수는 규정·부대마다 달라서 확인이 필요해요",
   show:c=>c.info.left<=180},   // 전역 6개월 전부터 보여요
];

function questState(){ return S.quests || {}; }
// 자기개발비 남은 금액 (2026-11): 퀘스트 칸에 사용자가 넣은 올해 한도 − 청구한 금액
//   S.quests.selfdev = {..., year, limit, claimed}. 해가 바뀌면(year가 올해가 아니면) 없는 것으로 봐요 (새로 넣어야 해요)
//   한도는 해마다·부대마다 달라서 앱이 정하지 않아요 (지어내지 않으려고)
//   돌려주는 값: null(올해 한도를 안 넣음) 또는 {year, limit, claimed, left}
function selfdevLeft(d){
  const s=questState().selfdev||{}, y=d.getFullYear();
  if(s.year!==y || !(+s.limit>0)) return null;
  const claimed=Math.max(0,+s.claimed||0);
  return {year:y, limit:+s.limit, claimed, left:Math.max(0, +s.limit-claimed)};
}
function questCtx(d){
  const info=svcInfo(d);
  const mine=new Set(myCards().map(c=>c.name));
  return {d, info, sv: typeof savingsInfo==="function" ? savingsInfo(d) : null, mine,
    banks: typeof salaryBanks==="function" ? salaryBanks() : [],
    mineBanks: [...new Set(myCards().map(c=>c.bank).filter(Boolean))]};
}

// 지금 보여줄 퀘스트 (입대일이 없으면 빈 목록). 완료는 ① 앱이 확인(auto) ② 단계를 다 체크 ③ "완료" 누름
function questList(d){
  if(!svcInfo(d)) return [];
  const c=questCtx(d), st=questState();
  return QUESTS.filter(q=>!q.show || q.show(c)).map(q=>{
    const s=st[q.id]||{}, steps=q.steps.map((_,i)=>!!(s.steps||[])[i]);
    const auto=!!(q.auto && q.auto(c));
    return {q, steps, auto, done: auto || !!s.done || steps.every(Boolean), hidden:!!s.hide};
  });
}

// ---------- "군 생활" 탭의 퀘스트 칸 ----------
function questHtml(){
  const L=questList(today());
  const open=L.filter(x=>!x.done && !x.hidden), done=L.filter(x=>x.done && !x.hidden), hid=L.filter(x=>x.hidden);
  const shown=open.length+done.length;
  const card=x=>{
    const n=x.steps.filter(Boolean).length;
    return `<details class="fold qst${x.done?" done":""}" data-key="q-${x.q.id}"><summary>${x.q.icon} <b>${esc(x.q.title)}</b> <small class="muted">${x.done?"완료":`${n}/${x.q.steps.length}`}</small></summary>
      <p class="ddsub">🎁 ${esc(x.q.reward)}</p>
      <div class="cklist">${x.q.steps.map((t,i)=>`<label class="ck${x.steps[i]||x.done?" done":""}"><input type="checkbox" data-qstep="${x.q.id}:${i}" ${x.steps[i]||x.done?"checked":""} ${x.auto?"disabled":""}><span><b>${i+1}. ${esc(t)}</b></span></label>`).join("")}</div>
      ${x.auto?`<p class="ddnote">✓ 앱에 넣은 내용으로 완료를 확인했어요.</p>`:""}
      ${x.q.form==="selfdev"?questSelfdevForm():""}
      ${x.q.ask?`<p class="ddnote">${esc(x.q.ask)}</p>`:""}
      ${x.q.check?`<p class="ddnote">확인 필요: ${esc(x.q.check)}</p>`:""}
      <div class="svbtns">${x.done||x.auto?"":`<button type="button" class="ddx" data-qdone="${x.q.id}">다 했어요</button>`}
        ${x.done&&!x.auto?`<button type="button" class="ddx" data-qundo="${x.q.id}">다시 하기</button>`:""}
        <button type="button" class="ddx" data-qhide="${x.q.id}">관심 없어요</button></div></details>`;
  };
  return `<div class="ddh"><b>🗺️ 퀘스트</b><span class="ddd sm">${done.length}/${shown}</span></div>
    <p class="ddsub">군 생활 중 챙기면 받을 수 있는 것들이에요. 단계를 하나씩 체크해 보세요.</p>
    ${shown?`<div class="bar ddbar"><i style="width:${shown?done.length/shown*100:0}%"></i></div>`:""}
    ${open.map(card).join("")}
    ${done.length?`<details class="fold" data-key="q-done"><summary>완료한 퀘스트 ${done.length}개</summary>${done.map(card).join("")}</details>`:""}
    ${hid.length?`<details class="fold" data-key="q-hid"><summary>숨긴 퀘스트 ${hid.length}개</summary><div class="ddlist">${hid.map(x=>`<div><span>${x.q.icon} ${esc(x.q.title)}</span><button type="button" class="ddx" data-qshow="${x.q.id}">다시 보기</button></div>`).join("")}</div></details>`:""}`;
}
function questSelfdevForm(){
  const y=today().getFullYear(), R=selfdevLeft(today()), s=questState().selfdev||{}, cur=s.year===y;
  return `<div class="svben"><b>💰 올해(${y}년) 자기개발비</b>
    ${R?`<p class="ddsub">한도 ${won(R.limit)}원 중 청구 ${won(R.claimed)}원 · <b>${won(R.left)}원 남음</b> (12월 31일까지)</p>`:""}
    <div class="svform"><label>올해 한도 (원)<input type="number" inputmode="numeric" step="10000" min="0" id="qsdLimit" value="${cur&&+s.limit||""}" placeholder="부대 공지 금액"></label>
    <label>청구한 금액 (원)<input type="number" inputmode="numeric" step="1000" min="0" id="qsdClaimed" value="${cur&&+s.claimed||""}" placeholder="0"></label>
    <button type="button" class="ddok" id="qsdSave">저장</button></div></div>`;
}
function bindQuest(){
  if($("qsdSave")) $("qsdSave").onclick=()=>{
    const st={...questState()}; st.selfdev={...(st.selfdev||{}), year:today().getFullYear(), limit:Math.max(0,+$("qsdLimit").value||0), claimed:Math.max(0,+$("qsdClaimed").value||0)};
    S.quests=st; svcChanged();
  };
  const upd=(id,f)=>{ const st={...questState()}; st[id]=f({...(st[id]||{})}); S.quests=st; svcChanged(); };
  document.querySelectorAll("[data-qstep]").forEach(c=>c.onchange=()=>{
    const [id,i]=c.dataset.qstep.split(":");
    upd(id, s=>{ const steps=[...(s.steps||[])]; steps[+i]=c.checked; return {...s, steps, done: c.checked ? s.done : false}; });
  });
  document.querySelectorAll("[data-qdone]").forEach(b=>b.onclick=()=>upd(b.dataset.qdone, s=>({...s, done:true})));
  document.querySelectorAll("[data-qundo]").forEach(b=>b.onclick=()=>upd(b.dataset.qundo, s=>({...s, done:false, steps:[]})));
  document.querySelectorAll("[data-qhide]").forEach(b=>b.onclick=()=>upd(b.dataset.qhide, s=>({...s, hide:true})));
  document.querySelectorAll("[data-qshow]").forEach(b=>b.onclick=()=>upd(b.dataset.qshow, s=>({...s, hide:false})));
}
