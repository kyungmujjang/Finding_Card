/* =====================================================================
 * 맞후임 — 전역 준비 체크리스트 (checklist.js)
 * ---------------------------------------------------------------------
 * 전역일을 기준으로 "언제 무엇을 챙겨야 하는지"를 순서대로 보여주고, 한 것은 체크해 둬요.
 * 다른 군 생활 기능(적금·휴가)과 가진 카드 혜택을 보고 나에게 해당하는 것만 넣어요.
 *
 *   - checklistItems(d) : 할 일 목록 [{id, when(Date|null), text, sub}] (화면 없이)
 *   - checklistHtml() / bindChecklist() : "군 생활" 탭의 전역 준비 칸
 *
 * 저장: S.checklist = { 할 일 id: true }  (체크한 것)
 * 적금 해지 방법·매칭지원금 입금일은 국방부 장병내일준비적금 안내(2025-01)에 있는 내용이에요.
 * 예비군처럼 날짜가 사람마다 다른 건 날짜 없이 "안내를 확인해요"로만 적어요 (지어내지 않으려고).
 * ===================================================================== */

// 전역하면 받기 어려워지는 혜택을 찾는 말 (혜택 줄의 perf·pay·grp·etc 문구에서)
const CHECK_SOLDIER_RE = /현역병|군 급여이체|급여이체|군마트|PX/;

function checklistState(){ return S.checklist || {}; }
const ckBefore=(d,n)=>{ const x=new Date(d); x.setDate(x.getDate()-n); return x; };

function checklistItems(d){
  const info=svcInfo(d); if(!info) return [];
  const end=info.end, items=[];
  // ① 휴가: 남은 휴가가 있으면 말년 휴가 계획 (전역 60일 전부터)
  if(typeof leaveSummary==="function"){
    const L=leaveSummary(d);
    if(L.granted) items.push({id:"leave-last", when:ckBefore(end,60), text:"남은 휴가 계획 세우기",
      sub: L.left>0 ? `남은 휴가 ${L.left}일. 전역 전에 다 쓸 수 있게 날짜를 잡아 두세요.` : "남은 휴가를 다 계획했어요."});
    // 받은 휴가를 안 넣었으면 남은 날을 셀 수 없어서 "확인하기"로 (2026-11 사용 후기 3: 말년 병장에게 가장 중요한데 목록에 안 떴어요)
    else items.push({id:"leave-last", when:ckBefore(end,60), text:"남은 휴가 확인하기",
      sub:"🏖️ 휴가 칸에 받은 휴가를 넣으면 남은 날을 세요."});
  }
  // ② 적금 (savings.js)
  const s=typeof savingsInfo==="function" ? savingsInfo(d) : null;
  if(s){
    if(s.last===s.to) items.push({id:"sv-lastpay", when:new Date(end.getFullYear(), end.getMonth(), 1, 12), text:"적금 마지막 달은 직접 넣기",
      sub:"전역하는 달은 급여에서 자동으로 안 빠져요. 전역일 전까지 적금 계좌에 직접 넣어 주세요."});
    items.push({id:"sv-close", when:end, text:"적금 만기 해지하기",
      sub:"전역일이 적힌 서류(전역증·병적증명서 등)를 가지고 가입한 은행에 가거나, 나라사랑포털 앱에서 비대면으로 해지해요. 은행마다 1부씩 필요해요."});
    items.push({id:"sv-match", when:s.matchDay, text:"매칭지원금 들어왔는지 확인",
      sub:`해지한 다음 달 25일에 들어와요. 예상 약 ${man(s.match)}.`});
  }
  // ③ 카드 혜택: 가진 카드 중 PX·현역병·군 급여이체 조건 혜택은 전역하면 받기 어려워요
  if(typeof DATA!=="undefined" && typeof myCards==="function"){
    const mine=new Set(myCards().map(c=>c.name));
    const list=DATA.benefits.filter(b=>mine.has(b.card) && CHECK_SOLDIER_RE.test([b.perf,b.pay,b.grp,b.cat,b.merch].join(" ")));
    if(list.length){
      const cards=[...new Set(list.map(b=>(CARDS.find(c=>c.name===b.card)||{short:b.card}).short))];
      items.push({id:"card-soldier", when:ckBefore(end,30), text:"전역하면 못 받는 카드 혜택 확인",
        sub:`${cards.join("·")} 카드의 PX·현역병·군 급여이체 조건 혜택 ${list.length}개는 전역하면 받기 어려워요. 어차피 살 게 있으면 전역 전에 PX에서 사요.`});
    }
  }
  // ④ 예비군: 날짜는 사람마다 달라서 안내만
  items.push({id:"reserve", when:null, text:"예비군 안내 확인하기", sub:"전역 후 병무청·예비군 안내(문자, 홈페이지)로 편성과 훈련 일정을 확인해 주세요."});
  // 날짜 순 (날짜 없는 건 맨 뒤)
  return items.sort((a,b)=>(a.when?+a.when:Infinity)-(b.when?+b.when:Infinity));
}

// ---------- "군 생활" 탭의 전역 준비 칸 ----------
function checklistHtml(){
  const items=checklistItems(today()), done=checklistState();
  const n=items.filter(i=>done[i.id]).length;
  const when=i=>{ if(!i.when) return "전역 후"; const k=svcDays(today(), i.when); return `${i.when.getMonth()+1}/${i.when.getDate()} (${svcD(k)})`; };
  return `<div class="ddh"><b>전역 준비</b><span class="ddd sm">${n}/${items.length}</span></div>
    <div class="cklist">${items.map(i=>`<div class="ck${done[i.id]?" done":""}"><input type="checkbox" data-ck="${i.id}" ${done[i.id]?"checked":""} aria-label="${esc(i.text)} 했어요">
      <details class="ckd"><summary><b>${esc(i.text)}</b> <small class="muted">${when(i)}</small></summary><small>${esc(i.sub)}</small></details></div>`).join("")}</div>`;
  // (2026-11 "글씨가 너무 많아요") 할 일 설명은 접어 두고 제목을 누르면 펼쳐져요
}
function bindChecklist(){
  document.querySelectorAll("[data-ck]").forEach(c=>c.onchange=()=>{
    const s={...checklistState()}; if(c.checked) s[c.dataset.ck]=true; else delete s[c.dataset.ck];
    S.checklist=s; svcChanged();
  });
}
