// 맞후임 — 시작
// 버튼 연결과 앱 시작. 이 파일은 항상 마지막에 불러와야 해요.

// 예시 버튼 (군 장병이 자주 쓰는 곳 위주: PX·편의점·커피·OTT·택시)
["PX 2만원","CU 5천원","스벅 1만5천원","넷플릭스 13500원","택시 1만원","어제 편의점 4천원 현금으로 썼어"].forEach(t=>{
  const b=document.createElement("button"); b.type="button"; b.textContent=t; b.onclick=()=>{ $("q").value=t; syncClr(); hint(""); run(t,false); }; $("chips").appendChild(b);
});
// 탭 5개 (2026-11, 이 순서대로 화면에 놓이고 스와이프도 이 순서예요):
//   svc(군 생활: D-day·퀘스트·휴가·전역 준비 — 맨 앞, 앱을 켜면 이 탭부터) · reco(카드 추천 + 이번 달 챙길 혜택)
//   · book(가계부 + 월급·적금) · dc(장병 할인업소) · set(설정·백업·앱 정보)
// 켤 때 보이는 탭은 index.html에서 정해요 (tab-svc만 hidden이 없고, t-svc가 aria-selected="true")
// 설정은 예전에 화면 맨 아래 접힌 칸이었는데, 탭마다 밑에 길게 붙어서 따로 뺐어요.
// 예전 "근처 가게" 탭(지도·위치)은 없앴어요. 할인업소 탭이 "외출 때 어디 갈까"를 맡아요.
// 예전 "이번 달 혜택" 탭은 카드 추천 탭의 상자로, "내 카드" 탭도 카드 추천 탭에 합쳤어요.
const TABS = ["svc","reco","book","dc","set"];
function showTab(n){
  if(n==="cards" || n==="plan") n="reco";   // 예전 탭 이름으로 불러도 카드 추천 탭으로
  if(n==="near") n="dc";                     // 예전 근처 가게 → 할인업소
  if(n==="settings") n="set";                // 설정 탭
  if(typeof tipHide==="function") tipHide();   // 떠 있는 TIP 창은 탭을 바꾸면 닫아요 (alerts.js tipPlace)
  TABS.forEach(k=>{ $("tab-"+k).hidden = k!==n; $("t-"+k).setAttribute("aria-selected", String(k===n)); });
  if(n==="book") renderBook();
  if(n==="set") renderSettings();   // 안 보일 땐 안 그려서(book.js renderAll) 열 때 그려요
  if(n==="svc") renderSvcTab();
  if(n==="dc") renderDcTab();   // 할인업소 목록은 이 탭을 처음 열 때 불러와요 (discounts.js)
}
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
  if(e.touches.length!==1 || document.body.classList.contains("ob-open") || e.target.closest(SWIPE_SKIP)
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
