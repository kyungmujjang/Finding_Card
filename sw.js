/* =====================================================================
 * 맞후임 — 오프라인으로 열리게 하기 (서비스 워커, 2026-11)
 * ---------------------------------------------------------------------
 * 왜?  부대·훈련장처럼 신호가 약한 곳에서 홈 화면 아이콘을 눌러도 빈 화면이 뜨지 않게요.
 *      기록·설정은 원래 폰(localStorage)에 있어서, 앱 파일(화면·코드·글꼴)만 저장해 두면 인터넷 없이 다 돼요.
 *
 * 방식: "서버 먼저" (network-first)
 *   - 항상 서버에서 새 파일을 받아요 → 업데이트가 바로 반영돼요 (옛 화면이 계속 나오는 문제가 없게)
 *   - 받은 파일은 저장소(Cache)에 복사해 둬요
 *   - 인터넷이 없거나 NET_TIMEOUT 안에 안 오면 → 저장해 둔 파일을 써요
 *   - 한 번 느리거나 끊기면 SLOW_FOR 동안은 기다리지 않고 저장한 파일을 바로 줘요 (서버 요청은 뒤에서 계속해서 저장소를 새로 고쳐요)
 *     → 신호가 약할 때 파일 30여 개가 하나씩 3초씩 기다려서 13초 넘게 걸리던 걸 막아요 (2026-11 테스트)
 *   - 처음 설치할 때 precache.json(tools/build_site.js가 만들어요)에 적힌 파일을 한꺼번에 받아 둬요
 *     (그래서 한 번만 열어도 다음부터 오프라인으로 열려요. 글꼴 조각은 화면에 쓰인 것만 그때그때 저장)
 *
 * 저장하는 건 사이트 파일뿐이에요 (모두에게 같은 공개 파일). 기록·이름 같은 개인정보는 여기 안 들어와요.
 * 같은 주소(우리 사이트)의 GET 요청만 다뤄요. 다른 사이트(지도 링크 등)는 건드리지 않아요.
 * 앱(iOS·안드로이드)으로 감쌌을 땐 파일이 폰 안에 있어서 이 파일을 안 써요 (boot.js에서 등록 안 함).
 *
 * ⚠ 저장 방식을 크게 바꿀 때만 CACHE 이름의 숫자를 올려요 (예전 저장소는 activate 때 지워져요)
 * ===================================================================== */

const CACHE = "matuim-v1";
const NET_TIMEOUT = 3000;   // 서버가 3초 안에 답하지 않으면 저장해 둔 파일로 (신호가 약할 때 오래 기다리지 않게)
const SLOW_FOR = 30000;     // 한 번 느렸으면 30초 동안은 저장한 파일 먼저
let slowUntil = 0;

self.addEventListener("install", e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    try {
      const r = await fetch("precache.json", { cache: "no-store" });
      if (r.ok) {
        const list = await r.json();
        // 하나가 실패해도 나머지는 저장해요 (addAll은 하나만 실패해도 전부 실패해서 하나씩)
        await Promise.all(list.map(u => c.add(new Request(u, { cache: "reload" })).catch(() => {})));
      }
    } catch (err) { /* 개발할 때(precache.json 없음)는 쓰면서 저장해요 */ }
    self.skipWaiting();
  })());
});

self.addEventListener("activate", e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  e.respondWith(networkFirst(req));
});

async function networkFirst(req) {
  const c = await caches.open(CACHE);
  const net = fetch(req).then(res => {
    // 제대로 받은 것만 저장해요 (404·서버 오류는 저장 안 해요)
    if (res && res.ok && res.type === "basic") c.put(req, res.clone()).catch(() => {});
    return res;
  });
  net.catch(() => {});   // 아래에서 저장한 파일을 줬을 때 "처리 안 된 오류"가 안 뜨게
  // 페이지 주소("/", "/?x=1")는 index.html로 찾아요
  const cached = async () => await c.match(req, { ignoreSearch: true }) ||
              (req.mode === "navigate" ? await c.match("index.html") || await c.match("./") : null);
  // 방금 느렸으면 기다리지 않고 저장한 파일부터
  if (Date.now() < slowUntil) { const hit = await cached(); if (hit) return hit; }
  const timeout = new Promise(r => setTimeout(r, NET_TIMEOUT, null));
  try {
    const res = await Promise.race([net, timeout]);
    if (res) return res;
  } catch (err) { /* 인터넷 없음 → 아래에서 저장한 파일 */ }
  slowUntil = Date.now() + SLOW_FOR;
  const hit = await cached();
  if (hit) return hit;
  return net;   // 저장한 것도 없으면 서버 응답을 끝까지 기다려요 (그래도 안 되면 브라우저 오류)
}
