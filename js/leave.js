/* =====================================================================
 * 어떤 카드 낼까 — 휴가 관리 (leave.js)
 * ---------------------------------------------------------------------
 * 받은 휴가(연가·포상·위로·청원…)를 적고, 휴가 계획(날짜)을 넣으면 종류별로 남은 날을 세요.
 * 다음 휴가까지 D-day, 달력의 🏖️, 휴가 때 쓸 만한 내 카드 혜택(기차·버스·영화·외식…)도 보여줘요.
 *
 *   - leaveSummary(d)  : 종류별 받은 날·쓴 날·남은 날, 다음 휴가 (화면 없이 숫자만)
 *   - leaveHtml() / bindLeave() : "군 생활" 탭의 휴가 칸
 *   - leaveEvents(ym)  : 달력의 🏖️ 휴가 날
 *
 * 저장: S.leave = { grants:[{id, type, days, memo}], plans:[{id, type, from, to, days}] }
 *   - grants: 받은 휴가. 연가 일수도 사람마다(군·복무 기간) 달라서 앱이 정하지 않고 직접 넣어요
 *   - plans : 휴가 날짜. days는 기본으로 시작일~끝일 날 수(주말 포함)인데, 부대에서 세는 방식이 다르면 고칠 수 있어요
 * 휴가 일수 규정(연가 며칠 등)은 숫자를 지어내지 않으려고 넣지 않았어요.
 * ===================================================================== */

const LEAVE_TYPES = ["연가", "포상휴가", "위로휴가", "청원휴가", "기타"];
// 휴가 때 자주 쓰는 분류 (내 카드 혜택 보여줄 때)
const LEAVE_CATS = ["기차·버스", "대중교통", "택시", "영화", "놀이공원", "외식", "커피", "여행·레저"];

function leaveState(){ const l=S.leave||{}; return {grants:l.grants||[], plans:l.plans||[]}; }
// 시작일~끝일 날 수 (둘 다 포함)
function leaveDays(from, to){ return from && to && to>=from ? svcDays(svcDate(from), svcDate(to))+1 : 0; }

// ---------- 계산 ----------
// 돌려주는 값: { byType:[{type, granted, used, planned, left}], granted, left, next:{plan, inDays}|null, now:plan|null }
//   used: 이미 끝난 휴가 날, planned: 아직 안 간(또는 가는 중인) 휴가 날
function leaveSummary(d){
  const {grants, plans}=leaveState(), today_=iso(d);
  const types=[...new Set([...grants.map(g=>g.type), ...plans.map(p=>p.type)])];
  const byType=LEAVE_TYPES.filter(t=>types.includes(t)).map(type=>{
    const granted=grants.filter(g=>g.type===type).reduce((s,g)=>s+(+g.days||0),0);
    const used=plans.filter(p=>p.type===type && p.to<today_).reduce((s,p)=>s+(+p.days||0),0);
    const planned=plans.filter(p=>p.type===type && p.to>=today_).reduce((s,p)=>s+(+p.days||0),0);
    return {type, granted, used, planned, left:granted-used-planned};
  });
  const sorted=[...plans].sort((a,b)=>a.from.localeCompare(b.from));
  const now=sorted.find(p=>p.from<=today_ && p.to>=today_) || null;
  const nx=sorted.find(p=>p.from>today_);
  return {byType, granted:byType.reduce((s,t)=>s+t.granted,0), left:byType.reduce((s,t)=>s+t.left,0),
    now, next: nx ? {plan:nx, inDays:svcDays(d, svcDate(nx.from))} : null};
}

// 휴가 날(d) 기준으로 받을 수 있는 내 카드 혜택: 분류마다 가장 큰 것 하나 (plan.js planEligible·planName을 써요)
function leaveBenefits(d){
  if(typeof planEligible!=="function") return [];
  const out=[];
  for(const cat of LEAVE_CATS){
    const list=DATA.benefits.filter(b=>b.cat===cat && planEligible(b,d) && (b.rate||b.fixed));
    if(!list.length) continue;
    // 정률은 2만원 결제 기준으로 비교 (planPerUse와 같은 기준)
    list.sort((a,b)=>planPerUse(b)-planPerUse(a));
    out.push({cat, b:list[0]});
  }
  return out;
}

// ---------- "군 생활" 탭의 휴가 칸 ----------
function leaveHtml(){
  const {grants, plans}=leaveState(), L=leaveSummary(today());
  const md=s=>{ const d=svcDate(s); return `${d.getMonth()+1}/${d.getDate()}`; };
  const typeSel=id=>`<select id="${id}">${LEAVE_TYPES.map(t=>`<option>${t}</option>`).join("")}</select>`;
  const headRight = L.now ? `<span class="ddd sm">휴가 중</span>` : L.next ? `<span class="ddd sm">${svcD(L.next.inDays)}</span>` : "";
  const sub = L.now ? `${esc(L.now.type)} ${md(L.now.from)}~${md(L.now.to)} · 잘 쉬고 오세요`
    : L.next ? `다음 휴가: ${esc(L.next.plan.type)} ${md(L.next.plan.from)}~${md(L.next.plan.to)} (${L.next.plan.days}일)`
    : grants.length ? "아직 잡은 휴가 계획이 없어요." : "받은 휴가를 넣으면 남은 날을 세어 드려요.";
  // 다음(또는 지금) 휴가 날 기준 카드 혜택
  const lp=L.now||(L.next&&L.next.plan), ben=lp ? leaveBenefits(svcDate(lp.from)) : [];
  return `<div class="ddh"><b>🏖️ 휴가</b>${headRight}</div>
    <p class="ddsub">${sub}</p>
    ${L.byType.length?`<div class="ddlist">${L.byType.map(t=>`<div><span>${esc(t.type)} <small class="muted">받음 ${t.granted}일 · 씀 ${t.used}일${t.planned?` · 계획 ${t.planned}일`:""}</small></span><span${t.left<0?' class="over"':""}>남은 ${t.left}일</span></div>`).join("")}
      <div><b>남은 휴가 합계</b><b>${L.left}일</b></div></div>`:""}
    ${ben.length?`<div class="svben"><b>휴가 때 쓸 만한 내 카드 혜택</b>${ben.map(x=>`<div><span>${esc(x.cat)}</span><span>${esc(planName(x.b))}</span></div>`).join("")}
      <p class="ddnote">어차피 쓸 일이 있으면 이 카드로 내세요. 실적·한도 조건은 결제할 때 카드 추천에서 다시 계산해요.</p></div>`:""}
    ${plans.length?`<details class="fold" data-key="lv-list"><summary>휴가 계획 ${plans.length}개</summary><div class="ddlist">${[...plans].sort((a,b)=>a.from.localeCompare(b.from)).map(p=>`<div class="${p.to<iso(today())?"past":""}"><span>${esc(p.type)} ${md(p.from)}~${md(p.to)} (${p.days}일)</span><button type="button" class="ddx" data-lvdel="${p.id}">지우기</button></div>`).join("")}</div></details>`:""}
    <details class="fold" data-key="lv-form"${plans.length?"":" open"}><summary>휴가 계획 넣기</summary><div class="svform">
      <label>종류${typeSel("lvType")}</label>
      <label>시작일<input type="date" id="lvFrom"></label>
      <label>끝일 (복귀일)<input type="date" id="lvTo"></label>
      <label>일수 <small>자동, 고칠 수 있어요</small><input type="number" inputmode="numeric" min="1" id="lvDays"></label>
      <button type="button" class="ddok" id="lvAdd">넣기</button></div></details>
    <details class="fold" data-key="lg-form"${grants.length?"":" open"}><summary>받은 휴가 넣기</summary>
      ${grants.length?`<div class="ddlist">${grants.map(g=>`<div><span>${esc(g.type)} ${g.days}일${g.memo?` <small class="muted">${esc(g.memo)}</small>`:""}</span><button type="button" class="ddx" data-lgdel="${g.id}">지우기</button></div>`).join("")}</div>`:""}
      <div class="svform">
      <label>종류${typeSel("lgType")}</label>
      <label>일수<input type="number" inputmode="numeric" min="1" id="lgDays" placeholder="예: 4"></label>
      <label>메모 <small>선택</small><input id="lgMemo" placeholder="예: 사격 포상"></label>
      <button type="button" class="ddok" id="lgAdd">넣기</button></div>
      <p class="ddnote">연가 일수는 군과 복무 기간마다 달라요. 부대에서 안내받은 일수를 넣어 주세요.</p></details>`;
}
function bindLeave(){
  const upd=l=>{ S.leave=l; svcChanged(); };
  const auto=()=>{ const n=leaveDays($("lvFrom").value, $("lvTo").value); if(n) $("lvDays").value=n; };
  if($("lvFrom")){ $("lvFrom").onchange=()=>{ if(!$("lvTo").value) $("lvTo").value=$("lvFrom").value; auto(); }; $("lvTo").onchange=auto; }
  if($("lvAdd")) $("lvAdd").onclick=()=>{
    const from=$("lvFrom").value, to=$("lvTo").value||from;
    if(!from){ $("lvFrom").focus(); return; }
    if(to<from){ $("lvTo").setCustomValidity("끝일이 시작일보다 앞이에요"); $("lvTo").reportValidity(); return; }
    const days=Math.max(1, +$("lvDays").value || leaveDays(from,to));
    const l=leaveState(); upd({...l, plans:[...l.plans, {id:newId(), type:$("lvType").value, from, to, days}]});
  };
  if($("lgAdd")) $("lgAdd").onclick=()=>{
    const days=+$("lgDays").value; if(!(days>0)){ $("lgDays").focus(); return; }
    const l=leaveState(); upd({...l, grants:[...l.grants, {id:newId(), type:$("lgType").value, days, memo:$("lgMemo").value.trim()}]});
  };
  document.querySelectorAll("[data-lvdel]").forEach(b=>b.onclick=()=>{ const l=leaveState(); upd({...l, plans:l.plans.filter(p=>p.id!==b.dataset.lvdel)}); });
  document.querySelectorAll("[data-lgdel]").forEach(b=>b.onclick=()=>{ const l=leaveState(); upd({...l, grants:l.grants.filter(g=>g.id!==b.dataset.lgdel)}); });
}

// ---------- 달력 ----------
function leaveEvents(ym){
  const out=[];
  leaveState().plans.forEach(p=>{
    for(let d=svcDate(p.from); iso(d)<=p.to; d.setDate(d.getDate()+1)){
      if(iso(d).startsWith(ym)) out.push({day:iso(d), icon:"🏖️", text:`${p.type}${iso(d)===p.from?" 시작":iso(d)===p.to?" 끝 (복귀)":""}`});
    }
  });
  return out;
}
