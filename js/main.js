// 맞후임 — 시작
// 버튼 연결과 앱 시작. 이 파일은 항상 마지막에 불러와야 해요.

// 예시 버튼 (군 장병이 자주 쓰는 곳 위주: PX·편의점·커피·OTT·택시)
["PX 2만원","CU 5천원","스벅 1만5천원","넷플릭스 13500원","택시 1만원","어제 편의점 4천원 현금으로 썼어"].forEach(t=>{
  const b=document.createElement("button"); b.type="button"; b.textContent=t; b.onclick=()=>{ $("q").value=t; syncClr(); hint(""); run(t,false); }; $("chips").appendChild(b);
});
// 옆으로 밀리는 줄 대신 한 줄에 들어가는 만큼만 (2026-11 "한 화면에서 움직이는 게 없었으면", cards.js chipFit)
chipFit($("chips"));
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
  if(n==="reco") recoFit();
}
// 카드 추천 탭 높이를 "지금 실제로 보이는 화면"에 맞추기 (2026-11 "왜 아래로 스크롤해야 입력 칸이 보여요?", 아이패드 사파리)
//   예전엔 css로 "화면 높이(100svh) − 118px"를 썼어요. 그런데
//   ① 위쪽 앱 이름 줄 + 탭 줄 높이를 118px로 어림잡았는데, 아이패드처럼 글자가 크게 보이면 그보다 높았고
//   ② 아이패드 사파리는 아래 도구 막대(뒤로·앞으로 줄)가 화면 위에 덮여서, 100svh가 실제로 보이는 높이보다 컸어요
//   그래서 입력 칸이 화면 아래 밖으로 밀려 스크롤해야 보였어요. 이제 JS가 탭이 실제로 시작하는 곳(top)과
//   실제로 보이는 높이(innerHeight: 도구 막대를 뺀 높이)를 재서 그만큼만 늘려요. css 값은 JS가 못 돌 때 예비로 남겨 둬요
function recoFit(){
  const t=$("tab-reco"); if(!t || t.hidden) return;
  const top=t.getBoundingClientRect().top + window.scrollY;
  const pad=parseFloat(getComputedStyle(document.querySelector("main")).paddingBottom)||0;
  // 보이는 높이: innerHeight와 visualViewport(실제로 보이는 부분) 중 작은 것. 키보드가 떠 있을 땐 안 재요(줄었다 다시 늘어서)
  const vv=window.visualViewport, kb=document.activeElement && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName);
  const h=Math.min(window.innerHeight, vv && !kb ? vv.height : Infinity);
  t.style.minHeight=Math.max(0, Math.floor(h - top - pad))+"px";
}
// 화면 크기가 바뀔 때(가로·세로 돌리기, 아이패드 화면 나누기, 주소창 크기) 다시 맞춰요. 스크롤 중엔 안 불러요(끝난 뒤 한 번)
let recoFitT=null;
window.addEventListener("resize", ()=>{ clearTimeout(recoFitT); recoFitT=setTimeout(recoFit, 120); });
if(document.fonts && document.fonts.ready) document.fonts.ready.then(()=>recoFit());   // 글꼴이 늦게 와서 위 줄 높이가 바뀌면
TABS.forEach(k=>{ $("t-"+k).onclick=()=>showTab(k); });

// ---------- 탭 사이 스와이프 ----------
// 화면을 왼쪽으로 밀면 다음 탭, 오른쪽으로 밀면 앞 탭으로 가요.
// 이런 곳에서 시작한 손가락은 스와이프로 안 봐요:
//   - 옆으로 스크롤되는 줄(예시 버튼·분야 칩·할인업소 분류), 입력칸, 카드 줄(왼쪽으로 밀면 "빼기" 버튼이 나와요)
//   - 처음 화면·창(dialog)이 열려 있을 때
// 위아래 스크롤과 헷갈리지 않게, 옆으로 60px 넘게 + 세로보다 2배 넘게 움직였을 때만 넘겨요.
const SWIPE_SKIP = ".chips, input, select, textarea, .mcwrap, .swipe-no, dialog";
// 화면 양쪽 끝에서 시작한 손가락도 빼요: iOS는 왼쪽 끝에서 밀면 "뒤로 가기", 안드로이드는 양쪽 끝이 "뒤로" 제스처예요
const SWIPE_EDGE = 24;
let swipeAt=null;
document.querySelector("main").addEventListener("touchstart", e=>{
  const x0 = e.touches[0] ? e.touches[0].clientX : 0;
  if(e.touches.length!==1 || document.body.classList.contains("ob-open") || pageOpenNow() || e.target.closest(SWIPE_SKIP)
     || x0<SWIPE_EDGE || x0>window.innerWidth-SWIPE_EDGE) { swipeAt=null; return; }
  swipeAt={x:e.touches[0].clientX, y:e.touches[0].clientY, t:Date.now()};
}, {passive:true});
document.querySelector("main").addEventListener("touchend", e=>{
  if(!swipeAt) return;
  const t=e.changedTouches[0], dx=t.clientX-swipeAt.x, dy=t.clientY-swipeAt.y, dt=Date.now()-swipeAt.t;
  swipeAt=null;
  if(Math.abs(dx)<60 || Math.abs(dx)<Math.abs(dy)*2 || dt>800) return;
  const cur0=TABS.find(k=>$("t-"+k).getAttribute("aria-selected")==="true");
  const shown=TABS.filter(k=>!$("t-"+k).hidden), cur=shown.indexOf(cur0);
  const next=shown[cur + (dx<0 ? 1 : -1)];
  if(!next) return;
  showTab(next);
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
let pageSwipe=null;
document.addEventListener("touchstart", e=>{
  const t=e.touches[0]; pageSwipe = (e.touches.length===1 && pageOpenNow() && t.clientX<32) ? {x:t.clientX, y:t.clientY} : null;
}, {passive:true});
document.addEventListener("touchend", e=>{
  if(!pageSwipe) return; const t=e.changedTouches[0], dx=t.clientX-pageSwipe.x, dy=t.clientY-pageSwipe.y; pageSwipe=null;
  if(dx>70 && Math.abs(dy)<dx) history.back();
}, {passive:true});

$("mprev").onclick=()=>shiftMonth(-1);
$("mnext").onclick=()=>shiftMonth(1);
$("addEntry").onclick=()=>openEntry(null);
if(typeof bindSmsBox==="function") bindSmsBox();   // 📋 결제 문자로 기록 (sms.js)
$("guideShow").onclick=()=>{ S.guideHide=false; save(); renderSvcTab(); showTab("svc"); window.scrollTo(0,0); };   // 설정 → 앱 정보 (guide.js)
$("legalBtn").onclick=()=>openOnboard("docs");   // 설정의 약관 보기
$("testDate").onchange=e=>{ S.testDate=e.target.value; checkRollover(); changed(); };   // 달이 바뀌면 "새 달 실적 확인" 상자도 바로 (예전엔 앱을 다시 열어야 떴어요) · 설정 탭 "개발·테스트용"
$("reset").onclick=()=>{ if(confirm("결제 기록을 모두 지울까요? 한도와 실적 계산이 처음으로 돌아가요.")){ S.usage=[]; S.baseMonth=null; save(); renderAll(); renderResult(null);} };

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
if(obNeeded()) openOnboard();   // 처음 쓰는 사람만 (onboard.js obNeeded, 2026-11 동의 화면 없앰)
if(typeof payNotiInit==="function") payNotiInit();   // 📲 결제 알림 받은 함: 앱이 모아 둔 알림·?sms= 주소 (sms.js)
connectDb();
