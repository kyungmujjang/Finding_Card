/* =====================================================================
 * 맞후임 — 처음 켤 때 보이는 화면 (onboard.js)
 * ---------------------------------------------------------------------
 * 처음 쓰는 사람에게 아래 순서로 보여줘요.
 *
 *   1. 시작 화면      앱 소개 + "시작하면 이용약관·개인정보 안내에 동의한 것으로 봐요" 한 줄 (링크로 문서 보기)
 *      (2026-11 사용자 결정: 체크 4개짜리 동의 화면을 없앴어요. 기록을 운영자 서버로 모으지 않아서 개인정보 수집 동의를
 *       받을 대상이 없고, 처음 쓰는 사람에게 벽만 됐어요. 약관이 바뀌어도 다시 동의 화면을 띄우지 않아요.
 *       로그인·서버 저장·분석 도구를 붙이면 그때 동의를 받아요 — legal.js 설명 참고)
 *   2-1. 부를 이름   2-2. 입대일·군 종류 (2026-11: 앱에서 제일 중요한 값이라 처음에 물어봐요, 건너뛸 수 있어요)
 *   3. 내 카드        가진 나라사랑카드 고르기(4장을 한 화면에) → 카드마다 지난달 대략 얼마 썼는지(버튼 한 번)
 *                     → 군 급여 받는 은행·적금 (IBK 현역병은 체크칸 없이 입대일·전역일로 판단, calc.js soldierAt)
 *   (소비 유형 설문은 2026-11에 없앴어요 — 나라사랑카드 4장 사이에선 추천이 거의 안 갈려서)
 *   5. 완료           유형 결과 보여주고 시작
 *
 * 화면은 index.html 의 <div id="onboard"> 하나에 단계별로 다시 그려요.
 * 카드 고르기(S.myCards)까지 끝내면 다시 안 떠요(도중에 끄면 이름 칸부터 다시). 예전에 동의 화면을 거친 사람(S.consent)도 안 떠요 (obNeeded).
 *
 * 나중에 로그인을 붙이면 5단계 앞에 "계정 만들기(선택)" 단계를 넣을 자리예요.
 * ===================================================================== */

// 진행 상태 (화면을 닫으면 사라지는 임시 값)
const OB = {
  step: "welcome",     // 지금 단계: welcome | name | svc | cards | done | docs
  mine: [],            // 고른 카드 이름들
  returning: false,    // 이미 기록이 있는 사용자인지
  // 카드 고르기 안의 화면: pick(나라사랑카드 4장 중 고르기) → info(실적·급여 계좌)
  pick: { view:"pick" },
  only: false,         // 설정에서 "카드 고르기"만 열었을 때 true (끝나면 바로 닫기)
};

const OB_STEPS = ["name","svc","cards","done"];   // 위쪽 진행 표시에 쓰는 순서

// 처음 화면 "지난달 대략 얼마 썼어요?" 구간 [저장할 금액(구간 아래 끝), 버튼 글자]
//   아래 끝으로 저장하는 이유: 나라사랑카드 실적 기준이 "10만·20만·30만·50만원 이상"이라
//   "20~30만원"을 고른 사람은 30만원 혜택은 못 받았을 가능성이 커요. 많게 잡으면 못 받을 혜택을 추천하게 돼요
const OB_SPEND = [
  [0,      "10만원 안 됨"],
  [100000, "10~20만원"],
  [200000, "20~30만원"],
  [300000, "30~50만원"],
  [500000, "50~100만원"],
  [1000000,"100만원 넘게"],
];

// ---------- 열기·닫기 ----------
function openOnboard(startStep){
  OB.returning = S.usage.length>0 || !!S.profile || !!S.myCards;
  OB.only = startStep==="cardsOnly";
  if(OB.only) startStep="cards";
  OB.pick = { view:"pick" };
  // 처음 쓰는 사람은 빈 상태에서 직접 고르고, 이미 쓰던 사람은 지금 카드가 골라진 상태로 시작
  OB.mine = OB.returning ? myCards().map(c=>c.name) : [];
  OB.step = startStep || "welcome";
  $("onboard").hidden=false;
  document.body.classList.add("ob-open");   // 뒤쪽 화면이 스크롤되지 않게
  renderOnboard();
}
function closeOnboard(){
  $("onboard").hidden=true;
  document.body.classList.remove("ob-open");
  renderAll();
}

// 처음 화면을 띄울지: 한 번도 "시작하기"를 누른 적 없는 사람만. 예전 동의 화면을 거친 사람(S.consent, 버전 상관없이)·
//   이미 기록이 있는 사람은 안 띄워요 (main.js가 앱을 켤 때 불러요)
//   2026-11 사용 후기: 예전엔 첫 화면 "시작하기"(S.started)만 눌러도 다시 안 떠서, 카드 고르기 전에 앱을 끄면
//   가진 카드를 안 고른 채(= 4장 다 가진 것으로) 시작됐어요. 그래서 카드를 고르는 단계(S.myCards 저장)까지 왔는지로 봐요.
//   이름·입대일은 단계마다 바로 저장해서, 다시 열면 첫 화면은 건너뛰고 이름 칸부터(값이 채워진 채) 보여요 (obResume)
function obNeeded(){ return !S.consent && !S.onboardedAt && !S.myCards && !(S.usage||[]).length; }
function obResume(){ return S.started ? "name" : undefined; }

// ---------- 공통 틀 ----------
// 위쪽 진행 표시(●●○○) + 뒤로 버튼 + 본문 + 아래 버튼
function obFrame(body, actions, {back=true}={}){
  const i=OB_STEPS.indexOf(OB.step);
  const dots = i>=0 ? `<div class="ob-dots" aria-label="${i+1}/${OB_STEPS.length}단계">${OB_STEPS.map((s,k)=>`<span class="${k<=i?"on":""}"></span>`).join("")}</div>` : "";
  return `<div class="ob-in">
    <div class="ob-top">${back?`<button type="button" class="ob-back" id="ob-back" aria-label="뒤로">‹</button>`:"<span></span>"}${dots}</div>
    ${body}
    <div class="ob-actions">${actions}</div>
  </div>`;
}

// ---------- 단계별 화면 ----------
function renderOnboard(){
  const el=$("onboard");
  const s=OB.step;

  // 1. 시작 화면
  if(s==="welcome"){
    el.innerHTML = obFrame(`
      <div class="ob-hero"><img src="icons/icon-192.png" alt="" width="72" height="72" data-obicon><h2>맞후임</h2>
      <p>군 장병을 위한 나라사랑카드 도우미</p></div>
      <div class="ob-safe"><b>🔒 로그인 없이, 이 폰에만 저장돼요</b>
        <span>기록은 서버로 보내지 않아요. 카드사·은행 계정도 연결하지 않아요.</span></div>
      <ul class="ob-list">
        <li>💳 지금 낼 가장 이득인 나라사랑카드</li>
        <li>🎖️ 전역일·휴가·월급·적금</li>
        <li>💸 놓치면 손해인 것 챙기기</li>
      </ul>
      <p class="ob-agree">시작하면 <button type="button" class="link" data-obdoc="terms">이용약관</button>·<button type="button" class="link" data-obdoc="privacy">개인정보 안내</button>에 동의한 것으로 봐요. 국방부·병무청·카드사의 공식 앱이 아니고, 추천은 참고용이에요.</p>`,
      `<button type="button" class="ob-main" id="ob-next">시작하기</button>`, {back:false});
    // 아이콘을 못 불러오면 빈 칸 대신 지워요. HTML 안 onerror="…"는 보안 정책(CSP, index.html)이 막아서 여기서 붙여요
    el.querySelectorAll("[data-obicon]").forEach(img=>img.addEventListener("error",()=>img.remove()));
    // 문서 보기: 시작 화면 위에 약관 문서를 띄웠다가 "닫기"로 시작 화면으로 돌아와요
    el.querySelectorAll("[data-obdoc]").forEach(b=>b.onclick=()=>{ OB.docBack="welcome"; OB.step="docs"; renderOnboard(); });
    // 어떤 약관을 보고 시작했는지만 남겨요 (S.started). 동의 체크는 없어요
    $("ob-next").onclick=()=>{ S.started={version:LEGAL_VERSION, at:new Date().toISOString()}; save(); OB.step="name"; renderOnboard(); };
    return;
  }

  // 2-1. 부를 이름 (닉네임): 계급과 같이 "민수 상병님"처럼 불러요 (tone.js toneAddr). 비워도 돼요
  if(s==="name"){
    el.innerHTML = obFrame(`
      <h2>어떻게 불러 드릴까요?</h2>
      <p class="ob-sub">계급과 같이 불러요. 예: 민수 상병님</p>
      <label class="ob-field">이름 (닉네임)<input id="ob-nick" maxlength="10" value="${esc(S.nick||"")}" placeholder="예: 민수" autocomplete="nickname"></label>`,
      `<button type="button" class="ob-main" id="ob-next">다음</button>`);
    $("ob-back").onclick=()=>{ OB.step="welcome"; renderOnboard(); };
    $("ob-next").onclick=()=>{ S.nick=$("ob-nick").value.trim(); save(); OB.step="svc"; renderOnboard(); };
    return;
  }

  // 2-2. 입대일·군 종류 (2026-11 사용자 요청)
  //   예전엔 처음 화면에서 안 물어서, 시작하자마자 군 생활 탭이 "입대일부터 넣어 주세요"를 또 띄웠어요.
  //   입대일이 있어야 전역일·계급 말투·월급·적금이 다 맞게 나와서 여기서 물어봐요. 모르면 건너뛰어도 돼요
  //   (그럼 지금처럼 군 생활 탭·👋 시작하기에서 넣어요). 칸 모양은 군 생활 탭과 같은 svcFormHtml을 써요 (service.js)
  if(s==="svc"){
    const sv=svcState();
    el.innerHTML = obFrame(`
      <h2>언제 입대했어요?</h2>
      <p class="ob-sub">전역일·진급일·월급을 계산해요.</p>
      <label class="ob-field">입대일<input type="date" data-wheel id="ob-start" value="${esc(sv.start||"")}"></label>
      <p class="ob-prev" id="ob-prev" aria-live="polite"></p>
      <div class="ob-field brfield"><span>군 종류</span>${svcBranchPickHtml("ob-branch", svcBranch().id)}</div>`,
      `<button type="button" class="ob-main" id="ob-next">다음</button>
       <button type="button" class="ob-skip" id="ob-skip">나중에 넣을게요</button>`);
    $("ob-back").onclick=()=>{ OB.step="name"; renderOnboard(); };
    $("ob-skip").onclick=()=>{ OB.step="cards"; renderOnboard(); };
    // 입대일·군 종류를 고르면 바로 아래에 전역일·지금 계급을 보여줘요 (2026-11 사용자 테스트: 맞게 넣었는지 확인할 곳이 없었어요)
    const prev=()=>{
      const v=$("ob-start").value, i=v ? svcInfoOf({start:v, branch:$("ob-branch").value}, today()) : null;
      const md=d=>`${String(d.getFullYear()).slice(2)}.${d.getMonth()+1}.${d.getDate()} (${"일월화수목금토"[d.getDay()]})`;
      $("ob-prev").textContent = i ? `전역 ${md(i.end)} · ${i.done ? "전역함" : i.before ? "입대 전" : `지금 ${i.rank}`}` : "";
    };
    $("ob-start").addEventListener("change", prev); $("ob-branch").addEventListener("change", prev); prev();
    $("ob-next").onclick=()=>{
      const v=$("ob-start").value;
      if(!v){ $("ob-start").click(); return; }   // 날짜 칸이 비었으면 날짜 창을 열어요 (datepick.js)
      S.service={...sv, start:v, branch:$("ob-branch").value, hide:false}; save();
      OB.step="cards"; renderOnboard();
    };
    return;
  }

  // 3. 내 카드: 나라사랑카드 고르기 → 실적·급여 계좌
  if(s==="cards"){ renderCardsStep(el); return; }

  // 5. 완료
  if(s==="done"){
    el.innerHTML = obFrame(`
      <div class="ob-hero"><h2>준비 끝!</h2></div>
      <ul class="ob-list">
        <li>🗣️ "스벅 만오천원"처럼 치면 카드를 골라 드려요 · 🎤로 말해도 돼요</li>
        ${svcState().start?"":`<li>🎖️ 군 생활 탭에서 입대일부터 넣어 주세요</li>`}
        <li>🔒 기록은 이 폰에만 있어요. 폰을 바꾸면 다시 넣어요</li>
      </ul>`,
      `<button type="button" class="ob-main" id="ob-next">시작하기</button>`);
    $("ob-back").onclick=()=>{ OB.step="cards"; renderOnboard(); };
    $("ob-next").onclick=()=>{ S.onboardedAt=S.onboardedAt||iso(today()); save(); closeOnboard(); };
    return;
  }

  // 설정의 "약관 보기": 문서만 보여주기
  if(s==="docs"){
    el.innerHTML = obFrame(Object.values(LEGAL_DOCS).map(d=>`<h2>${esc(d.title)}</h2><div class="ob-doc">${d.body}</div>`).join(""),
      `<button type="button" class="ob-main" id="ob-next">닫기</button>`, {back:false});
    $("ob-next").onclick=()=>{ if(OB.docBack){ OB.step=OB.docBack; OB.docBack=null; renderOnboard(); } else closeOnboard(); };
  }
}


// ---------- 3단계 "내 카드" 화면들 ----------
// 카드가 나라사랑카드 4장뿐이라(2026-11 군 장병 전용으로 바꿈), 예전의 검색창·카드사·첫 글자 버튼 대신
// 한 화면에 4장을 큰 버튼으로 보여주고 가진 것만 누르게 했어요.
//   ① pick  : 가진 나라사랑카드 고르기 (여러 장 가능)
//   ② spend : 카드마다 "지난달 대략 얼마 썼어요?" — 구간 버튼 한 번 누르면 바로 다음 카드로 (P.i = 몇 번째 카드)
//   ③ info  : 군 급여 받는 은행 + 적금
function renderCardsStep(el){
  const P=OB.pick, has=n=>OB.mine.includes(n);
  if(P.view!=="info" && P.view!=="spend") P.view="pick";

  // ① 카드 고르기
  if(P.view==="pick"){
    el.innerHTML = obFrame(`
      <h2>가진 나라사랑카드를 골라 주세요</h2>
      <p class="ob-sub">여러 장 골라도 돼요.</p>
      <div class="ob-nara">${CARDS.map(c=>`<label class="ob-ncard ${has(c.name)?"on":""}"><input type="checkbox" data-card="${esc(c.name)}" ${has(c.name)?"checked":""}>
        ${issuerIcon(c.issuer)}<span><b>${esc(c.short)}</b><small>${esc(c.issuer)} · ${esc(c.kind||"")}</small></span></label>`).join("")}</div>`,
      `<button type="button" class="ob-main" id="ob-next" ${OB.mine.length?"":"disabled"}>${OB.mine.length?`${OB.mine.length}장 골랐어요 · 다음`:"카드를 골라 주세요"}</button>`, {back:!OB.only});
    el.querySelectorAll("[data-card]").forEach(c=>c.onchange=()=>{
      OB.mine = c.checked ? [...new Set([...OB.mine, c.dataset.card])] : OB.mine.filter(n=>n!==c.dataset.card);
      renderOnboard();
    });
    if($("ob-back")) $("ob-back").onclick=()=>{ OB.step="svc"; renderOnboard(); };
    $("ob-next").onclick=()=>{ P.view="spend"; P.i=0; renderOnboard(); };
    return;
  }

  // ② 지난달 대략 얼마 썼는지 (2026-11 사용자 요청)
  //   예전엔 처음 화면에서 실적을 안 물어봤더니, 새 사용자가 무엇을 넣어도 "어느 카드도 받을 혜택이 없어요"만 봤어요
  //   (나라사랑카드 혜택 대부분이 "지난달 ○만원 이상" 조건이라서). 그래서 정확한 금액 대신 구간만 한 번 눌러 받아요.
  //   - 저장 값은 구간의 "아래 끝"(20~30만원 → 20만원). 실제보다 많게 잡으면 못 받는 혜택을 추천하게 되니 적게 잡아요.
  //   - 출처는 "rough"(대략): 확인한 값처럼 다뤄서 "입력 전" 안내는 안 띄우지만, 기록 믿음 판단(score.js)엔 안 써요.
  //   - "모르겠어요"는 그냥 넘어가요 → "입력 전"으로 남아서 카드 추천 탭·👋 시작하기에서 다시 넣을 수 있어요.
  if(P.view==="spend"){
    const n=OB.mine[P.i||0], c=CARDS.find(x=>x.name===n);
    if(!c){ P.view="info"; renderOnboard(); return; }
    // 실적 버튼과 똑같은 손맛: 누르면 바로 저장하고 다음 카드(마지막이면 급여 화면)로
    el.innerHTML = obFrame(`
      <h2>지난달 ${esc(josa(c.short,"으로","로"))} 얼마 썼어요?</h2>
      <p class="ob-sub">대략이면 돼요.${OB.mine.length>1?` (${(P.i||0)+1}/${OB.mine.length})`:""}</p>
      <div class="ob-spend">${OB_SPEND.map(([lo,label])=>`<button type="button" data-obsp="${lo}">${label}</button>`).join("")}
        <button type="button" class="ghost" data-obsp="">모르겠어요</button></div>`,
      "", {back:true});
    $("ob-back").onclick=()=>{ if(P.i>0) P.i--; else P.view="pick"; renderOnboard(); };
    el.querySelectorAll("[data-obsp]").forEach(b=>b.onclick=()=>{
      if(!S.perfMonth) S.perfMonth=iso(today()).slice(0,7);   // setLast가 이번 달 기록(lastByMonth)에도 남기게 먼저
      if(b.dataset.obsp!=="") setLast(n, +b.dataset.obsp, "rough");
      else if(lastSrc(n)==="rough"){ delete S.lastSrc[n]; S.last[n]=0; }   // 뒤로 와서 "모르겠어요"로 바꾼 경우
      if((P.i||0)+1<OB.mine.length) P.i=(P.i||0)+1; else P.view="info";
      renderOnboard();
    });
    return;
  }

  // ② 군 급여 받는 은행 + 장병내일준비적금 (들어오는 돈 = 봉급 − 적금, pay.js가 계산)
  el.innerHTML = obFrame(`
    <h2>군 급여는 어디로 받아요?</h2>
    <p class="ob-sub">그달 계급의 봉급에서 적금을 뺀 나머지가 이 은행으로 들어와요.</p>
    <div class="ob-field">${salaryFormHtml("ob", {savings:true})}</div>`,
    `<button type="button" class="ob-main" id="ob-next">${OB.only?"저장":"다음"}</button>`);
  bindSalaryForm("ob");
  $("ob-back").onclick=()=>{ P.view="spend"; P.i=Math.max(0,OB.mine.length-1); renderOnboard(); };
  $("ob-next").onclick=()=>{
    // 고른 카드·실적·급여 계좌를 실제 설정(S)에 반영
    S.myCards=[...OB.mine];
    setSalaryAccts(readSalaryForm("ob"));
    readSalarySavings("ob");   // 장병내일준비적금 한 달 납입액 (state.js)
    if(!S.perfMonth) S.perfMonth=iso(today()).slice(0,7);   // 이번 달 실적으로 인정 (rollover.js)
    // 지난달 실적은 바로 앞 ② 화면에서 구간으로 받았어요. "모르겠어요"를 누른 카드는 "입력 전"으로 남아서
    //   카드 추천 탭의 접힌 안내(rollover.js renderPerfAsk)와 👋 처음 시작하기에서 넣을 수 있어요
    recalcAll(); save();
    if(OB.only){ closeOnboard(); return; }
    OB.step="done"; renderOnboard();   // 설문 단계는 없앴어요 (2026-11)
  };
}
