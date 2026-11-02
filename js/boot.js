// 어떤 카드 낼까 — 시작 준비 (boot.js)
// index.html이 불러오는 유일한 JS 파일이에요. 카드 데이터를 먼저 준비한 다음, 나머지 JS 파일을 순서대로 불러요.
//
// 카드 데이터는 어디서 오나요?
//   1) 먼저 서버(/api/data, Cloudflare D1 데이터베이스)에서 받아요. 카드를 추가하면 사이트를 다시 배포하지 않아도 바로 바뀌어요.
//   2) 서버가 안 되면(인터넷 끊김, DB가 비어 있음, index.html을 파일로 바로 연 경우 등) js/data.js를 대신 써요.
//   어느 쪽이든 DATA, CARDS, ALIASES, ISSUER_INFO, CARD_PERF_EXCLUDE가 똑같은 모양으로 준비돼요.
//   (서버 데이터와 js/data.js가 같은지는 tests/check_api.mjs가 PR마다 확인해요)
//
// ⚠️ 순서가 중요해요. 새 기능 파일은 아래 APP_SCRIPTS에서 "main" 바로 앞에 넣어요.
//    (예전엔 index.html에 <script>를 줄줄이 적었는데, 이제 이 목록이 그 역할을 해요)

const APP_SCRIPTS = [
  "util", "state", "parse", "calc", "score", "model", "legal", "survey", "recommend", "ui", "explain",
  "book", "voice", "rollover", "plan", "cards", "alerts", "backup", "install", "onboard", "map", "service", "savings", "pay", "leave", "selfdev", "checklist", "quests", "discounts",
  "main",   // 항상 마지막
];

// 서버에서 데이터 받기. 4초 안에 안 오면 포기하고 js/data.js를 써요.
async function loadDataFromServer() {
  if (location.protocol === "file:") return null;   // 파일로 바로 열었으면 서버가 없어요
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 4000);
  try {
    const res = await fetch("/api/data", { signal: ctrl.signal });
    if (!res.ok) throw new Error("응답 " + res.status);
    const d = await res.json();
    if (!d.ok || !d.DATA || !Array.isArray(d.CARDS) || !d.CARDS.length) throw new Error("데이터가 비어 있어요");
    return d;
  } catch (e) {
    console.warn("[boot] 서버 데이터를 못 받아서 js/data.js를 써요:", e.message || e);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// JS 파일들을 한꺼번에 받되, 실행은 목록 순서대로 해요 (async=false가 순서를 지켜 줘요)
function loadScripts(names) {
  for (const name of names) {
    const s = document.createElement("script");
    s.src = "js/" + name + ".js";
    s.async = false;
    s.onerror = () => bootError("js/" + name + ".js 파일을 못 불러왔어요.");
    document.body.appendChild(s);
  }
}

function bootError(msg) {
  console.error("[boot]", msg);
  const p = document.createElement("p");
  p.className = "foot";
  p.textContent = "앱을 여는 중에 문제가 생겼어요. 새로고침해 주세요. (" + msg + ")";
  document.body.prepend(p);
}

(async function boot() {
  const d = await loadDataFromServer();
  if (d) {
    // js/data.js가 const로 만드는 이름들과 같은 이름으로 넣어요. 다른 파일은 차이를 몰라요.
    window.DATA = d.DATA;
    window.CARDS = d.CARDS;
    window.ALIASES = d.ALIASES;
    window.ISSUER_INFO = d.ISSUER_INFO;
    window.CARD_PERF_EXCLUDE = d.CARD_PERF_EXCLUDE;
    window.DATA_SOURCE = { from: "server", version: d.version };
    loadScripts(APP_SCRIPTS);
  } else {
    window.DATA_SOURCE = { from: "file", version: null };
    loadScripts(["data", ...APP_SCRIPTS]);
  }
  console.info("[boot] 카드 데이터:", window.DATA_SOURCE.from === "server" ? "서버(D1) " + d.version : "js/data.js");
})();
