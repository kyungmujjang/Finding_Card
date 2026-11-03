/* =====================================================================
 * 어떤 카드 낼까 — 💸 놓치면 손해 (miss.js)
 * ---------------------------------------------------------------------
 * 군 생활 탭 맨 위 칸. 지금 챙기지 않으면 사라지거나 손해 보는 것만 모아서 보여줘요.
 *   ① 자기개발비 남은 금액 (퀘스트에 넣은 올해 한도 − 청구한 금액, quests.js selfdevLeft) — 해가 바뀌면 사라져요
 *   ② 휴가비 예산 (leave.js leaveBudgetInfo) — 휴가 중 예산을 넘겼는지, 곧 휴가면 예산 알려주기
 *   ③ 적금 직접 넣는 달 (첫 달·마지막 달은 급여에서 자동으로 안 빠져요, savings.js savingsInfo)
 *   ④ 전역 90일 전인데 남은 휴가가 있으면
 *   ⑤ 카드: 실적 구간이 바뀌는 시점·곧 끝나는 혜택·오늘만 있는 혜택 (💡 TIP 목록 alerts.js tipsList에서 중요한 것 3개)
 *
 * "소비를 부추기지 않아요": 카드 쪽은 TIP 문구 그대로("쓸 일이 있으면 ○○로") 써요. "더 쓰세요"는 안 써요.
 *   - missItems(d) : 목록만 (화면 없이)   - missHtml() / bindMiss() : 군 생활 탭 칸 (service.js SVC_PARTS)
 * ===================================================================== */

const MISS_TIP_MAX = 3;        // 카드 TIP은 몇 개까지
const MISS_LEAVE_DAYS = 90;    // 전역 며칠 전부터 "남은 휴가" 알려줄지
const MISS_TRIP_SOON = 14;     // 휴가 며칠 전부터 "휴가비 예산" 알려줄지

// 돌려주는 값: [{k, icon, text, sub, go}]  go: 누르면 갈 탭 (없으면 안 움직여요)
function missItems(d){
  const out=[], info=svcInfo(d); if(!info || info.done) return out;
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
  else if(sv && ym===sv.last && sv.last===sv.to) out.push({k:"svl", icon:"💰", text:"전역하는 달 적금은 직접 넣어야 해요", sub:"전역일 전까지 적금 계좌에 직접 넣어요", go:"book"});
  // ④ 남은 휴가
  const L=typeof leaveSummary==="function" ? leaveSummary(d) : null;
  if(L && L.granted && L.left>0 && info.left<=MISS_LEAVE_DAYS) out.push({k:"lvl", icon:"🏖️", text:`남은 휴가 ${L.left}일`, sub:`${info.br.end}까지 ${svcD(info.left)} · 전역 전에 다 쓸 수 있게 날짜를 잡아요`});
  // ⑤ 카드 TIP (중요·알아두기만)
  if(typeof tipsList==="function"){
    try{
      tipsList(false).filter(t=>t.level && t.level[2]!=="lo").slice(0, MISS_TIP_MAX)
        .forEach(t=>out.push({k:"tip:"+t.k, icon:"💳", text:t.t, sub:t.why, go:"reco"}));
    }catch(e){ /* 카드 데이터가 아직 없을 때 등 — 카드 쪽만 빼고 보여줘요 */ }
  }
  return out;
}

function missHtml(){
  const M=missItems(today());
  if(!M.length) return "";   // 챙길 게 없으면 칸을 아예 안 보여줘요
  return `<div class="ddh"><b>💸 놓치면 손해</b><span class="ddd sm">${M.length?`${M.length}개`:"없음"}</span></div>
    ${M.length?`<div class="misslist">${M.map(x=>`<${x.go?`button type="button" data-missgo="${x.go}"`:"div"} class="miss"><span class="mi">${x.icon}</span>
      <span class="mt"><b>${esc(x.text)}</b>${x.sub?`<small>${esc(x.sub)}</small>`:""}</span>${x.go?`<span class="mgo" aria-hidden="true">›</span>`:""}</${x.go?"button":"div"}>`).join("")}</div>`
    :`<p class="ddsub">지금 챙길 게 없어요 👍</p>`}`;
}
function bindMiss(){
  document.querySelectorAll("[data-missgo]").forEach(b=>b.onclick=()=>{ showTab(b.dataset.missgo); window.scrollTo(0,0); });
}
