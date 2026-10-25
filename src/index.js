// 어떤 카드 낼까 — 서버 코드 (Cloudflare Worker)
//
// 요청이 들어오면 Cloudflare가 먼저 dist/ 폴더에서 같은 이름의 파일을 찾아요.
//   - 파일이 있으면(index.html, js/data.js 등) 이 코드를 거치지 않고 바로 보내요. (무료·빠름)
//   - 파일이 없을 때만 아래 fetch()가 실행돼요. 그래서 /api/로 시작하는 주소는 여기서 처리해요.
//
// 지켜야 할 원칙 (CLAUDE.md 1번): 사용자의 결제 기록·설정 같은 개인정보는 서버로 받지 않아요.
// 서버에는 카드 혜택 데이터처럼 모두에게 같은 공개 정보만 둬요.

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // 서버가 살아 있는지 확인하는 주소. 브라우저에서 /api/ping 을 열면 JSON이 보여야 해요.
    if (url.pathname === "/api/ping") {
      return json({ ok: true, message: "서버가 잘 돌고 있어요", time: new Date().toISOString() });
    }

    // 아직 만들지 않은 /api/ 주소
    if (url.pathname.startsWith("/api/")) {
      return json({ ok: false, message: "없는 주소예요" }, 404);
    }

    // 그 밖의 주소는 사이트 파일에서 찾아요 (없으면 404)
    return env.ASSETS.fetch(request);
  },
};

// JSON 응답을 만드는 작은 함수. 한글이 깨지지 않게 charset=utf-8을 붙여요.
function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}
