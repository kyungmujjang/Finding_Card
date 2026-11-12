/* =====================================================================
 * 맞후임 — 카드 추천 탭 첫 안내 (recotour.js, 2026-11)
 * ---------------------------------------------------------------------
 * 사용 후기 4(입대 1주 전 사용자)에서 나온 문제: 처음 시작하기의 "카드 추천 써 보기 (PX 2만원)"를 누르면
 * 입대 전이라 "혜택 없음"이 첫 경험이었어요. 사용자 의견: "처음 화면처럼 넘기면서, 혜택이 나오는 화면을 순서대로
 * 보여 주자. 카드 추천 탭에 처음 들어가면 화면을 가득 채우고, 아래 [다음]으로 넘기면서 설명".
 *
 *   ① 어디서 얼마 쓰는지 쳐요        (입력 칸 모양 + 예시)
 *   ② 가장 이득인 카드 한 장          (예시를 지금 내 카드로 실제 계산한 카드 그림)
 *   ③ 스티커를 누르면 조건이 나와요  (그 예시 결과에 경고 스티커가 있을 때만)
 *   ④ 결제했으면 눌러요              (결제 버튼 모양) → [예시로 해 보기](입대 전 예시면 빼요)·[시작하기]
 *   한 쪽에 두 칸씩 담아서 보통 2쪽이에요 (사용자 의견 "설명 사진을 한 페이지에 두 개 정도씩")
 *
 * - 예시는 지어내지 않아요: 후보(TOUR_EXAMPLES)를 지금 가진 카드로 recommend()해서 혜택이 나오는 첫 번째를 써요.
 *   입대 전이라 하나도 안 나오면 입대일 기준으로 다시 계산해서 "입대하면 (11/18부터)"라고 같이 적어요.
 *   그래도 없으면 카드 그림 대신 "지금은 받는 혜택이 없어요"라고만 해요.
 * - 처음 한 번만 저절로 떠요(S.recoTourSeen). 이미 결제 기록이 있는 사람(앱을 써 본 사람)에겐 안 띄워요.
 *   👋 처음 시작하기의 "카드 추천 써 보기"를 누르면 다시 볼 수 있어요 (guide.js).
 * - 옆으로 밀어도 넘어가요(처음 화면과 같은 손맛). 화면 모양은 처음 화면(.onboard·.ob-*)을 그대로 써요.
 * ===================================================================== */

const TOUR_EXAMPLES = ["PX 2만원","CU 5천원","스벅 1만5천원","편의점 5천원","넷플릭스 13500원","택시 1만원"];
const RT = { i:0, ex:null };

// 혜택이 나오는 예시 하나 찾기: {q, res, when(입대 전이면 입대일 Date)} 또는 null
function tourExample(){
  if(typeof recommend!=="function") return null;
  for(const q of TOUR_EXAMPLES){ const r=recommend(q); if(r && r.top>0) return {q, res:r, when:null}; }
  const info=typeof svcInfo==="function" ? svcInfo(today()) : null;
  if(info && info.before){
    for(const q of TOUR_EXAMPLES){ const r=recommend(q, {date:info.start}); if(r && r.top>0) return {q, res:r, when:info.start}; }
  }
  return null;
}
// 처음 한 번: 처음 화면을 끝냈고, 기록이 없고, 아직 안 본 사람
//   카드 추천 탭에 이미 할 일이 있으면(결제 문자 주소 ?sms=로 들어와 미리 보기가 떠 있거나, 입력 칸에 글이 있으면) 안 띄워요.
//   그래서 탭을 연 뒤 잠깐 기다렸다가 봐요 (결제 알림 미리 보기가 그 사이에 그려져요)
function recoTourMaybe(){
  if(S.recoTourSeen || (S.usage||[]).length) return;
  setTimeout(()=>{
    if(S.recoTourSeen || document.body.classList.contains("ob-open") || !tabShown("reco")) return;
    if($("result").innerHTML.trim() || $("q").value.trim()) return;
    recoTourOpen();
  }, 250);
}
function recoTourOpen(){
  RT.i=0; RT.ex=tourExample();
  $("rtour").hidden=false; document.body.classList.add("ob-open");
  rtRender();
}
function recoTourClose(tryIt){
  S.recoTourSeen=true; S.guideReco=true; save();
  $("rtour").hidden=true; document.body.classList.remove("ob-open");
  if(typeof renderSvcTab==="function" && tabShown("svc")) renderSvcTab();   // 처음 시작하기 ✓
  if(tryIt && RT.ex){
    showTab("reco"); window.scrollTo(0,0);
    const t=RT.ex.when ? `${RT.ex.when.getMonth()+1}월 ${RT.ex.when.getDate()}일 ${RT.ex.q}` : RT.ex.q;
    $("q").value=t; if(typeof syncClr==="function") syncClr(); run(t, false);
  }
}
// 예시 결과의 카드 그림 (ui.js renderResult의 카드 상자와 같은 모양, 버튼 없이)
function rtSlab(res){
  const w=res.rank[0], c=w.card;
  const names=w.combo.map(x=>`${String(x.b.merch).replace(/\s*\(.*?\)/g,"").trim()} ${benefitSizeText(x.b)}${typeof capNote==="function"?capNote(x):""} ${x.b.typ}`).join(" + ");
  return `<div class="slab" style="background:${c.color};color:${c.ink}"><div class="meta">${esc(c.issuer||"")}${c.kind?` · ${esc(c.kind)}`:""}</div><div class="name">${esc(c.short)}</div><div class="amt">${won(res.top)}<small>원 아껴요</small></div><div class="what">${esc(names)}</div></div>`;
}
// 설명 칸(사진 한 장 + 제목)을 만들고 한 쪽에 두 개씩 담아요 (2026-11 사용자 의견 "설명 사진을 한 페이지에 두 개 정도씩").
//   칸: 입력 칸 · 카드 그림 · 스티커(그 예시 결과에 있을 때만) · 결제 버튼 → 보통 2쪽 (스티커가 없으면 2쪽째는 결제 칸 하나)
function rtSections(){
  const ex=RT.ex, secs=[];
  const whenTxt = ex && ex.when ? `입대하면 (${ex.when.getMonth()+1}/${ex.when.getDate()}부터) ` : "";
  const sec=(n, title, sub, body)=>`<section class="rt-sec"><h3><span class="rt-n">${n}</span>${title}</h3>${sub?`<p class="ob-sub">${sub}</p>`:""}${body}</section>`;
  secs.push(t=>sec(t, "어디서 얼마 쓰는지 쳐 주세요", (typeof voiceOk==="function" && voiceOk()) ? "말로 해도 돼요 · 입력 칸 안 🎤" : "말로 해도 돼요 · 키보드의 🎤", `<div class="rt-input">${esc(ex ? ex.q : "스벅 1만5천원")}</div>`));
  secs.push(t=>ex ? sec(t, "가장 이득인 카드 한 장을 골라 드려요", `${esc(whenTxt)}${esc(ex.res.label)} ${won(ex.res.amount)}원`, rtSlab(ex.res))
    : sec(t, "가장 이득인 카드 한 장을 골라 드려요", "지금 가진 카드로는 받는 혜택이 없어요. 지난달 실적을 넣으면 열려요.", ""));
  const al = ex && typeof resultAlerts==="function" ? resultAlerts(ex.res) : null;
  if(al && al.warn) secs.push(t=>sec(t, "스티커를 누르면 조건이 나와요", "한도·실적처럼 결제 전에 알아 둘 것", `<div class="wtags">${warnTag(esc(al.warnTag||"주의"), esc(al.warn))}</div>`));
  // 결제 버튼 모양: 진짜 결제 버튼처럼 <button>이라 말투가 사용자 말(반말)로 바뀌어요 (tone.js TONE_USER). 눌러도 아무 일 없어요
  secs.push(t=>sec(t, "결제했으면 눌러 주세요", "가계부에 기록되고 한도·실적도 같이 계산돼요",
    `<button type="button" class="pay rt-mock" tabindex="-1" aria-hidden="true">${esc(ex ? ex.res.rank[0].card.short : "카드")} 카드로 결제했어요</button>`));
  return secs.map((f,k)=>f(k+1));
}
function rtPages(){
  const secs=rtSections(), pages=[];
  for(let k=0;k<secs.length;k+=2) pages.push(secs.slice(k,k+2).join(""));
  return pages;
}
function rtRender(){
  const el=$("rtour"), pages=rtPages(), n=pages.length, i=Math.min(RT.i, n-1), last=i===n-1;
  // [예시로 해 보기]는 오늘 날짜 예시일 때만. 입대 전("입대하면 11/18부터") 예시를 해 보면 입력 칸에 "11월 18일 PX 2만원"이 들어가서
  //   결제 버튼까지 누르면 앞날짜 기록이 남아요 → 입대 전엔 [시작하기]만 (2026-11 사용자 결정)
  const tryOk=!!(RT.ex && !RT.ex.when);
  el.innerHTML=`<div class="ob-in">
    <div class="ob-top">${i>0?`<button type="button" class="ob-back" id="rt-back" aria-label="뒤로">‹</button>`:"<span></span>"}
      <div class="ob-dots" aria-label="${i+1}/${n}">${pages.map((_,k)=>`<span class="${k<=i?"on":""}"></span>`).join("")}</div>
      <button type="button" class="ob-skip" id="rt-skip">건너뛰기</button></div>
    <div class="rt-page">${pages[i]}</div>
    <div class="ob-actions">${last
      ? `${tryOk?`<button type="button" class="ob-main" id="rt-try">예시로 해 보기</button>`:""}<button type="button" class="${tryOk?"ob-main ghost":"ob-main"}" id="rt-close">시작하기</button>`
      : `<button type="button" class="ob-main" id="rt-next">다음</button>`}</div></div>`;
  // 쪽을 넘길 때 새 쪽이 옆에서 들어와요 (다음은 오른쪽에서, 앞은 왼쪽에서, util.js swipeEnter)
  const go=k=>{ const to=Math.max(0, Math.min(n-1, k)); if(to===RT.i) return; const dir=to>RT.i?1:-1; RT.i=to; rtRender(); swipeEnter(el.querySelector(".rt-page"), dir); };
  if($("rt-back")) $("rt-back").onclick=()=>go(i-1);
  if($("rt-next")) $("rt-next").onclick=()=>go(i+1);
  $("rt-skip").onclick=()=>recoTourClose(false);
  if($("rt-try")) $("rt-try").onclick=()=>recoTourClose(true);
  if($("rt-close")) $("rt-close").onclick=()=>recoTourClose(false);
  // 옆으로 밀어서 넘기기 (왼쪽으로 밀면 다음, 오른쪽이면 앞). 미는 동안 쪽이 손가락을 따라와요 (2026-11 사용자 의견)
  //   첫 쪽에서 오른쪽·마지막 쪽에서 왼쪽은 고무줄처럼 조금만 움직이고 돌아와요
  let x0=null, y0=0, side=false;
  const pg=()=>el.querySelector(".rt-page");
  el.ontouchstart=e=>{ x0=e.touches.length===1 ? e.touches[0].clientX : null; y0=x0==null?0:e.touches[0].clientY; side=false; };
  el.ontouchmove=e=>{ if(x0==null) return; const dx=e.touches[0].clientX-x0, dy=e.touches[0].clientY-y0;
    if(!side){ if(Math.abs(dy)>12 && Math.abs(dy)>Math.abs(dx)){ x0=null; return; } if(Math.abs(dx)>12 && Math.abs(dx)>Math.abs(dy)*1.5) side=true; else return; }
    swipeFollow(pg(), dx, dx<0 ? !last : i>0); };
  el.ontouchend=e=>{ if(x0==null) return; const dx=e.changedTouches[0].clientX-x0; x0=null;
    const can = dx<0 ? !last : i>0;
    if(Math.abs(dx)<50 || !can){ if(side) swipeSettle(pg()); return; }
    go(dx<0 ? i+1 : i-1); };
}
