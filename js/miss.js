/* =====================================================================
 * 맞후임 — 💸 놓치면 손해 (miss.js)
 * ---------------------------------------------------------------------
 * 군 생활 탭 맨 위 칸. 지금 챙기지 않으면 사라지거나 손해 보는 것만 모아서 보여줘요.
 *   ① 자기개발비 남은 금액 (퀘스트에 넣은 올해 한도 − 청구한 금액, quests.js selfdevLeft) — 해가 바뀌면 사라져요
 *   ② 휴가비 예산 (leave.js leaveBudgetInfo) — 휴가 중 예산을 넘겼는지, 곧 휴가면 예산 알려주기
 *   ③ 적금 직접 넣는 달 (첫 달·마지막 달은 급여에서 자동으로 안 빠져요, savings.js savingsInfo)
 *   ④ 전역 90일 전인데 남은 휴가가 있으면
 *   ⑤ 구직 청원휴가 (복무율 50% 이상, 퀘스트를 아직 안 끝냈으면) — 2026-11
 *   ⑥ 전역 30일 전: 전역하면 못 받는 카드 혜택 (✅ 전역 준비에서 아직 체크 안 했으면) — 2026-11
 *   ⑦ 카드: 실적 구간이 바뀌는 시점·곧 끝나는 혜택·오늘만 있는 혜택 (alerts.js missCardTips: 카드 팁 중 중요한 것 3개)
 * 나누는 기준 (2026-11 사용자 결정): 진짜 중요한 건 여기, 상대적으로 덜한 건 💡 TIP. 여기 나온 카드 팁은 TIP에서 빠져요(alerts.js tipShown)
 *
 * "소비를 부추기지 않아요": 카드 쪽은 TIP 문구 그대로("쓸 일이 있으면 ○○로") 써요. "더 쓰세요"는 안 써요.
 *   - missItems(d) : 목록만 (화면 없이)   - missHtml() / bindMiss() : 군 생활 탭 칸 (service.js SVC_PARTS)
 * ===================================================================== */

// 카드 TIP 몇 개까지는 alerts.js MISS_CARD_MAX (TIP에서 뺄 때도 같은 걸 써야 해서 거기로 옮겼어요)
const MISS_LEAVE_DAYS = 90;    // 전역 며칠 전부터 "남은 휴가" 알려줄지
const MISS_TRIP_SOON = 14;     // 휴가 며칠 전부터 "휴가비 예산" 알려줄지

// 돌려주는 값: [{k, icon, text, sub, go}]  go: 누르면 갈 탭 (없으면 안 움직여요)
function missItems(d){
  // 입대 전엔 칸째 숨겨요 (2026-11 사용자 결정): 적금 가입·군마트는 입대해야 쓸 수 있어서, 설치하자마자
  //   "이번 달 적금은 직접 넣어야 해요"·"오늘은 매월 10일 · 군마트 50%"가 뜨면 헷갈렸어요 (1년 써 보기 테스트)
  const out=[], info=svcInfo(d); if(!info || info.done || info.before) return out;
  const ym=iso(d).slice(0,7);
  // ① 자기개발비
  const R=typeof selfdevLeft==="function" ? selfdevLeft(d) : null;
  if(R && R.left>0){
    const dd=svcDays(d, new Date(d.getFullYear(), 11, 31, 12));
    out.push({k:"sd", icon:"📚", text:`올해 자기개발비 ${won(R.left)}원 남았어요`, sub:`12월 31일까지 청구해요 (${svcD(dd)}) · 한도 ${man(R.limit)} 중 ${man(R.claimed)} 청구`});
  }
  // ② 휴가비 예산
  const B=typeof leaveBudgetInfo==="function" ? leaveBudgetInfo(d) : null;
  if(B && B.now) out.push({k:"lvb", icon:"💸", text: B.over ? `휴가비 예산을 ${won(-B.left)}원 넘었어요` : `이번 휴가 예산 ${won(B.left)}원 남았어요`, sub:`예산 ${won(B.budget)}원 · 쓴 돈 ${won(B.spent)}원 (가계부 기록)`, go:"book"});
  else if(B && B.inDays<=MISS_TRIP_SOON) out.push({k:"lvb", icon:"💸", text:`휴가 ${svcD(B.inDays)} · 예산 ${won(B.budget)}원`, sub:"휴가 날짜에 쓴 돈은 가계부에 기록하면 예산과 비교해 드려요"});
  // ③ 적금 직접 넣는 달
  const sv=typeof savingsInfo==="function" ? savingsInfo(d) : null;
  if(sv && ym===sv.from) out.push({k:"svf", icon:"💰", text:"이번 달 적금은 직접 넣어야 해요", sub:"가입한 첫 달은 급여에서 자동으로 안 빠져요. 넣지 않으면 그달 매칭지원금도 없어요", go:"book"});
  else if(sv && ym===sv.last && sv.last===sv.to) out.push({k:"svl", icon:"💰", text:"전역하는 달 적금은 직접 넣어야 해요", sub:"전역일 전까지 적금 계좌에 직접 넣어 주세요", go:"book"});
  // ④ 남은 휴가
  const L=typeof leaveSummary==="function" ? leaveSummary(d) : null;
  if(L && L.granted && L.left>0 && info.left<=MISS_LEAVE_DAYS) out.push({k:"lvl", icon:"🏖️", text:`남은 휴가 ${L.left}일`, sub:`${info.br.end}까지 ${svcD(info.left)} · 전역 전에 다 쓸 수 있게 날짜를 잡아 두세요`});
  // ⑤ 구직 청원휴가: 복무율 50%가 넘었는데 퀘스트를 아직 안 끝냈으면 (숨긴 퀘스트는 빼요)
  const qj=(typeof questState==="function" ? questState() : {})["job-leave"]||{};
  if(info.pct>=50 && !qj.done && !qj.hide) out.push({k:"job", icon:"💼", text:"구직 청원휴가를 받을 수 있어요 (최대 2일)", sub:"복무 50% 넘음 · 면접·시험 일정 증빙으로 인사담당에게 신청"});
  // ⑥ 전역 30일 전: 전역하면 못 받는 카드 혜택 (전역 준비에서 체크했으면 빼요)
  if(info.left<=30 && typeof checklistItems==="function" && !(typeof checklistState==="function" && checklistState()["card-soldier"])){
    const it=checklistItems(d).find(x=>x.id==="card-soldier");
    if(it) out.push({k:"cardend", icon:"🎖️", text:`${info.br.end} ${svcD(info.left)} · 전역하면 못 받는 카드 혜택이 있어요`, sub:it.sub});
  }
  // ⑦ 카드 TIP (중요·알아두기 3개, alerts.js missCardTips) — 여기 나온 건 💡 TIP에선 빠져요
  if(typeof missCardTips==="function"){
    try{
      missCardTips()
        .forEach(t=>out.push({k:"tip:"+t.k, icon:"💳", text:t.t, sub:t.why, go:"reco"}));
    }catch(e){ /* 카드 데이터가 아직 없을 때 등 — 카드 쪽만 빼고 보여줘요 */ }
  }
  return out;
}

// 줄 앞 그림(icon)은 화면에 안 그려요 (2026-11 사용자 의견 "메뉴 이름 앞 그림이 별로예요"). 값은 남겨 둬요
function missHtml(){
  const M=missItems(today());
  if(!M.length){
    // 복무 중인데 챙길 게 없으면 "다 챙겼어요" 한 줄 (2026-11 사용자 결정, 모두 완료 All caught up).
    //   예전엔 칸째 사라져서 "다 챙긴 건지, 앱이 안 보는 건지" 알 수 없었어요.
    //   입대 전·전역 뒤·입대일 모름은 missItems가 일부러 비운 거라 그대로 칸째 숨겨요
    const info=svcInfo(today());
    if(!info || info.done || info.before) return "";
    return `<div class="ddh"><b>놓치면 손해</b><span class="ddd sm">0개</span></div>
      <div class="missdone"><span class="chk" aria-hidden="true">✓</span><span>이번 달 챙길 것 다 챙겼어요</span></div>`;
  }
  return `<div class="ddh"><b>놓치면 손해</b><span class="ddd sm">${M.length?`${M.length}개`:"없음"}</span></div>
    ${M.length?`<div class="misslist">${M.map(x=>`<${x.go?`button type="button" data-missgo="${x.go}"`:"div"} class="miss"><span class="mt"><b>${esc(x.text)}</b>${x.sub?`<small>${esc(x.sub)}</small>`:""}</span>${x.go?`<span class="mgo" aria-hidden="true">›</span>`:""}</${x.go?"button":"div"}>`).join("")}</div>`
    :`<p class="ddsub">지금 챙길 게 없어요 👍</p>`}`;
}
function bindMiss(){
  // go: "탭" 또는 "탭|칸 key" (그 칸을 펼치고 그 자리로 스크롤)
  document.querySelectorAll("[data-missgo]").forEach(b=>b.onclick=()=>{
    const [tab, key]=b.dataset.missgo.split("|");
    if(key && typeof guideOpen==="function") guideOpen(tab, `[data-key="${key}"]`); else { showTab(tab); window.scrollTo(0,0); }
  });
}
