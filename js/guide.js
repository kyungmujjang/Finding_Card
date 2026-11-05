/* =====================================================================
 * 맞후임 — 👋 처음 시작하기 (guide.js)
 * ---------------------------------------------------------------------
 * 처음 쓰는 사람이 "뭘 먼저 해야 하지?"에서 막히지 않게, 군 생활 탭 맨 위에 할 일 5개를 순서대로 보여줘요.
 * 설명 글을 화면 곳곳에 까는 대신(2026-11 "설명이 너무 많아요"), 할 일 목록 하나로 이끌어요.
 *   - 앱이 알 수 있는 건 저절로 ✓ (입대일·지난달 실적·받은 휴가·카드 추천 기록·백업)
 *   - 줄을 누르면 그 일을 하는 곳으로 바로 가요 (탭 이동 + 그 칸 펼치기)
 *   - 다 하면 저절로 사라지고, "숨기기"로 먼저 닫을 수도 있어요
 *     (다시 보기: 오른쪽 위 💡 TIP 카드의 "👋 시작하기" 버튼, 또는 ⚙️ 설정 → 앱 정보)
 *
 *   - guideSteps()           : 할 일과 했는지 (화면 없이)
 *   - guideHtml() / bindGuide() : 군 생활 탭 맨 위 상자 (service.js renderSvcTab이 불러요)
 * 저장: S.guideHide = true (숨김), S.guideReco = true (카드 추천을 한 번 눌러 봄)
 * ===================================================================== */

// 칸 펼치고 그 자리로 스크롤 (탭을 옮긴 뒤 다시 그려지길 기다렸다가)
function guideOpen(tab, selector){
  showTab(tab);
  setTimeout(()=>{ const el=document.querySelector(selector); if(!el) return;
    if(el.tagName==="DETAILS") el.open=true; el.scrollIntoView({block:"start", behavior:"smooth"}); }, 60);
}

function guideSteps(){
  const info=typeof svcInfo==="function" ? svcInfo(today()) : null;
  const L=typeof leaveSummary==="function" && info ? leaveSummary(today()) : null;
  const lastOk=myCards().length>0 && myCards().every(c=>lastBadge(c.name)!=="입력 전");
  // 줄 앞에는 그림 대신 ✓(한 것)·○(안 한 것)만 보여줘요 (2026-11 사용자 의견 "메뉴 이름 앞 그림이 별로예요")
  return [
    {id:"svc",   icon:"🎖️", text:"입대일 넣기",              done:!!info,
      go:()=>{ showTab("svc"); window.scrollTo(0,0);
        // 탭을 다시 그린 직후엔 날짜 칸이 아직 앱 날짜 칸(datepick.js)으로 안 바뀌었어요 → 조금 기다렸다가 눌러요
        setTimeout(()=>{ const i=$("sxStart"); if(i) i.click(); }, 60); }},
    {id:"perf",  icon:"📊", text:"지난달 카드 사용액 넣기",   done:lastOk,     go:()=>guideOpen("set", '[data-key="st-perf"]')},
    {id:"leave", icon:"🏖️", text:"받은 휴가 넣기",            done:!!(L && L.granted),   // 입대일이 없어도 휴가는 써요 (2026-11)
      go:()=>{ svFoldMemo["sec-leave"]=true; svFoldMemo["lg-form"]=true; guideOpen("svc", '[data-key="sec-leave"]'); }},
    {id:"reco",  icon:"💳", text:'카드 추천 써 보기 ("PX 2만원")', done:S.usage.length>0 || !!S.guideReco,   // 한 번 눌러 보면 ✓ (기록까지 안 해도)
      go:()=>{ S.guideReco=true; save(); showTab("reco"); window.scrollTo(0,0); $("q").value="PX 2만원"; if(typeof syncClr==="function") syncClr(); run("PX 2만원", false); }},
    {id:"backup",icon:"💾", text:"기록 백업 한 번 하기",       done:!!S.lastBackup, go:()=>guideOpen("set", '[data-key="st-backup"]')},
  ].filter(s=>s.need!==false);
}

// 숨겼는데 아직 다 안 했으면 true → 💡 TIP 카드에 "👋 시작하기 다시 보기" 버튼 (alerts.js showTip)
function guideCanReopen(){ return !!S.guideHide && guideSteps().some(s=>!s.done); }
function guideReopen(){ S.guideHide=false; save(); showTab("svc"); renderSvcTab(); window.scrollTo(0,0); if(typeof updateTipButton==="function") updateTipButton(); }

function guideHtml(){
  if(S.guideHide) return "";
  const st=guideSteps(), n=st.filter(s=>s.done).length;
  if(n===st.length) return "";
  return `<section class="svsec guide"><div class="ddh"><b>처음 시작하기</b><span class="ddd sm">${n}/${st.length}</span></div>
    <div class="bar ddbar"><i style="width:${n/st.length*100}%"></i></div>
    <div class="glist">${st.map(s=>s.done
      ? `<div class="gstep done"><span class="gi">✓</span><span>${esc(s.text)}</span></div>`
      : `<button type="button" class="gstep" data-guide="${s.id}"><span class="gi" aria-hidden="true">○</span><span>${esc(s.text)}</span><span class="mgo" aria-hidden="true">›</span></button>`).join("")}</div>
    <div class="svbtns"><button type="button" class="ddx" id="guideHide">숨기기</button></div></section>`;
}
function bindGuide(){
  const st=guideSteps();
  document.querySelectorAll("[data-guide]").forEach(b=>b.onclick=()=>{ const s=st.find(x=>x.id===b.dataset.guide); if(s) s.go(); });
  if($("guideHide")) $("guideHide").onclick=()=>{ S.guideHide=true; save(); renderSvcTab(); if(typeof updateTipButton==="function") updateTipButton(); };   // 숨기면 💡 TIP 버튼에서 다시 볼 수 있게
}
