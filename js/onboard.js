/* =====================================================================
 * 어떤 카드 낼까 — 처음 켤 때 보이는 화면 (onboard.js)
 * ---------------------------------------------------------------------
 * 처음 쓰는 사람(또는 약관이 바뀐 뒤 처음 여는 사람)에게 아래 순서로 보여줘요.
 *
 *   1. 시작 화면      앱 소개
 *   2. 동의           필수 동의 4개 (legal.js)
 *   3. 내 카드        가진 나라사랑카드 고르기(4장을 한 화면에) → 지난달 실적 + 군 급여 받는 계좌(최대 2개)·IBK 현역병
 *   4. 소비 유형 설문  4문항, 건너뛰기 가능 (survey.js)
 *   5. 완료           유형 결과 보여주고 시작
 *
 * 화면은 index.html 의 <div id="onboard"> 하나에 단계별로 다시 그려요.
 * 이미 기록이 있는 사람은 2단계부터 시작하고, 지금 설정을 미리 채워 둬요.
 *
 * 나중에 로그인을 붙이면 5단계 앞에 "계정 만들기(선택)" 단계를 넣을 자리예요.
 * ===================================================================== */

// 진행 상태 (화면을 닫으면 사라지는 임시 값)
const OB = {
  step: "welcome",     // 지금 단계: welcome | consent | cards | survey | done | docs
  consent: {},         // 체크한 동의 항목 { age:true, ... }
  mine: [],            // 고른 카드 이름들
  ans: {},             // 설문 답 { q1:"20_50", ... }
  q: SURVEY_FIRST,     // 지금 보여주는 설문 질문 id
  qPath: [],           // 지나온 질문 id (뒤로 가기용)
  returning: false,    // 이미 기록이 있는 사용자인지
  // 카드 고르기 안의 화면: pick(나라사랑카드 4장 중 고르기) → info(실적·급여 계좌)
  pick: { view:"pick" },
  only: false,         // 설정에서 "카드 고르기"만 열었을 때 true (끝나면 바로 닫기)
};

const OB_STEPS = ["consent","name","cards","survey","done"];   // 위쪽 진행 표시에 쓰는 순서

// ---------- 열기·닫기 ----------
function openOnboard(startStep){
  OB.returning = S.usage.length>0 || !!S.profile || !!S.myCards;
  OB.only = startStep==="cardsOnly";
  if(OB.only) startStep="cards";
  OB.pick = { view:"pick" };
  OB.consent = {...((S.consent && S.consent.items) || {})};
  // 처음 쓰는 사람은 빈 상태에서 직접 고르고, 이미 쓰던 사람은 지금 카드가 골라진 상태로 시작
  OB.mine = OB.returning ? myCards().map(c=>c.name) : [];
  OB.ans = {...((S.profile && S.profile.answers) || {})};
  OB.q = SURVEY_FIRST; OB.qPath = [];
  OB.step = startStep || (OB.returning ? "consent" : "welcome");
  $("onboard").hidden=false;
  document.body.classList.add("ob-open");   // 뒤쪽 화면이 스크롤되지 않게
  renderOnboard();
}
function closeOnboard(){
  $("onboard").hidden=true;
  document.body.classList.remove("ob-open");
  renderAll();
}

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
      <div class="ob-hero"><img src="icons/icon-192.png" alt="" width="72" height="72" onerror="this.remove()"><h2>어떤 카드 낼까</h2>
      <p>군 장병을 위한 나라사랑카드 도우미</p></div>
      <div class="ob-safe"><b>🔒 로그인 없이, 이 폰에만 저장돼요</b>
        <span>기록은 서버로 보내지 않아요. 카드사·은행 계정도 연결하지 않아요.</span></div>
      <ul class="ob-list">
        <li>💳 지금 낼 가장 이득인 나라사랑카드</li>
        <li>🎖️ 전역일·휴가·월급·적금</li>
        <li>💸 놓치면 손해인 것 챙기기</li>
      </ul>`,
      `<button type="button" class="ob-main" id="ob-next">시작하기</button>`, {back:false});
    $("ob-next").onclick=()=>{ OB.step="consent"; renderOnboard(); };
    return;
  }

  // 2. 동의
  if(s==="consent"){
    const all = CONSENT_ITEMS.every(i=>OB.consent[i.id]);
    const ok  = CONSENT_ITEMS.filter(i=>i.required).every(i=>OB.consent[i.id]);
    el.innerHTML = obFrame(`
      <h2>${OB.returning ? "새로 생긴 동의를 확인해 주세요" : "시작하기 전에 확인해 주세요"}</h2>
      ${OB.returning ? `<p class="ob-sub">지금까지의 기록과 설정은 그대로예요.</p>` : ""}
      <label class="ob-all"><input type="checkbox" id="ob-all" ${all?"checked":""}> 모두 동의해요</label>
      <div class="ob-consent">
        ${CONSENT_ITEMS.map(i=>`
          <div class="ob-ci">
            <label><input type="checkbox" data-c="${i.id}" ${OB.consent[i.id]?"checked":""}> <span>${i.required?"<em>[필수]</em> ":"[선택] "}${esc(i.text)}</span></label>
            ${i.doc?`<details><summary>보기</summary><div class="ob-doc">${LEGAL_DOCS[i.doc].body}</div></details>`:""}
          </div>`).join("")}
      </div>`,
      `<button type="button" class="ob-main" id="ob-next" ${ok?"":"disabled"}>동의하고 계속</button>`, {back:!OB.returning});
    // 개별 체크
    el.querySelectorAll("[data-c]").forEach(c=>c.onchange=()=>{ OB.consent[c.dataset.c]=c.checked; renderOnboard(); });
    // 모두 동의
    $("ob-all").onchange=e=>{ CONSENT_ITEMS.forEach(i=>OB.consent[i.id]=e.target.checked); renderOnboard(); };
    if($("ob-back")) $("ob-back").onclick=()=>{ OB.step="welcome"; renderOnboard(); };
    $("ob-next").onclick=()=>{
      // 동의 기록 저장: 버전, 시각, 항목 (나중에 "언제 무엇에 동의했는지" 확인용)
      S.consent = { version:LEGAL_VERSION, at:new Date().toISOString(), items:{...OB.consent} };
      save(); OB.step = OB.returning && S.nick!=null ? "cards" : "name"; renderOnboard();
    };
    return;
  }

  // 2-1. 부를 이름 (닉네임): 계급과 같이 "민수 상병님"처럼 불러요 (tone.js toneAddr). 비워도 돼요
  if(s==="name"){
    el.innerHTML = obFrame(`
      <h2>어떻게 불러 드릴까요?</h2>
      <p class="ob-sub">계급과 같이 불러요. 예: 민수 상병님</p>
      <label class="ob-field">이름 (닉네임)<input id="ob-nick" maxlength="10" value="${esc(S.nick||"")}" placeholder="예: 민수" autocomplete="nickname"></label>`,
      `<button type="button" class="ob-main" id="ob-next">다음</button>`);
    $("ob-back").onclick=()=>{ OB.step="consent"; renderOnboard(); };
    $("ob-next").onclick=()=>{ S.nick=$("ob-nick").value.trim(); save(); OB.step="cards"; renderOnboard(); };
    return;
  }

  // 3. 내 카드: 나라사랑카드 고르기 → 실적·급여 계좌
  if(s==="cards"){ renderCardsStep(el); return; }

  // 4. 소비 유형 설문 (한 화면에 질문 하나)
  if(s==="survey"){
    const q=SURVEY[OB.q], n=OB.qPath.length+1;
    el.innerHTML = obFrame(`
      <p class="ob-qn">소비 유형 ${n}/4</p>
      <h2>${esc(q.title)}</h2>
      ${q.help?`<p class="ob-sub">${esc(q.help)}</p>`:""}
      <div class="ob-opts">${q.options.map(o=>`<button type="button" class="ob-opt ${OB.ans[OB.q]===o.v?"on":""}" data-v="${o.v}">${esc(o.label)}</button>`).join("")}</div>
`,
      `<button type="button" class="ob-skip" id="ob-skip">건너뛰기</button>`);
    el.querySelectorAll(".ob-opt").forEach(b=>b.onclick=()=>{
      OB.ans[OB.q]=b.dataset.v;
      const nx=q.next(b.dataset.v);
      if(nx){ OB.qPath.push(OB.q); OB.q=nx; renderOnboard(); }
      else {
        // 지나온 질문의 답만 남기기 (가지가 바뀌었을 때 예전 가지의 답이 섞이지 않게)
        const keep=[...OB.qPath, OB.q], ans={}; keep.forEach(k=>{ if(OB.ans[k]) ans[k]=OB.ans[k]; });
        saveProfile(ans); save(); OB.step="done"; renderOnboard();
      }
    });
    $("ob-back").onclick=()=>{ if(OB.qPath.length){ OB.q=OB.qPath.pop(); renderOnboard(); } else { OB.step="cards"; renderOnboard(); } };
    $("ob-skip").onclick=()=>{ OB.step="done"; renderOnboard(); };
    return;
  }

  // 5. 완료
  if(s==="done"){
    el.innerHTML = obFrame(`
      <div class="ob-hero"><h2>준비 끝!</h2>
      ${S.profile?`<p>당신은 <b>${esc(profileLabel())}</b>이에요.</p><p class="ob-sub">${esc(profileHint())}</p>`
                 :`<p class="ob-sub">설문을 건너뛰어서 기본 기준으로 추천해요. 설정에서 언제든 할 수 있어요.</p>`}</div>
      <ul class="ob-list">
        <li>🗣️ 마이크를 누르고 "스벅 만오천원"처럼 말해 보세요.</li>
        <li>📒 "어제 편의점 4천원 신한으로 썼어"라고 하면 가계부에 바로 기록돼요.</li>
        <li>🎖️ "군 생활" 탭에 입대일을 넣으면 전역일·휴가·퀘스트를, 가계부 탭에서 월급·적금을 챙겨 드려요.</li>
        <li>🏷️ "할인업소" 탭에서 외출·휴가 때 갈 수 있는 군장병 할인 가게를 찾아요.</li>
        <li>💾 기록은 이 기기에만 있어요. 가끔 <b>백업 파일 저장</b>을 해 두세요.</li>
      </ul>`,
      `<button type="button" class="ob-main" id="ob-next">시작하기</button>`);
    $("ob-back").onclick=()=>{ OB.step="survey"; renderOnboard(); };
    $("ob-next").onclick=()=>{ S.onboardedAt=S.onboardedAt||iso(today()); save(); closeOnboard(); };
    return;
  }

  // 설정의 "약관 보기": 문서만 보여주기
  if(s==="docs"){
    el.innerHTML = obFrame(Object.values(LEGAL_DOCS).map(d=>`<h2>${esc(d.title)}</h2><div class="ob-doc">${d.body}</div>`).join(""),
      `<button type="button" class="ob-main" id="ob-next">닫기</button>`, {back:false});
    $("ob-next").onclick=closeOnboard;
  }
}

// 유형별로 추천이 어떻게 달라지는지 한 줄 설명
function profileHint(){
  const a=(S.profile&&S.profile.adj)||{}, msg=[];
  if((a.point||0)+(a.partner||0) < -0.1) msg.push("포인트보다 바로 받는 혜택을 우선해요");
  if((a.point||0)+(a.partner||0) >  0.1) msg.push("포인트 혜택도 현금처럼 챙겨요");
  if((a.coupon||0) >=  0.1) msg.push("쿠폰·마이태그 혜택도 적극 추천해요");
  if((a.coupon||0) <= -0.1) msg.push("미리 준비가 필요한 혜택은 덜 추천해요");
  if((a.alpha||0)  >=  0.1) msg.push("월 횟수·한도를 아끼는 쪽으로 추천해요");
  if((a.beta||0)   >=  0.1) msg.push("다음 달 통합한도를 올리는 결제를 챙겨요");
  return msg.length ? msg.slice(0,2).join(", ")+"." : "기본 기준에 가깝게 추천해요.";
}

// ---------- 3단계 "내 카드" 화면들 ----------
// 카드가 나라사랑카드 4장뿐이라(2026-11 군 장병 전용으로 바꿈), 예전의 검색창·카드사·첫 글자 버튼 대신
// 한 화면에 4장을 큰 버튼으로 보여주고 가진 것만 누르게 했어요.
//   ① pick : 가진 나라사랑카드 고르기 (여러 장 가능)
//   ② info : 고른 카드의 지난달 실적 + 군 급여 받는 계좌(최대 2개) + IBK 현역병
function renderCardsStep(el){
  const P=OB.pick, has=n=>OB.mine.includes(n);
  if(P.view!=="info") P.view="pick";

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
    if($("ob-back")) $("ob-back").onclick=()=>{ OB.step="consent"; renderOnboard(); };
    $("ob-next").onclick=()=>{ P.view="info"; renderOnboard(); };
    return;
  }

  // ② 지난달 실적 + 군 급여 계좌
  el.innerHTML = obFrame(`
    <h2>지난달에 카드별로 얼마 썼어요?</h2>
    <p class="ob-sub">비슷한 구간만 눌러도 돼요.</p>
    ${perfPickHtml(OB.mine)}
    <div class="ob-field"><b>군 급여 받는 계좌</b>
      <small>그 은행 카드는 급여이체 혜택이 있어요.</small>
      ${salaryFormHtml("ob")}</div>
    ${OB.mine.includes("IBK 나라사랑")?`<label class="ob-check"><input type="checkbox" id="ob-ibk" ${S.ibkSoldier!==false?"checked":""}> IBK 현역병 인정 (IBK 장병내일준비적금 보유 또는 복무확인서 제출)</label>`:""}`,
    `<button type="button" class="ob-main" id="ob-next">${OB.only?"저장":"다음"}</button>`);
  bindSalaryForm("ob");
  bindPerfPick(el);   // 실적 구간 버튼 (rollover.js)
  $("ob-back").onclick=()=>{ P.view="pick"; renderOnboard(); };
  $("ob-next").onclick=()=>{
    // 고른 카드·실적·급여 계좌를 실제 설정(S)에 반영
    S.myCards=[...OB.mine];
    setSalaryAccts(readSalaryForm("ob"));
    if($("ob-ibk")) S.ibkSoldier=$("ob-ibk").checked;
    if(!S.perfMonth) S.perfMonth=iso(today()).slice(0,7);   // 이번 달 실적으로 인정 (rollover.js)
    // 입력한 카드만 "직접 입력(확정)", 비워 둔 카드는 "입력 전"으로 남겨서 나중에 알려줘요
    el.querySelectorAll("[data-last]").forEach(i=>{ if(i.value!=="") setLast(i.dataset.last, i.value, "user"); });
    recalcAll(); save();
    if(OB.only){ closeOnboard(); return; }
    OB.step="survey"; OB.q=SURVEY_FIRST; OB.qPath=[]; renderOnboard();
  };
}
