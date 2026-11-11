// 맞후임 — 서버 코드 (Cloudflare Worker)
//
// 요청이 들어오면 Cloudflare가 먼저 dist/ 폴더에서 같은 이름의 파일을 찾아요.
//   - 파일이 있으면(index.html, js/util.js 등) 이 코드를 거치지 않고 바로 보내요. (무료·빠름)
//   - 파일이 없을 때만 아래 fetch()가 실행돼요. 그래서 /api/로 시작하는 주소는 여기서 처리해요.
//
// 지켜야 할 원칙 (CLAUDE.md 1번): 사용자의 결제 기록·설정 같은 개인정보는 서버로 받지 않아요.
// 서버에는 카드 혜택 데이터처럼 모두에게 같은 공개 정보만 둬요.
//
// 주소 목록
//   GET /api/ping        서버가 살아 있는지 확인
//   GET /api/data        앱 전체 카드 데이터 (src/data.js)
//   GET /api/cards       카드 목록 (src/data.js)
//   GET /api/cards/<id>  카드 1장 (src/data.js)

import { handleData, json, SECURITY } from "./data.js";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/ping") {
      return json({ ok: true, message: "서버가 잘 돌고 있어요", db: !!env.DB, time: new Date().toISOString() });
    }

    if (url.pathname.startsWith("/api/")) {
      // 데이터는 읽기만 해요. GET 말고는 받지 않아요.
      if (request.method !== "GET" && request.method !== "HEAD") return json({ ok: false, message: "읽기(GET)만 돼요" }, 405);
      try {
        const res = await handleData(request, env, url);
        if (res) return res;
      } catch (e) {
        // 오류 내용은 대시보드의 Observability(로그)에서 볼 수 있어요
        console.error("API 오류", url.pathname, e);
        return json({ ok: false, message: "서버에서 오류가 났어요" }, 500);
      }
      return json({ ok: false, message: "없는 주소예요" }, 404);
    }

    // 그 밖의 주소는 사이트 파일에서 찾아요 (없으면 404). 보통은 Cloudflare가 이 코드 전에 파일을 보내고
    // 헤더는 _headers 파일이 붙여요. 여기까지 온 경우(없는 파일 등)에도 같은 보안 헤더를 붙여요
    const res = await env.ASSETS.fetch(request);
    const out = new Response(res.body, res);
    for (const [k, v] of Object.entries(SECURITY)) if (!out.headers.has(k)) out.headers.set(k, v);
    return out;
  },
};
