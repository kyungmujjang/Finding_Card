// 맞후임 — 공용 도구
// 여러 파일에서 같이 쓰는 작은 함수들이에요.

const SPECIAL = ["10-01","06-06"];
const NOT_CALC = new Set(["가격고정","무료제공","멤버십","수수료면제"]);
// 가격고정 중에서 고정가(fixed)가 적힌 줄은 calc.js가 "결제 금액 − 고정가"로 계산해요 (2026-11).
//   NOT_CALC에는 그대로 둬요 — 혜택 크기 비교(cards.js)·이번 달 챙길 혜택(plan.js)에선 fixed가 할인액이 아니라서요
const isPriceFixed = b => b.typ==="가격고정" && b.fixed>0;
// 안내 문장의 첫 문장만. "1.1%"처럼 숫자 사이 점에서 자르면 "수수료 1"로 잘려서(2026-11), 숫자 앞의 점은 안 잘라요
const firstSentence = t => String(t||"").split(/\.(?!\d)/)[0].trim();
// 천 단위 쉼표 (1234567 → "1,234,567"). 예전엔 toLocaleString("ko-KR")을 썼는데, 폰에서 한 번에 수천 번 불리면 느려서
//   (2026-11 성능 점검: 기록할 때 가장 오래 걸린 함수) 같은 결과를 내는 정규식으로 바꿨어요
const won = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
const man = n => n>=10000 ? (n/10000).toFixed(n%10000?1:0).replace(/\.0$/,"")+"만원" : won(n)+"원";
// 할인율 표시: 0.017 → "1.7%", 0.2 → "20%" (반올림해서 1.7%가 2%로 보이지 않게)
const pct = r => +(r*100).toFixed(1)+"%";
const norm = s => String(s||"").toLowerCase().replace(/\s+/g,"");
const iso = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const $=id=>document.getElementById(id);  // $("q") = 화면에서 id가 q인 요소 찾기

// ---------- 경고 스티커 (2026-11) ----------
// 경고·"확인 필요"는 화면에 작은 스티커(⚠ 확인 필요)만 보이고, 누르면 아래에 자세한 내용이 펼쳐져요.
// 긴 경고 문장이 화면 곳곳에 깔려서 복잡해 보인다는 의견으로 바꿨어요.
//   tag    : 스티커 글자 (짧게, "확인 필요"·"한도 끝남"·"입력 확인"처럼)
//   detail : 펼쳤을 때 보일 내용 (HTML, 부르는 쪽에서 esc 해서 넘겨요)
//   kind   : "warn"(노란색, 기본) | "info"(회색)
// 데이터의 check(확인할 일)가 "받는 방식"만 묻는지: 금액·조건엔 영향이 없어서 결과 화면 스티커 대신 [자세히]에만 적어요 (alerts.js·ui.js)
function checkPayoutOnly(t){ return /방식|입금/.test(String(t||"")) && !/한도|실적|횟수|금액/.test(String(t||"")); }
// 화면 아래에 잠깐 뜨는 "○○했어요 · 되돌리기" 줄 (6초 뒤 사라져요). 폰 기본 확인 창(confirm) 대신 써요 (2026-11)
let _snackT=null;
function undoSnack(text, onUndo){
  let el=document.getElementById("snack");
  if(!el){ el=document.createElement("div"); el.id="snack"; el.setAttribute("role","status"); document.body.appendChild(el); }
  el.innerHTML=`<span></span><button type="button">되돌리기</button>`;
  el.querySelector("span").textContent=text;
  el.querySelector("button").onclick=()=>{ clearTimeout(_snackT); el.hidden=true; onUndo(); };
  el.hidden=false; clearTimeout(_snackT); _snackT=setTimeout(()=>{ el.hidden=true; }, 6000);
}
// ---------- 바텀시트 (2026-11 통일성 점검) ----------
// 앱의 작은 창(날짜 고르기·TIP 전체·기록 고치기·분야 더 보기·말하기)은 모두 같은 모양이에요:
//   화면 아래에서 올라오고(<dialog class="sheet">), 맨 위 손잡이 줄(.shead: 손잡이 + 제목)을 70px 넘게 끌어내리면 닫혀요.
//   맨 아래 버튼 줄(.sfoot)은 [보조 버튼…][주 버튼] — 닫기만 있으면 보조 버튼 하나를 꽉 채워요.
//   예전엔 가운데 뜨는 창이 4가지 모양(닫기 버튼 위치·크기·제목 글꼴이 다 달랐어요)이었어요.
//   화면 전체를 덮는 "새 창 + 뒤로가기"(main.js, 칸·설정 줄)와는 달라요: 그건 칸 하나를 크게 보는 곳, 시트는 잠깐 고르거나 적는 곳
// 끌어내리기는 문서 한 곳에서 받아요(이벤트 위임) → 새 시트도 class="sheet" + sheetHead()만 쓰면 저절로 돼요.
//   닫히면 dialog의 "close" 이벤트가 나가요 (말하기 창은 이걸로 마이크를 꺼요)
const SHEET_CLOSE_PX = 70;
function sheetHead(title, id){
  return `<div class="shead"><div class="sgrab" aria-hidden="true"></div>${title?`<h3${id?` id="${id}"`:""}>${esc(title)}</h3>`:""}</div>`;
}
(function(){
  if(typeof document==="undefined") return;   // 테스트(tests/check_service.js)는 화면 없이 util.js를 읽어요
  let d=null, y0=0, dy=0;
  document.addEventListener("pointerdown", e=>{
    const h=e.target.closest && e.target.closest("dialog.sheet[open] .shead"); if(!h) return;
    d=h.closest("dialog"); y0=e.clientY; dy=0; d.style.transition="none";
  });
  document.addEventListener("pointermove", e=>{ if(!d) return; dy=Math.max(0, e.clientY-y0); d.style.transform=`translateY(${dy}px)`; });
  const end=()=>{ if(!d) return; const x=d; d=null; x.style.transition=""; x.style.transform=""; if(dy>SHEET_CLOSE_PX) x.close(); };
  document.addEventListener("pointerup", end); document.addEventListener("pointercancel", end);
})();
function warnTag(tag, detail, kind="warn"){
  return `<details class="wtag ${kind}"><summary><span aria-hidden="true">⚠</span> ${tag}</summary><div class="wtd">${detail}</div></details>`;
}

// ---------- 메뉴·칸 제목 아이콘 (2026-11 사용자 결정: "B 모래색 네모 배지, 볼드체 빼고") ----------
// 예전엔 제목 앞에 이모지(💳 🏖️ …)를 붙였는데, 폰마다 모양·색이 달라서 들쭉날쭉해 보였어요.
// 그래서 같은 굵기의 선 아이콘(그림 파일 없이 SVG 선)을 모래색 네모 배지 안에 넣어 통일했어요.
//   - 설정 줄·분야 버튼·TIP: 모래색 배지 (.ib)
//   - 군 생활·가계부의 접히는 칸 제목: 국방색 배지 (css ".svfold:not(.stfold)>summary .ib")
//   - 크기·색은 모두 css가 정해요. 여기선 어떤 그림인지만 골라요
//   - 정보인 그림(달력 💵·🎖️·🎉, ⚠ 경고, 혜택 줄 분류 아이콘)은 이걸 안 써요 (그대로 이모지)
// 그림은 24×24 칸 안의 선 경로예요. 새 아이콘은 같은 굵기로 보이게 선만(채우기 없이) 그려 주세요.
const ICONS = {
  search:"M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 1 0 0-13z M15.5 15.5L20 20",
  card:"M3 6h18v12H3z M3 10h18 M7 15h4",
  chart:"M4 20V11 M10 20V5 M16 20v-6 M3 20h18",
  bank:"M3 10l9-6 9 6 M5 10v8 M9.5 10v8 M14.5 10v8 M19 10v8 M3 20h18",
  star:"M12 3l2.6 5.3 5.9.9-4.2 4.1 1 5.8L12 16.4 6.7 19.1l1-5.8L3.5 9.2l5.9-.9z",
  sliders:"M4 7h10 M18 7h2 M16 5v4 M4 17h4 M12 17h8 M10 15v4",
  contrast:"M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16z M12 4v16",
  save:"M12 4v11 M7 10l5 5 5-5 M5 20h14",
  mail:"M3 6h18v12H3z M3 7l9 7 9-7",
  info:"M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z M12 11v6 M12 7.5v.5",
  alert:"M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z M12 7v6 M12 16.5v.5",
  flag:"M5 21V4 M5 4h11l-2 4 2 4H5",
  calendar:"M4 6h16v14H4z M4 10h16 M8 3v4 M16 3v4",
  check:"M4 4h16v16H4z M8 12l3 3 5-6",
  users:"M9 11a4 4 0 1 0 0-8a4 4 0 0 0 0 8z M2 21c0-4 3-6 7-6s7 2 7 6 M16 3.5a4 4 0 0 1 0 7.5 M18 15c2.5.5 4 2.5 4 6",
  edit:"M4 20h4L19 9l-4-4L4 16z M13 7l4 4",
  wallet:"M3 7h16v12H3z M3 7l12-3v3 M15 13h2",
  coins:"M4 7a8 3 0 1 0 16 0a8 3 0 1 0-16 0 M4 7v5c0 1.7 3.6 3 8 3s8-1.3 8-3V7 M4 12v5c0 1.7 3.6 3 8 3s8-1.3 8-3v-5",
  target:"M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8z M12 12v.01",
  bulb:"M9 18h6 M10 21h4 M12 3a6 6 0 0 0-3.5 10.9V16h7v-2.1A6 6 0 0 0 12 3z",
  message:"M4 5h16v11H9l-5 4z M8 9h8 M8 12h5",
  list:"M9 6h11 M9 12h11 M9 18h11 M4.5 6h.01 M4.5 12h.01 M4.5 18h.01",
  inbox:"M3 13l3-8h12l3 8v6H3z M3 13h5l1 3h6l1-3h5",
  pie:"M12 3v9h9 M12 3a9 9 0 1 0 9 9",
  gift:"M4 10h16v10H4z M3 7h18v3H3z M12 7v13 M12 7c-1-3-5-3-5-1s3 1 5 1c2 0 5 1 5-1s-4-2-5 1",
  // 분야 버튼 (cards.js THEMES의 ico)
  shield:"M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z",
  plane:"M10.5 13.5L3 11l18-7-7 18-2.5-7.5z M10.5 13.5L15 9",
  cup:"M4 9h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z M17 11h1.5a2.5 2.5 0 0 1 0 5H17 M8 3v3 M12 3v3",
  utensils:"M7 3v18 M4 3v5a3 3 0 0 0 6 0V3 M17 21V3c-2 1-3 4-3 8h3",
  bag:"M5 8h14l-1 12H6z M9 8V6a3 3 0 0 1 6 0v2",
  store:"M4 9l1-5h14l1 5 M4 9h16v11H4z M10 20v-5h4v5",
  bus:"M5 4h14v13H5z M5 11h14 M7.5 20v-3 M16.5 20v-3",
  fuel:"M5 20V5h9v15 M3 20h13 M5 10h9 M14 8l4 3v6a1.5 1.5 0 0 0 3 0V9l-3-3",
  phone:"M7 3h10v18H7z M11 18h2",
  film:"M4 6h16v12H4z M4 10h16 M8 6v4 M16 6v4",
  book:"M4 19V5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2 M19 19v2H6",
  med:"M9 3h6v6h6v6h-6v6H9v-6H3V9h6z",
  dot:"M12 12v.01",
};
// 아이콘 하나 (배지 포함). 모르는 이름이면 빈 글("") — 그림이 없어도 글자는 그대로 나와요
function ico(name){
  const d=ICONS[name]; if(!d) return "";
  return `<span class="ib" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg></span>`;
}
// index.html에 그대로 적힌 칸(앱 정보 등)은 <span data-ico="save"></span> 자리에 그려 넣어요
// ---------- 손가락 따라 화면 밀기 (2026-11 사용자 의견 "스와이프할 때 화면 같이 밀리는 효과 없어") ----------
// 예전엔 손을 뗄 때 한 번에 바뀌어서, 밀고 있는 동안엔 화면이 가만히 있었어요. 이제 미는 동안 화면이 손가락을 따라오고,
// 놓으면 다음 쪽이 옆에서 들어오거나(넘김) 제자리로 돌아가요. 탭 스와이프(main.js)·카드 추천 안내(recotour.js)가 같이 써요.
//   swipeFollow(el, dx, canGo): 미는 중. 갈 곳이 없으면(첫·마지막) 고무줄처럼 1/3만 움직여요
//   swipeSettle(el, back): 놓았는데 안 넘길 때 제자리로
//   swipeEnter(el, dir): 새 쪽이 들어올 때. dir=1이면 오른쪽에서(다음), −1이면 왼쪽에서(앞)
//   움직임 줄이기(폰 설정 "동작 줄이기")를 켠 사람은 움직이지 않아요. transform은 끝나면 꼭 지워요 —
//   남아 있으면 그 안의 "새 창"(position:fixed)이 화면 전체가 아니라 그 칸 안에 갇혀요
const SWIPE_CALM = typeof matchMedia==="function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
function swipeFollow(el, dx, canGo){
  if(!el || SWIPE_CALM) return;
  el.style.transition="none"; el.style.transform=`translateX(${canGo ? dx : dx/3}px)`;
}
function swipeSettle(el){
  if(!el) return;
  if(SWIPE_CALM){ el.style.transform=""; return; }
  el.style.transition="transform .2s ease-out"; el.style.transform="translateX(0)";
  setTimeout(()=>{ el.style.transition=""; el.style.transform=""; }, 220);
}
function swipeEnter(el, dir){
  if(!el || SWIPE_CALM) return;
  el.style.transition="none"; el.style.transform=`translateX(${dir*40}%)`; el.style.opacity=".3";
  el.getBoundingClientRect();   // 시작 자리를 먼저 그리게 해야 아래 움직임이 보여요
  el.style.transition="transform .22s ease-out, opacity .22s ease-out"; el.style.transform="translateX(0)"; el.style.opacity="";
  setTimeout(()=>{ el.style.transition=""; el.style.transform=""; }, 240);
}

function icoFill(root=document){ root.querySelectorAll("[data-ico]").forEach(el=>{ if(!el.firstChild) el.outerHTML=ico(el.dataset.ico); }); }
if(typeof document!=="undefined" && document.querySelectorAll) icoFill();
