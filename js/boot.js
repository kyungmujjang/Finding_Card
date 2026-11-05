// 맞후임 — 시작 준비 (boot.js)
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
  "util", "state", "parse", "calc", "score", "model", "legal", "recommend", "ui", "explain",
  "book", "voice", "rollover", "plan", "cards", "alerts", "backup", "onboard", "service", "savings", "pay", "goal", "leave", "checklist", "quests", "miss", "discounts", "guide", "datepick", "tone", "contact", "others", "widget",
  "main",   // 항상 마지막
];

// ---------- 서버 주소 (iOS·안드로이드 앱으로 감쌀 때를 위해) ----------
// 웹에서는 지금 열린 사이트가 곧 서버라서 "/api/data"처럼 앞부분 없이 불러요.
// 앱(Capacitor 등)으로 감싸면 화면 파일이 폰 안(capacitor://localhost, https://localhost)에서 열려서,
// 그대로 두면 서버에 못 닿고 앱에 같이 넣은 옛날 데이터만 쓰게 돼요. 그래서 앱일 때만 아래 주소를 앞에 붙여요.
// 배포 주소가 바뀌면 여기 한 곳만 고치면 돼요.
const APP_SERVER_URL = "https://card-for-me.sam030216.workers.dev";
// 앱으로 감싸서 실행 중인지 (Capacitor가 window.Capacitor를 만들어 줘요). 웹 브라우저에서는 항상 false
function isNativeApp() {
  return !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === "function" && window.Capacitor.isNativePlatform());
}
// 서버 주소 만들기: apiUrl("/api/data") → 웹 "/api/data", 앱 "https://…workers.dev/api/data"
function apiUrl(path) { return (isNativeApp() ? APP_SERVER_URL : "") + path; }

// 서버에서 데이터 받기. 4초 안에 안 오면 포기하고 js/data.js를 써요.
async function loadDataFromServer() {
  if (location.protocol === "file:" && !isNativeApp()) return null;   // 파일로 바로 열었으면 서버가 없어요 (개발할 때)
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 4000);
  try {
    const res = await fetch(apiUrl("/api/data"), { signal: ctrl.signal });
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

// ---------- 앱에서 기록 지키기 (2026-11, 안드로이드 앱 준비) ----------
// 기록·설정은 localStorage("card-reco")에 있는데, 앱 안 웹 화면의 localStorage는 폰 저장 공간이 부족하면 운영체제가 지울 수 있어요
//   (Capacitor 문서도 오래 남길 데이터는 Preferences에 두라고 해요). 그래서 앱일 때만 같은 내용을 앱 전용 저장소
//   (Capacitor Preferences = 안드로이드 SharedPreferences·iOS UserDefaults)에도 저장하고(state.js save),
//   켤 때 두 곳 중 더 최근에 저장한 것(_saved 시각)을 localStorage에 놓은 뒤 앱을 시작해요.
//   웹에선 아무것도 안 해요. 앱을 지우면 둘 다 지워져서, 폰 분실·기기 변경엔 여전히 💾 백업이 필요해요.
const STORE_KEY = "card-reco";
function nativePrefs() { return isNativeApp() && window.Capacitor.Plugins && window.Capacitor.Plugins.Preferences || null; }
async function restoreFromNative() {
  const P = nativePrefs(); if (!P) return;
  try {
    const { value } = await P.get({ key: STORE_KEY });
    if (!value) return;
    const local = localStorage.getItem(STORE_KEY);
    const stamp = t => { try { return (JSON.parse(t) || {})._saved || 0; } catch (e) { return -1; } };
    if (!local || stamp(value) > stamp(local)) { localStorage.setItem(STORE_KEY, value); console.info("[boot] 앱 저장소에서 기록을 되살렸어요"); }
  } catch (e) { console.warn("[boot] 앱 저장소 읽기 실패:", e && e.message); }
}

(async function boot() {
  await restoreFromNative();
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

// ---------- 오프라인으로 열리게 (서비스 워커 sw.js, 2026-11) ----------
// 웹(https·localhost)에서만 등록해요. 파일로 열었을 때(file:)와 앱(iOS·안드로이드, 파일이 폰 안에 있음)에선 안 해요.
// 등록이 실패해도 앱은 그냥 평소처럼 돌아요 (인터넷이 있으면 문제없어요)
if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol) && !isNativeApp()) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(e => console.warn("[boot] 오프라인 준비 실패:", e && e.message));
    // 처음 열 땐 서비스 워커가 켜지기 전에 글꼴 조각을 받아서 저장이 안 돼요 → 켜진 뒤 한 번 더 요청해서 저장시켜요
    //   (브라우저 캐시에 이미 있어서 다시 내려받진 않아요)
    navigator.serviceWorker.ready.then(() => {
      const again = () => performance.getEntriesByType("resource").filter(r => /\/fonts\/files\/.+\.woff2$/.test(r.name)).forEach(r => fetch(r.name).catch(() => {}));
      if (navigator.serviceWorker.controller) again(); else navigator.serviceWorker.addEventListener("controllerchange", again, { once: true });
    });
  });
}
