/* =====================================================================
 * 어떤 카드 낼까 — 처음 켤 때 보이는 화면 (onboard.js)
 * ---------------------------------------------------------------------
 * 처음 쓰는 사람(또는 약관이 바뀐 뒤 처음 여는 사람)에게 아래 순서로 보여줘요.
 *
 *   1. 시작 화면      앱 소개
 *   2. 동의           필수 동의 4개 (legal.js)
 *   3. 내 카드        카드 이름 검색 또는 카드사 선택 → 첫 글자 → 카드 선택(체크·신용 탭), 그다음 지난달 실적
 *                    (나라사랑카드를 고른 경우에만 군 급여 은행·IBK 현역병 질문)
 *   4. 소비 유형 설문  4문항, 건너뛰기 가능 (survey.js)
 *   5. 완료           유형 결과 보여주고 시작
 *
 * 화면은 index.html 의 <div id="onboard"> 하나에 단계별로 다시 그려요.
 * 이미 기록이 있는 사람은 2단계부터 시작하고, 지금 설정을 미리 채워 둬요.
 *
 * 나중에 로그인을 붙이면 5단계 앞에 "계정 만들기(선택)" 단계를 넣을 자리예요.
 * ===================================================================== */

// 카드사·종류별 카드 목록은 data.js CARDS의 issuer·kind로 자동으로 만들어요 (state.js issuers, cardsOf).

// 진행 상태 (화면을 닫으면 사라지는 임시 값)
const OB = {
  step: "welcome",     // 지금 단계: welcome | consent | cards | survey | done | docs
  consent: {},         // 체크한 동의 항목 { age:true, ... }
  mine: [],            // 고른 카드 이름들
  ans: {},             // 설문 답 { q1:"20_50", ... }
  q: SURVEY_FIRST,     // 지금 보여주는 설문 질문 id
  qPath: [],           // 지나온 질문 id (뒤로 가기용)
  returning: false,    // 이미 기록이 있는 사용자인지
  // 카드 고르기 안의 화면: issuers(검색창 + 카드사 목록) → cards(카드 목록) → info(실적 입력)
  // q: 검색어, kind: 카드 목록 탭(전체·체크·신용), letter: 누른 첫 글자 버튼 (ㄱ, A, 법인…)
  pick: { view:"issuers", issuer:null, kind:"전체", q:"", letter:null },
  only: false,         // 설정에서 "카드 고르기"만 열었을 때 true (끝나면 바로 닫기)
};

const OB_STEPS = ["consent","cards","survey","done"];   // 위쪽 진행 표시에 쓰는 순서

// ---------- 열기·닫기 ----------
function openOnboard(startStep){
  OB.returning = S.usage.length>0 || !!S.profile || !!S.myCards;
  OB.only = startStep==="cardsOnly";
  if(OB.only) startStep="cards";
  OB.pick = { view:"issuers", issuer:null, kind:"전체", q:"", letter:null };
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
      <p>가진 <b>나라사랑카드</b> 중에 <b>지금 결제에 가장 이득인 카드</b>를 알려드려요.</p></div>
      <ul class="ob-list">
        <li>🗣️ "스타벅스 만오천원"이라고 말하면 바로 추천</li>
        <li>📒 결제 기록이 가계부로 쌓이고, 받을 캐시백 일정까지</li>
        <li>🔒 기록은 내 폰에만 저장돼요</li>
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
      save(); OB.step="cards"; renderOnboard();
    };
    return;
  }

  // 3. 내 카드: 카드사 → 종류 → 카드 → 실적 입력
  if(s==="cards"){ renderCardsStep(el); return; }

  // 4. 소비 유형 설문 (한 화면에 질문 하나)
  if(s==="survey"){
    const q=SURVEY[OB.q], n=OB.qPath.length+1;
    el.innerHTML = obFrame(`
      <p class="ob-qn">소비 유형 ${n}/4</p>
      <h2>${esc(q.title)}</h2>
      ${q.help?`<p class="ob-sub">${esc(q.help)}</p>`:""}
      <div class="ob-opts">${q.options.map(o=>`<button type="button" class="ob-opt ${OB.ans[OB.q]===o.v?"on":""}" data-v="${o.v}">${esc(o.label)}</button>`).join("")}</div>
      <p class="ob-sub">답에 따라 추천 기준이 조금씩 달라져요. 나중에 설정에서 다시 할 수 있어요.</p>`,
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
        <li>📒 "어제 편의점 4천원 KB ALL로 썼어"라고 하면 가계부에 바로 기록돼요.</li>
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
// 카드가 500장이 넘어서, 한 줄로 쭉 늘어놓으면 찾기 힘들어요.
// 목표는 "스크롤 없이 한 화면에서 고르기"예요. 그래서 한 번에 보이는 카드 수를 줄여요.
//   ① 맨 위 검색창: 카드 이름 일부나 초성("ㄷㅁ")으로 모든 카드사에서 바로 찾기 (결과는 몇 장만)
//   ② 카드사를 누르면 "첫 글자 버튼"(ㄱ~ㅎ, A~Z) → 그 글자로 시작하는 카드만 (연락처 앱처럼)
//      한 글자에 많아야 20장 정도라, 이름만 적힌 작은 칩 2열이면 한 화면에 들어가요.
//   ③ 체크/신용은 위쪽 탭, 거의 안 고르는 법인카드·단종 카드는 "법인"·"단종" 버튼으로 따로

// 검색용 글자 다듬기: 띄어쓰기·기호를 빼고 영어는 소문자로 ("Deep Dream" → "deepdream")
function pickNorm(s){ return String(s||"").toLowerCase().replace(/[^0-9a-z가-힣ㄱ-ㅎ]/g,""); }
// 한글 → 초성 ("더모아" → "ㄷㅁㅇ"). 한글이 아닌 글자는 그대로 둬요.
const CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
function chosung(s){ return [...s].map(ch=>{ const k=ch.charCodeAt(0)-0xAC00; return (k>=0 && k<11172) ? CHO[Math.floor(k/588)] : ch; }).join(""); }
// 검색어와 맞는 카드 찾기. 짧은 이름(short)과 전체 이름(name)을 같이 봐요.
//   - 검색어가 자음만("ㄷㅁㅇ")이면 초성으로 비교해요.
//   - 이름 앞부분이 맞는 카드 → 중간에 들어 있는 카드 순서, 법인·단종 카드는 맨 뒤로 보내요.
function searchCards(q){
  const k=pickNorm(q); if(!k) return [];
  const onlyCho=/^[ㄱ-ㅎ]+$/.test(k);
  const hits=[];
  CARDS.forEach((c,i)=>{
    const names=[pickNorm(c.short), pickNorm(c.name)].map(n=>onlyCho?chosung(n):n);
    const at=Math.min(...names.map(n=>{ const p=n.indexOf(k); return p<0?Infinity:p; }));
    if(at===Infinity) return;
    hits.push({c, rank:(pickSection(c)==="main"?0:2) + (at===0?0:1), i});
  });
  return hits.sort((a,b)=>a.rank-b.rank || a.i-b.i).map(h=>h.c);
}
// 카드를 목록의 어느 칸에 둘지: main(보통 카드) | biz(법인카드) | old(단종)
// 법인카드는 따로 표시하는 필드가 없어서 정식 이름(name)에 "법인"이 있는지로 봐요
// (결제전용·T&E 카드도 모두 이름에 "법인"이 들어 있어요).
function pickSection(c){ return c.discontinued ? "old" : /법인/.test(c.name) ? "biz" : "main"; }
// 카드가 어느 "첫 글자 버튼"에 들어가는지. 화면에 보이는 이름(pickLabel)의 첫 글자로 정해요.
//   한글 → 초성 (ㄲ·ㄸ·ㅃ·ㅆ·ㅉ은 ㄱ·ㄷ·ㅂ·ㅅ·ㅈ에 합쳐요. 버튼 수를 줄이려고)
//   영어 → 대문자, 숫자·기호 → "#"
//   법인카드·단종 카드는 글자 대신 "법인"·"단종" 버튼에 모아요 (거의 안 고르니 따로)
const CHO_MERGE = {"ㄲ":"ㄱ","ㄸ":"ㄷ","ㅃ":"ㅂ","ㅆ":"ㅅ","ㅉ":"ㅈ"};
function pickLetter(c){
  const sec=pickSection(c);
  if(sec==="biz") return "법인";
  if(sec==="old") return "단종";
  const ch=pickLabel(c).trim().charAt(0);
  if(/[가-힣]/.test(ch)){ const j=chosung(ch); return CHO_MERGE[j]||j; }
  return /[a-z]/i.test(ch) ? ch.toUpperCase() : "#";
}
// 버튼 순서: ㄱ~ㅎ → A~Z → # → 법인 → 단종
const LETTER_ORDER = [..."ㄱㄴㄷㄹㅁㅂㅅㅇㅈㅊㅋㅌㅍㅎ", ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ", "#", "법인", "단종"];
// 카드가 이 수 이하면 첫 글자 버튼 없이 바로 카드를 다 보여줘요 (하나카드처럼 몇 장 안 되는 카드사)
const PICK_DIRECT_MAX = 14;
// 검색 결과는 이만큼만 보여줘요 (한 화면에 들어가게). 더 있으면 "조금 더 적어 주세요"
const SEARCH_SHOW_MAX = 6;

function renderCardsStep(el){
  const P=OB.pick, has=n=>OB.mine.includes(n);
  const nPicked=list=>list.filter(c=>has(c.name)).length;
  // 고른 카드 요약 (칩)
  const chipsHTML=()=>OB.mine.map(n=>{ const c=CARDS.find(x=>x.name===n); return c?`<span>${esc(c.short)}</span>`:""; }).join("");

  // 카드 칩 하나 (누르면 골라지고, 다시 누르면 빠져요). 2열로 나란히 놓으려고 이름만 짧게 보여줘요.
  // 혜택 설명·연회비는 넣지 않아요. 여기서는 "내가 가진 카드"를 찾는 게 목적이라 이름만 보면 되고,
  // 한 줄이라도 길어지면 한 화면에 안 들어가요.
  // withIssuer: 검색 결과처럼 여러 카드사가 섞일 때는 아래에 카드사·종류를 작게 붙여요.
  // 체크박스(input)는 화면에서 숨기지만 그대로 둬요 (화면 읽기 프로그램이 "선택됨"을 읽을 수 있게).
  const cardChip=(c,withIssuer)=>{
    const sub=withIssuer ? [c.issuer.replace(/카드$/,""), c.kind, c.discontinued?"단종":""].filter(Boolean).join(" ") : "";
    return `<label class="ob-chip ${has(c.name)?"on":""}"><input type="checkbox" data-card="${esc(c.name)}" ${has(c.name)?"checked":""}>
        <span>${esc(pickLabel(c))}${sub?`<small>${esc(sub)}</small>`:""}</span></label>`;
  };
  const chipGrid=list=>`<div class="ob-grid">${list.map(c=>cardChip(c,false)).join("")}</div>`;
  // 서비스팩을 골라야 하는 카드를 골랐으면 칩 아래에 팩 고르기를 보여줘요
  const packSelects=list=>list.filter(c=>c.packs && has(c.name)).map(c=>`<label class="ob-pk">${esc(c.short)} 서비스팩
      <select class="pk" data-pack="${esc(c.name)}">${c.packs.map(p=>`<option value="${esc(p.id)}" ${packOf(c.name)===p.id?"selected":""}>${esc(p.label)}</option>`).join("")}</select></label>`).join("");
  // 체크박스를 누르면 고른 카드 목록(OB.mine)을 바꾸고 redraw()로 필요한 부분만 다시 그려요
  const bindRows=(root,redraw)=>{
    bindPackSelects(root);
    root.querySelectorAll("[data-card]").forEach(c=>c.onchange=()=>{
      OB.mine = c.checked ? [...new Set([...OB.mine, c.dataset.card])] : OB.mine.filter(n=>n!==c.dataset.card);
      redraw();
    });
  };

  // ① 카드사 목록 + 검색창
  if(P.view==="issuers"){
    el.innerHTML = obFrame(`
      <h2>어떤 카드를 쓰세요?</h2>
      <p class="ob-sub">카드 이름으로 찾거나, 카드사를 눌러 골라 주세요. 여러 장 골라도 돼요.</p>
      <input type="search" class="ob-q" id="ob-q" placeholder="카드 이름 검색 (예: 더모아, Deep, ㄷㅁㅇ)" aria-label="카드 이름 검색" value="${esc(P.q||"")}" autocomplete="off">
      <div class="ob-chips" id="ob-chips">${chipsHTML()}</div>
      <div id="ob-res"></div>`,
      `<button type="button" class="ob-main" id="ob-next"></button>`, {back:!OB.only});

    // 검색창 아래 부분만 다시 그려요. 화면 전체를 다시 그리면 입력하는 중에 키보드가 닫혀요.
    const drawRes=()=>{
      const res=$("ob-res"), q=P.q||"";
      if(pickNorm(q)){
        const hits=searchCards(q);
        res.innerHTML = hits.length
          ? `<p class="ob-kind">${hits.length}장 찾았어요${hits.length>SEARCH_SHOW_MAX?` · 앞의 ${SEARCH_SHOW_MAX}장만 보여요. 이름을 조금 더 적어 주세요`:""}</p>
             <div class="ob-grid">${hits.slice(0,SEARCH_SHOW_MAX).map(c=>cardChip(c,true)).join("")}</div>
             ${packSelects(hits.slice(0,SEARCH_SHOW_MAX))}`
          : `<p class="ob-sub">"${esc(q)}"(으)로 찾은 카드가 없어요. 아래 카드사에서 찾아보거나, 이름을 다르게 적어 보세요.<br>영어 이름 카드는 영어로 적어야 찾아져요 (예: 딥드림 → Deep Dream).</p>`;
        bindRows(res, ()=>{ drawRes(); drawBar(); });
      } else res.innerHTML="";
      // 카드사 목록은 검색 중에도 아래에 그대로 둬요 (찾는 카드가 안 나올 때 바로 고를 수 있게)
      // 카드 데이터가 있는 카드사는 2열 버튼으로, 아직 없는 카드사(준비 중)는 이름만 한 줄로 모아요.
      // 준비 중인 카드사가 18곳이나 돼서, 한 줄씩 늘어놓으면 이것만으로 화면이 넘쳐요.
      const ready=issuers().filter(is=>is.ready), wait=issuers().filter(is=>!is.ready);
      res.insertAdjacentHTML("beforeend", `<div class="ob-igrid">
        ${ready.map(is=>{
          const n=nPicked(cardsOf(is.name));
          return `<button type="button" class="ob-itile" data-issuer="${esc(is.name)}">${issuerIcon(is.name)}<span>${esc(is.name)}<em>${n?`${n}장 고름`:`${cardsOf(is.name).length}종`}</em></span></button>`; }).join("")}
      </div>
      ${wait.length?`<p class="ob-wait">준비 중: ${wait.map(is=>esc(is.name)).join(", ")}</p>`:""}`);
      res.querySelectorAll("[data-issuer]").forEach(b=>b.onclick=()=>{ P.issuer=b.dataset.issuer; P.kind="전체"; P.letter=null; P.view="cards"; renderOnboard(); });
    };
    // 고른 카드 칩과 아래 버튼
    const drawBar=()=>{
      $("ob-chips").innerHTML=chipsHTML();
      const b=$("ob-next"); b.disabled=!OB.mine.length;
      b.textContent = OB.mine.length ? `${OB.mine.length}장 골랐어요 · 다음` : "카드를 골라 주세요";
    };
    drawRes(); drawBar();
    $("ob-q").oninput=e=>{ P.q=e.target.value; drawRes(); };
    if($("ob-back")) $("ob-back").onclick=()=>{ OB.step="consent"; renderOnboard(); };
    $("ob-next").onclick=()=>{ P.view="info"; renderOnboard(); };
    return;
  }

  // ② 카드 고르기: 위에 전체·체크·신용 탭 → 첫 글자 버튼 → 그 글자의 카드 칩
  if(P.view==="cards"){
    const all=cardsOf(P.issuer);
    const kinds=["체크","신용"].filter(k=>all.some(c=>c.kind===k));
    if(P.kind!=="전체" && !kinds.includes(P.kind)) P.kind="전체";
    const list=cardsOf(P.issuer, P.kind==="전체"?null:P.kind);
    // 카드가 몇 장 안 되면 글자 버튼 없이 바로 다 보여줘요
    const direct = list.length<=PICK_DIRECT_MAX;
    // 글자별로 나누기 (카드가 있는 글자만 버튼을 만들어요)
    const byLetter={};
    list.forEach(c=>{ const l=pickLetter(c); (byLetter[l]=byLetter[l]||[]).push(c); });
    const letters=LETTER_ORDER.filter(l=>byLetter[l]);
    if(P.letter && !byLetter[P.letter]) P.letter=null;   // 탭을 바꿔서 그 글자에 카드가 없어졌으면 다시 고르게
    const shown = direct ? list : (byLetter[P.letter]||[]);

    el.innerHTML = obFrame(`
      <h2 class="ob-ih ob-h2s">${issuerIcon(P.issuer)}${esc(P.issuer)}</h2>
      ${kinds.length>1 ? `<div class="ob-tabs" role="tablist">${["전체",...kinds].map(k=>{
        const n=nPicked(k==="전체"?all:all.filter(c=>c.kind===k));
        return `<button type="button" role="tab" aria-selected="${P.kind===k}" class="${P.kind===k?"on":""}" data-kind="${k}">${k==="전체"?"전체":k+"카드"}${n?` <small>${n}</small>`:""}</button>`; }).join("")}</div>` : ""}
      ${direct ? "" : `
        <p class="ob-kind">${P.letter?"다른 글자를 눌러도 돼요":"가진 카드 이름의 첫 글자를 눌러 주세요"}</p>
        <div class="ob-letters">${letters.map(l=>{
          // 이 글자에서 고른 카드가 있으면 버튼에 점을 찍어서, 어디서 골랐는지 알 수 있게 해요
          const n=nPicked(byLetter[l]);
          return `<button type="button" data-letter="${esc(l)}" class="${P.letter===l?"on":""} ${l.length>1?"wide":""}" aria-pressed="${P.letter===l}" aria-label="${esc(l)} ${byLetter[l].length}장${n?`, ${n}장 고름`:""}">${esc(l)}${n?"<i></i>":""}</button>`; }).join("")}</div>`}
      ${shown.length ? chipGrid(shown)+packSelects(shown) : ""}
      ${(direct || P.letter) ? "" : `<p class="ob-wait">이름이 기억 안 나면 앞 화면의 검색창에 일부만 적어 보세요.</p>`}`,
      `<button type="button" class="ob-main" id="ob-next">${OB.mine.length?`선택 완료 · ${OB.mine.length}장 골랐어요`:"선택 완료"}</button>`);
    bindRows(el, renderOnboard);
    el.querySelectorAll("[data-kind]").forEach(b=>b.onclick=()=>{ P.kind=b.dataset.kind; renderOnboard(); });
    el.querySelectorAll("[data-letter]").forEach(b=>b.onclick=()=>{ P.letter = P.letter===b.dataset.letter ? null : b.dataset.letter; renderOnboard(); });
    $("ob-back").onclick=$("ob-next").onclick=()=>{ P.view="issuers"; P.letter=null; renderOnboard(); };
    return;
  }

  // ④ 고른 카드의 지난달 실적 (+ 나라사랑카드 사용자만 군 급여 은행·IBK 현역병)
  if(P.view==="info"){
    const nara=OB.mine.some(n=>(CARDS.find(c=>c.name===n)||{}).group==="나라사랑");
    el.innerHTML = obFrame(`
      <h2>지난달에 카드별로 얼마 썼어요?</h2>
      <p class="ob-sub">대부분의 혜택은 지난달 사용액(실적)으로 정해져요. 카드사 앱의 "지난달 이용금액"을 보면 정확해요. 모르면 비워 두고 나중에 넣어도 돼요.</p>
      <div class="rgrid">${OB.mine.map(n=>{ const c=CARDS.find(x=>x.name===n); return `<label>${esc(c.short)}<input type="number" inputmode="numeric" min="0" step="1000" data-last="${esc(n)}" value="${S.last[n]||""}" placeholder="0"></label>`; }).join("")}</div>
      ${nara?`<div class="ob-field"><label for="ob-salary">군 급여 받는 은행 (나라사랑카드)</label>
        <select id="ob-salary">${[["KB","KB국민"],["하나","하나"],["신한","신한"],["IBK","IBK기업"],["","해당 없음·모르겠어요"]].map(([v,l])=>`<option value="${v}" ${S.salary===v?"selected":""}>${l}</option>`).join("")}</select>
        <small>급여를 받는 은행의 나라사랑카드는 실적 조건이 면제되는 혜택이 있어요.</small></div>`:""}
      ${PAY_APPS.filter(a=>DATA.benefits.some(b=>OB.mine.includes(b.card) && appOf(b)===a)).map(a=>`<label class="ob-check"><input type="checkbox" data-obapp="${a.id}" ${usesApp(a.id)?"checked":""}> ${a.name}로 결제해요 <small>(${a.name}로 내야 받는 혜택이 있어요)</small></label>`).join("")}
      ${OB.mine.includes("IBK 나라사랑")?`<label class="ob-check"><input type="checkbox" id="ob-ibk" ${S.ibkSoldier!==false?"checked":""}> IBK 현역병 인정 (IBK 장병내일준비적금 보유 또는 복무확인서 제출)</label>`:""}`,
      `<button type="button" class="ob-main" id="ob-next">${OB.only?"저장":"다음"}</button>`);
    $("ob-back").onclick=()=>{ P.view="issuers"; renderOnboard(); };
    $("ob-next").onclick=()=>{
      // 고른 카드·실적·급여 은행을 실제 설정(S)에 반영
      S.myCards=[...OB.mine];
      S.salary = $("ob-salary") ? $("ob-salary").value : (nara ? S.salary : "");
      if($("ob-ibk")) S.ibkSoldier=$("ob-ibk").checked;
      el.querySelectorAll("[data-obapp]").forEach(i=>{ S.payApps={...(S.payApps||{}), [i.dataset.obapp]:i.checked}; });
      if(!S.perfMonth) S.perfMonth=iso(today()).slice(0,7);   // 이번 달 실적으로 인정 (rollover.js)
      // 입력한 카드만 "직접 입력(확정)", 비워 둔 카드는 "입력 전"으로 남겨서 나중에 알려줘요
      el.querySelectorAll("[data-last]").forEach(i=>{ if(i.value!=="") setLast(i.dataset.last, i.value, "user"); });
      recalcAll(); save();
      if(OB.only){ closeOnboard(); return; }
      OB.step="survey"; OB.q=SURVEY_FIRST; OB.qPath=[]; renderOnboard();
    };
  }
}
