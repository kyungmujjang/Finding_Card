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
function warnTag(tag, detail, kind="warn"){
  return `<details class="wtag ${kind}"><summary><span aria-hidden="true">⚠</span> ${tag}</summary><div class="wtd">${detail}</div></details>`;
}
