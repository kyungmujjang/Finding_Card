/* =====================================================================
 * 어떤 카드 낼까 — 자기개발비 지원 기록 (selfdev.js)
 * ---------------------------------------------------------------------
 * 책·강의·자격증처럼 자기개발비 지원을 받을 수 있는 결제를 가계부 기록에 표시해 두고,
 * 올해 얼마나 썼는지, 청구를 안 한 게 있는지, 한도가 얼마나 남았는지 보여줘요. "놓치면 손해"인 돈을 챙기는 기능이에요.
 *
 *   - selfdevSummary(d)   : 올해 대상 결제 합계·청구한 것·안 한 것·지원 예상 (화면 없이 숫자만)
 *   - selfdevHtml() / bindSelfdev() : 가계부 탭의 자기개발비 칸 (service.js renderMoneyParts)
 *
 * 저장
 *   - 가계부 기록(S.usage)마다: u.selfdev(true: 지원 대상, false: 아님, 없음: 아직 안 정함), u.selfdevClaimed(청구함)
 *     기록 고치기 창(index.html의 f-sd 체크)에서도 바꿀 수 있어요
 *   - S.selfdev = { limit:연 한도(원), rate:지원 비율(%) }
 *
 * ⚠ 한도·지원 비율은 해마다·군마다 달라서 숫자를 넣지 않았어요 (지어내지 않으려고).
 *   부대 안내를 보고 사용자가 넣어요. 둘 다 넣었을 때만 "지원 예상"을 계산해요.
 * ===================================================================== */

// 지원 대상일 수 있는 분류 (이 분류의 결제는 "대상인가요?"라고 물어봐요)
const SELFDEV_CATS = ["교육", "도서", "도서·어학"];

function selfdevState(){ return S.selfdev || {}; }

// ---------- 계산 ----------
// 돌려주는 값: { year, items:[대상 기록], sum, claimed, unclaimed:[기록], ask:[대상인지 물어볼 기록], support, limitLeft }
function selfdevSummary(d){
  const y=String(d.getFullYear()), st=selfdevState();
  const mine=S.usage.filter(u=>u.date.startsWith(y));
  const items=mine.filter(u=>u.selfdev===true);
  const sum=items.reduce((s,u)=>s+u.amount,0);
  const claimed=items.filter(u=>u.selfdevClaimed).reduce((s,u)=>s+u.amount,0);
  const unclaimed=items.filter(u=>!u.selfdevClaimed);
  const ask=mine.filter(u=>u.selfdev===undefined && SELFDEV_CATS.includes(u.cat));
  // 지원 예상 = 대상 합계 × 비율, 연 한도까지
  const rate=+st.rate>0 ? +st.rate/100 : null, limit=+st.limit>0 ? +st.limit : null;
  const support = rate!=null && limit!=null ? Math.min(Math.round(sum*rate), limit) : null;
  return {year:+y, items, sum, claimed, unclaimed, ask, support, limitLeft: support!=null ? limit-support : null};
}

// ---------- 가계부 탭의 자기개발비 칸 ----------
function selfdevHtml(){
  const R=selfdevSummary(today()), st=selfdevState();
  const md=s=>{ const d=svcDate(s); return `${d.getMonth()+1}/${d.getDate()}`; };
  const row=(u,btn)=>`<div><span>${md(u.date)} ${esc(u.place)} <small class="muted">${won(u.amount)}원</small></span>${btn}</div>`;
  return `<div class="ddh"><b>📚 자기개발비 지원</b>${R.sum?`<span class="ddd sm">${man(R.sum)}</span>`:""}</div>
    <p class="ddsub">${R.items.length?`${R.year}년 지원 대상 결제 ${R.items.length}건 · 청구 안 한 것 ${R.unclaimed.length}건`:"책·강의·자격증 결제를 지원 대상으로 표시해 두면, 청구할 때 빠뜨리지 않게 모아 드려요."}</p>
    ${R.support!=null?`<p class="ddsub">지원 예상 <b>${won(R.support)}원</b> · 올해 한도 ${won(+st.limit)}원 중 ${won(R.limitLeft)}원 남음</p>`:""}
    ${R.ask.length?`<div class="svben"><b>지원 대상인가요?</b>${R.ask.slice(0,5).map(u=>row(u,`<span class="svbtns"><button type="button" class="ddx" data-sdyes="${u.id}">대상이에요</button><button type="button" class="ddx" data-sdno="${u.id}">아니에요</button></span>`)).join("")}</div>`:""}
    ${R.unclaimed.length?`<div class="svben"><b>청구 안 한 결제</b>${R.unclaimed.map(u=>row(u,`<button type="button" class="ddx" data-sdclaim="${u.id}">청구했어요</button>`)).join("")}</div>`:""}
    <details class="fold" data-key="sd-form"><summary>한도·지원 비율 넣기</summary><div class="svform">
      <label>올해 한도 (원)<input type="number" inputmode="numeric" step="10000" min="0" id="sdLimit" value="${+st.limit||""}" placeholder="부대 안내 금액"></label>
      <label>지원 비율 (%)<input type="number" inputmode="numeric" step="5" min="0" max="100" id="sdRate" value="${+st.rate||""}" placeholder="부대 안내 비율"></label>
      <button type="button" class="ddok" id="sdSave">저장</button></div>
      <p class="ddnote">한도와 비율은 해마다 바뀌어서 앱이 정하지 않아요. 둘 다 넣으면 지원 예상 금액을 계산해요.
      결제를 가계부에 기록할 때(또는 기록을 눌러 고칠 때) "자기개발비 지원 대상"을 체크해도 돼요.</p></details>`;
}
function bindSelfdev(){
  const set=(id,patch)=>{ const u=S.usage.find(x=>x.id===id); if(!u) return; Object.assign(u,patch); svcChanged(); };
  document.querySelectorAll("[data-sdyes]").forEach(b=>b.onclick=()=>set(b.dataset.sdyes,{selfdev:true}));
  document.querySelectorAll("[data-sdno]").forEach(b=>b.onclick=()=>set(b.dataset.sdno,{selfdev:false}));
  document.querySelectorAll("[data-sdclaim]").forEach(b=>b.onclick=()=>set(b.dataset.sdclaim,{selfdevClaimed:true}));
  if($("sdSave")) $("sdSave").onclick=()=>{
    S.selfdev={...selfdevState(), limit:Math.max(0,+$("sdLimit").value||0), rate:Math.min(100,Math.max(0,+$("sdRate").value||0))};
    svcChanged();
  };
}
