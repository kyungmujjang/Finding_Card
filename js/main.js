// 맞후임 — 시작
// 버튼 연결과 앱 시작. 이 파일은 항상 마지막에 불러와야 해요.

// 예시 버튼 (군 장병이 자주 쓰는 곳 위주: PX·편의점·커피·OTT·택시)
//   입대 전엔 PX에 갈 수 없어서(현역병 혜택) "PX 2만원"을 맨 뒤로 보내요 → 한 줄에 들어가는 만큼만 보여서 사실상 안 보여요
//   (2026-11 사용 후기 4). 입대일이 지나면 다시 맨 앞. 카드 추천 탭을 열 때마다 다시 그려요 (showTab)
const EXAMPLE_CHIPS = ["PX 2만원","CU 5천원","스벅 1만5천원","넷플릭스 13500원","택시 1만원","어제 편의점 4천원 현금으로 썼어"];
function renderExampleChips(){
  const info=typeof svcInfo==="function" ? svcInfo(today()) : null;
  const list = info && info.before ? [...EXAMPLE_CHIPS.filter(t=>!/^PX/.test(t)), ...EXAMPLE_CHIPS.filter(t=>/^PX/.test(t))] : EXAMPLE_CHIPS;
  const box=$("chips"); box.innerHTML="";
  list.forEach(t=>{
    const b=document.createElement("button"); b.type="button"; b.textContent=t; b.onclick=()=>{ $("q").value=t; syncClr(); hint(""); run(t,false); }; box.appendChild(b);
  });
  // 옆으로 밀리는 줄 대신 한 줄에 들어가는 만큼만 (2026-11 "한 화면에서 움직이는 게 없었으면", cards.js chipFit)
  chipFit(box);
}
renderExampleChips();
// 탭 5개 (2026-11, 이 순서대로 화면에 놓이고 스와이프도 이 순서예요):
//   svc(군 생활: D-day·퀘스트·휴가·전역 준비 — 맨 앞, 앱을 켜면 이 탭부터) · reco(카드 추천 + 이번 달 챙길 혜택)
//   · book(가계부 + 월급·적금) · dc(장병 할인업소) · set(설정·문의·앱 정보)
// 켤 때 보이는 탭은 index.html에서 정해요 (tab-svc만 hidden이 없고, t-svc가 aria-selected="true")
// 설정은 예전에 화면 맨 아래 접힌 칸이었는데, 탭마다 밑에 길게 붙어서 따로 뺐어요.
// 예전 "근처 가게" 탭(지도·위치)은 없앴어요. 할인업소 탭이 "외출 때 어디 갈까"를 맡아요.
// 예전 "이번 달 혜택" 탭은 카드 추천 탭의 상자로, "내 카드" 탭도 카드 추천 탭에 합쳤어요.
const TABS = ["svc","reco","book","dc","set"];
// fromHist: 뒤로가기(popstate)로 온 거면 true — 그때는 방문 기록을 다시 쓰지 않아요 (아래 "뒤로가기")
function showTab(n, fromHist){
  if(n==="cards" || n==="plan") n="reco";   // 예전 탭 이름으로 불러도 카드 추천 탭으로
  if(n==="near") n="dc";                     // 예전 근처 가게 → 할인업소
  if(n==="settings") n="set";                // 설정 탭
  if(typeof tipHide==="function") tipHide();   // 떠 있는 TIP 창은 탭을 바꾸면 닫아요 (alerts.js tipPlace)
  pagesClose();                                // 열려 있던 창(칸)은 닫고 탭을 바꿔요
  if(!fromHist) tabHistory(n);
  TABS.forEach(k=>{ $("tab-"+k).hidden = k!==n; $("t-"+k).setAttribute("aria-selected", String(k===n)); });
  if(n==="book") renderBook();
  if(n==="set") renderSettings();   // 안 보일 땐 안 그려서(book.js renderAll) 열 때 그려요
  if(n==="svc") renderSvcTab();
  if(n==="dc") renderDcTab();   // 할인업소 목록은 이 탭을 처음 열 때 불러와요 (discounts.js)
  if(n==="reco"){ renderExampleChips(); if(typeof recoTourMaybe==="function") recoTourMaybe(); }   // 카드 추천 탭 첫 안내 (recotour.js)
}
TABS.forEach(k=>{ $("t-"+k).onclick=()=>showTab(k); });

// ---------- 탭 사이 스와이프 ----------
// 화면을 왼쪽으로 밀면 다음 탭, 오른쪽으로 밀면 앞 탭으로 가요.
// 이런 곳에서 시작한 손가락은 스와이프로 안 봐요:
//   - 옆으로 스크롤되는 줄(예시 버튼·분야 칩·할인업소 분류), 입력칸, 카드 줄(왼쪽으로 밀면 "빼기" 버튼이 나와요)
//   - 처음 화면·창(dialog)이 열려 있을 때
// 위아래 스크롤과 헷갈리지 않게, 옆으로 60px 넘게 + 세로보다 2배 넘게 움직였을 때만 넘겨요.
//   - TIP 창(#tip): 옆·위로 밀면 TIP이 닫혀요(alerts.js). 예전엔 이것도 빼지 않아서 TIP을 밀어 닫으면 탭까지 같이 넘어갔어요 (2026-11 버그)
//   - 휴가 칠하기 중인 달력: 날짜를 누르다 손가락이 옆으로 조금 밀려도 탭이 넘어가 칠하기가 끊기지 않게
const SWIPE_SKIP = ".chips, input, select, textarea, .mcwrap, .swipe-no, dialog, #tip, #tab-book.lvmode .cal";
// 화면 양쪽 끝에서 시작한 손가락도 빼요: iOS는 왼쪽 끝에서 밀면 "뒤로 가기", 안드로이드는 양쪽 끝이 "뒤로" 제스처예요
const SWIPE_EDGE = 24;
let swipeAt=null;
// 지금 보이는 탭 칸과, dx 방향으로 갈 탭 (없으면 null)
const swipeTabs=dx=>{
  const cur0=TABS.find(k=>$("t-"+k).getAttribute("aria-selected")==="true");
  const shown=TABS.filter(k=>!$("t-"+k).hidden), cur=shown.indexOf(cur0);
  return {el:$("tab-"+cur0), next:shown[cur + (dx<0 ? 1 : -1)] || null};
};
document.querySelector("main").addEventListener("touchstart", e=>{
  const x0 = e.touches[0] ? e.touches[0].clientX : 0;
  if(e.touches.length!==1 || document.body.classList.contains("ob-open") || pageOpenNow() || e.target.closest(SWIPE_SKIP)
     || x0<SWIPE_EDGE || x0>window.innerWidth-SWIPE_EDGE) { swipeAt=null; return; }
  swipeAt={x:e.touches[0].clientX, y:e.touches[0].clientY, t:Date.now(), side:false};
}, {passive:true});
// 미는 동안 지금 탭 칸이 손가락을 따라와요. 옆으로 12px 넘게 + 세로보다 1.5배 넘게 움직였을 때부터(그 전엔 위아래 스크롤)
document.querySelector("main").addEventListener("touchmove", e=>{
  if(!swipeAt || e.touches.length!==1) return;
  const dx=e.touches[0].clientX-swipeAt.x, dy=e.touches[0].clientY-swipeAt.y;
  if(!swipeAt.side){ if(Math.abs(dy)>12 && Math.abs(dy)>Math.abs(dx)){ swipeAt=null; return; }   // 위아래 스크롤이면 그만
    if(Math.abs(dx)>12 && Math.abs(dx)>Math.abs(dy)*1.5) swipeAt.side=true; else return; }
  const {el, next}=swipeTabs(dx); swipeFollow(el, dx, !!next);
}, {passive:true});
document.querySelector("main").addEventListener("touchcancel", ()=>{ if(swipeAt && swipeAt.side) swipeSettle(swipeTabs(0).el); swipeAt=null; }, {passive:true});
document.querySelector("main").addEventListener("touchend", e=>{
  if(!swipeAt) return;
  const t=e.changedTouches[0], dx=t.clientX-swipeAt.x, dy=t.clientY-swipeAt.y, dt=Date.now()-swipeAt.t, side=swipeAt.side;
  swipeAt=null;
  const {el, next}=swipeTabs(dx);
  // 넘기는 조건: 손가락을 따라 옆으로 밀었으면(side) 60px만 넘으면 천천히 밀어도 넘겨요. 아니면 예전처럼 빠르게 휙(0.8초 안)
  const go = next && Math.abs(dx)>=60 && (side || (Math.abs(dx)>=Math.abs(dy)*2 && dt<=800));
  if(!go){ if(side) swipeSettle(el); return; }
  if(el){ el.style.transition=""; el.style.transform=""; }
  showTab(next);
  swipeEnter($("tab-"+next), dx<0 ? 1 : -1);
  $("t-"+next).scrollIntoView({block:"nearest", inline:"nearest"});   // 탭 줄이 넘칠 때 고른 탭이 보이게
}, {passive:true});
// ---------- 칸을 새 창(화면 전체)으로 열기 + 뒤로가기 (2026-11 사용자 의견 "접이식 상자가 너무 많아요, 새 창 + 뒤로가기") ----------
// 군 생활·가계부의 칸(퀘스트·휴가·월급…), 설정 탭의 줄, "이번 달 챙길 혜택"은 예전엔 그 자리에서 아래로 펼쳐졌어요.
// 펼친 칸이 여러 개면 화면이 길어지고 어디까지가 어느 칸인지 헷갈려서, 이제는 누르면 화면 전체를 덮는 창으로 열려요.
//   - 만드는 법: <details>는 그대로 두고, 열렸을 때만 css가 화면 전체에 고정해요(css "새 창"). 그래서 칸 코드·
//     다시 그리기(renderParts의 펼침 기억)·guideOpen은 고칠 게 없어요. 창 맨 위 줄(summary)이 "‹ 뒤로" 줄이에요
//   - 창 안의 작은 접는 줄(진급 일정 보기·더 보기 등)은 그대로 접혀요. 창 안에 창은 없어요
//   - 뒤로가기: 창을 열 때 방문 기록(history)에 한 칸 쌓아서, 안드로이드 뒤로 버튼·브라우저 뒤로·아이폰 왼쪽 끝에서 밀기로 닫혀요
//     탭도 같아요: 군 생활이 아닌 탭에서 뒤로가기를 누르면 군 생활 탭으로 돌아오고, 군 생활 탭에서 누르면 앱이 닫혀요(안드로이드)
const PAGE_SEL = "details.svfold, details.bbfold, details.rsfold, details.mcpage";   // rsfold: 카드 추천 결과의 "자세히"·"나눠 내기" (ui.js), mcpage: 내 카드 한 장 (cards.js)
const curTab = () => TABS.find(k=>$("t-"+k).getAttribute("aria-selected")==="true") || "svc";
const pageKey = d => d.dataset.key || "page";
// 보이는 탭 안에 열린 창 (숨은 탭 안의 열린 칸은 화면에 안 보여서 빼요)
function pageOpenNow(){ return [...document.querySelectorAll(PAGE_SEL)].find(d=>d.open && !d.closest("[hidden]")); }
function pageSync(){ document.documentElement.classList.toggle("pageopen", !!pageOpenNow()); }
// 창을 모두 닫기 (탭을 바꿀 때). 방문 기록의 "창" 칸은 지금 칸으로 바꿔 써서, 닫힐 때 뒤로가기가 한 번 더 일어나지 않게 해요
function pagesClose(){
  const st=history.state||{};
  if(st.page) history.replaceState({tab:st.tab}, "");
  document.querySelectorAll(PAGE_SEL).forEach(d=>{ if(d.open) d.open=false; });
  pageSync();
}
// 탭 방문 기록: 군 생활 → 다른 탭이면 한 칸 쌓고, 다른 탭끼리는 바꿔 쓰고, 군 생활로 돌아오면 쌓았던 칸을 빼요
function tabHistory(n){
  const st=history.state||{};
  if(n==="svc"){ if(st.tab && st.tab!=="svc") history.back(); return; }
  if(st.tab && st.tab!=="svc") history.replaceState({tab:n}, ""); else history.pushState({tab:n}, "");
}
// 칸이 열리고 닫힐 때 (toggle은 거품처럼 올라오지 않아서 capture로 받아요). 다시 그리면서 같은 칸이 열린 건 기록을 안 쌓아요
document.addEventListener("toggle", e=>{
  const d=e.target; if(!d.matches || !d.matches(PAGE_SEL)) return;
  pageSync();
  const st=history.state||{}, key=pageKey(d);
  if(d.open){ if(st.page!==key && !d.closest("[hidden]")){ history.pushState({tab:curTab(), page:key}, ""); d.scrollTop=0; } }
  else if(st.page===key) history.back();   // 맨 위 "‹" 줄을 눌러 닫았으면 쌓아 둔 기록도 빼요
}, true);
// 뒤로가기 (안드로이드 뒤로 버튼·브라우저 뒤로·아래 왼쪽 끝 밀기)
window.addEventListener("popstate", e=>{
  const st=e.state||{};
  document.querySelectorAll(PAGE_SEL).forEach(d=>{ if(d.open && pageKey(d)!==st.page) d.open=false; });
  pageSync();
  const t=st.tab||"svc"; if(t!==curTab()) showTab(t, true);
});
// 키보드 Esc로도 창 닫기 (컴퓨터에서 볼 때)
document.addEventListener("keydown", e=>{ if(e.key==="Escape" && pageOpenNow() && !document.querySelector("dialog[open]")) history.back(); });
// 아이폰: 창이 열려 있을 때 화면 왼쪽 끝에서 오른쪽으로 밀면 닫기 (앱에선 시스템 "뒤로" 제스처가 없어서 직접 만들어요)
//   미는 동안 창이 손가락을 따라 오른쪽으로 밀리고(아이폰 뒤로 가기처럼), 70px 넘게 밀고 놓으면 오른쪽으로 빠지며 닫혀요.
//   덜 밀었으면 제자리로 (2026-11 사용자 의견 "스와이프할 때 화면 같이 밀리는 효과", util.js swipeFollow·swipeSettle)
let pageSwipe=null;
const openPageEl=()=>[...document.querySelectorAll(PAGE_SEL)].reverse().find(d=>d.open && !d.closest("[hidden]"));
document.addEventListener("touchstart", e=>{
  const t=e.touches[0]; pageSwipe = (e.touches.length===1 && pageOpenNow() && t.clientX<32) ? {x:t.clientX, y:t.clientY, el:openPageEl(), side:false} : null;
}, {passive:true});
document.addEventListener("touchmove", e=>{
  if(!pageSwipe || !pageSwipe.el) return; const t=e.touches[0], dx=t.clientX-pageSwipe.x, dy=t.clientY-pageSwipe.y;
  if(!pageSwipe.side){ if(Math.abs(dy)>12 && Math.abs(dy)>Math.abs(dx)){ pageSwipe=null; return; } if(dx>12) pageSwipe.side=true; else return; }
  swipeFollow(pageSwipe.el, Math.max(0,dx), true);
}, {passive:true});
document.addEventListener("touchend", e=>{
  if(!pageSwipe) return; const t=e.changedTouches[0], dx=t.clientX-pageSwipe.x, dy=t.clientY-pageSwipe.y, el=pageSwipe.el, side=pageSwipe.side; pageSwipe=null;
  if(dx>70 && Math.abs(dy)<dx){
    if(el && !SWIPE_CALM){ el.style.transition="transform .18s ease-in"; el.style.transform="translateX(100%)";
      setTimeout(()=>{ history.back(); setTimeout(()=>{ el.style.transition=""; el.style.transform=""; }, 30); }, 180); }
    else history.back();
  } else if(side) swipeSettle(el);
}, {passive:true});

// 앱을 켜 둔 채(뒤에 둔 채) 날짜가 바뀌면 다시 볼 때 맨 위 날짜·D-day·혜택을 오늘 기준으로 다시 그려요.
//   예전엔 앱을 며칠 켜 두면 맨 위가 "7월 18일"인 채로 남았어요 (2026-11 사용 후기). 오늘은 today()가 늘 새로 계산해서, 그리기만 다시 하면 돼요
let shownDay = iso(today());
document.addEventListener("visibilitychange", ()=>{
  if(document.visibilityState!=="visible") return;
  const t=iso(today()); if(t===shownDay) return;
  shownDay=t; renderAll(); if(typeof renderSvcTab==="function" && !$("tab-svc").hidden) renderSvcTab();
});

$("mprev").onclick=()=>shiftMonth(-1);
$("mnext").onclick=()=>shiftMonth(1);
$("mlabel").onclick=monthPickOpen;   // 년·월을 누르면 달 고르기 바텀시트 (book.js)
$("addEntry").onclick=()=>openEntry(null);
if(typeof bindSmsBox==="function") bindSmsBox();   // 📋 결제 문자로 기록 (sms.js)
$("guideShow").onclick=()=>{ S.guideHide=false; save(); renderSvcTab(); showTab("svc"); window.scrollTo(0,0); };   // 설정 → 앱 정보 (guide.js)
$("legalBtn").onclick=()=>openOnboard("docs");   // 설정의 약관 보기
$("testDate").onchange=e=>{ S.testDate=e.target.value; checkRollover(); changed(); };   // 달이 바뀌면 "새 달 실적 확인" 상자도 바로 (예전엔 앱을 다시 열어야 떴어요) · 설정 탭 "개발·테스트용"
// 폰 기본 확인 창(confirm)은 브라우저가 그려서 화면 말투 바꾸기(tone.js)가 안 닿아요 → 글을 미리 앱 말투로 바꿔서 띄워요 (2026-11 말투 점검)
const toneSay = t => typeof toneText==="function" && typeof toneMode==="function" ? toneText(t, toneMode()) : t;
$("reset").onclick=()=>{ if(confirm(toneSay("결제 기록을 모두 지울까요? 한도와 실적 계산이 처음으로 돌아가요."))){ S.usage=[]; S.baseMonth=null; save(); renderAll(); renderResult(null);} };

// ---------- 바깥 링크 (전화·지도·안내 페이지) ----------
// data-ext가 붙은 링크는 앱 바깥(전화 앱·카카오맵·브라우저)으로 열어야 해요.
// 웹에서는 그냥 링크 그대로 동작하고, 앱(Capacitor)으로 감쌌을 때만 가로채요.
//   - https 링크: @capacitor/browser 플러그인이 있으면 앱 위에 뜨는 브라우저로, 없으면 시스템 브라우저(window.open)로
//   - tel: 링크: 전화 앱이 열리게 주소를 직접 바꿔요
// 그냥 두면 앱 화면 자체가 그 사이트로 바뀌어서, 돌아올 방법이 없어질 수 있어요.
// 앱 바깥으로 열기 (다른 파일도 써요: discounts.js의 지도 앱 열기)
//   웹: https는 새 탭, tel:·nmap: 같은 앱 주소는 그대로 이동 (폰이 알아서 그 앱을 열어요)
function openExternal(url){
  const https=/^https?:/i.test(url);
  if(typeof isNativeApp==="function" && isNativeApp()){   // 한 파일 버전(bundle.py)에는 boot.js가 없어요
    const B=window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Browser;
    if(https && B && B.open) B.open({url});
    else if(https) window.open(url, "_system");
    else location.href=url;
    return;
  }
  if(https) window.open(url, "_blank", "noopener"); else location.href=url;
}
document.addEventListener("click", e=>{
  const a=e.target.closest("a[data-ext]");
  if(!a || typeof isNativeApp!=="function" || !isNativeApp()) return;   // 웹에서는 링크 그대로 둬요
  e.preventDefault();
  openExternal(a.getAttribute("href"));
});

fixIds();
checkRollover();
recalcAll(); save();
renderAll();
// 약관 동의 전이면(처음 쓰는 사람, 또는 약관이 바뀐 뒤) 처음 화면을 띄워요
if(obNeeded()) openOnboard(obResume());   // 처음 쓰는 사람만 (onboard.js obNeeded, 2026-11 동의 화면 없앰)
if(typeof payNotiInit==="function") payNotiInit();   // 📲 결제 알림 받은 함: 앱이 모아 둔 알림·?sms= 주소 (sms.js)
connectDb();
