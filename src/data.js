// 카드 데이터 API — D1 데이터베이스에서 읽어서 내려줘요.
//
// 표 두 개를 읽어요 (만드는 곳: tools/export_d1.py)
//   app_cards : 카드 1장 = 1행 (카드 정보, 혜택 줄, 통합한도, 실적 제외를 JSON으로)
//   app_meta  : 사전(categories, aliases), 카드사(issuers), 데이터 버전(version)
//
// 주소
//   GET /api/data        앱 전체 데이터. js/data.js와 똑같은 모양이에요 (js/boot.js가 처음에 받아요)
//   GET /api/cards       카드 목록 (id, 이름, 카드사, 체크·신용)
//   GET /api/cards/<id>  카드 1장의 정보와 혜택 (id는 data/cards의 파일 이름. 예: kb-you-wish)

// ---------- 행 → 앱 데이터 ----------
// tools/build_data.py의 build_js()와 같은 순서·같은 방식으로 합쳐요.
// tests/check_api.mjs가 이 함수 결과와 js/data.js가 똑같은지 매번 확인해요.
export function assemble(cardRows, metaRows) {
  const meta = Object.fromEntries(metaRows.map((m) => [m.key, JSON.parse(m.value)]));
  const rows = [...cardRows].sort((a, b) => a.ord - b.ord);
  const benefits = [], pools = {}, cards = [], perf = {};
  for (const r of rows) {
    benefits.push(...JSON.parse(r.benefits));
    Object.assign(pools, JSON.parse(r.pools));
    cards.push(JSON.parse(r.card));
    if (r.perf_exclude) perf[r.name] = JSON.parse(r.perf_exclude);
  }
  return {
    ok: true,
    version: meta.version,
    DATA: { benefits, pools, categories: meta.categories },
    CARDS: cards,
    ALIASES: meta.aliases,
    ISSUER_INFO: meta.issuers,
    CARD_PERF_EXCLUDE: perf,
  };
}

// ---------- 주소별 처리 ----------
export async function handleData(request, env, url) {
  if (!env.DB) return json({ ok: false, message: "DB가 연결되지 않았어요 (wrangler.jsonc의 d1_databases 확인)" }, 503);

  // /api/data — 버전이 같으면 "바뀐 것 없음(304)"만 보내요. 버전 1행만 읽어서 DB 사용량을 아껴요.
  if (url.pathname === "/api/data") {
    const v = await env.DB.prepare("SELECT value FROM app_meta WHERE key = 'version'").first();
    if (!v) return json({ ok: false, message: "DB에 데이터가 아직 없어요 (GitHub Actions의 'D1 데이터 올리기'를 확인)" }, 503);
    const etag = `"${JSON.parse(v.value)}"`;
    const cache = { etag, "cache-control": "public, max-age=300" };   // 5분 동안은 브라우저가 다시 묻지 않아요
    if (request.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers: { ...cache, ...CORS } });

    const [cardRes, metaRes] = await env.DB.batch([
      env.DB.prepare("SELECT ord, name, card, benefits, pools, perf_exclude FROM app_cards ORDER BY ord"),
      env.DB.prepare("SELECT key, value FROM app_meta"),
    ]);
    return json(assemble(cardRes.results, metaRes.results), 200, cache);
  }

  // /api/cards — 카드 목록
  if (url.pathname === "/api/cards") {
    const { results } = await env.DB.prepare("SELECT id, card FROM app_cards ORDER BY ord").all();
    const cards = results.map((r) => {
      const c = JSON.parse(r.card);
      return { id: r.id, name: c.name, short: c.short, issuer: c.issuer, kind: c.kind };
    });
    return json({ ok: true, count: cards.length, cards }, 200, { "cache-control": "public, max-age=300" });
  }

  // /api/cards/<id> — 카드 1장
  const m = url.pathname.match(/^\/api\/cards\/([a-z0-9-]+)$/);
  if (m) {
    // bind(?)로 값을 넣어야 주소에 이상한 글자를 넣어도 SQL이 깨지지 않아요 (SQL 인젝션 막기)
    const r = await env.DB.prepare("SELECT id, card, benefits, pools, perf_exclude FROM app_cards WHERE id = ?")
      .bind(m[1]).first();
    if (!r) return json({ ok: false, message: "그런 카드가 없어요" }, 404);
    return json({
      ok: true, id: r.id, card: JSON.parse(r.card), benefits: JSON.parse(r.benefits),
      pools: JSON.parse(r.pools), perf_exclude: r.perf_exclude ? JSON.parse(r.perf_exclude) : null,
    }, 200, { "cache-control": "public, max-age=300" });
  }
  return null;   // 이 파일이 맡은 주소가 아니에요
}

// 다른 주소(앱으로 감싼 화면: capacitor://localhost 등)에서도 읽을 수 있게 허락하는 표시.
// 모두에게 같은 공개 데이터를 읽기(GET)만 하는 API라 어디서 읽어도 괜찮아요. 개인정보 API는 만들지 않아요 (CLAUDE.md 1번)
export const CORS = { "access-control-allow-origin": "*" };

// 보안 헤더 (2026-11 보안 점검): 브라우저가 JSON을 다른 종류(스크립트 등)로 짐작해 실행하지 않게(nosniff),
// 다른 사이트 안에 몰래 끼워 넣지 못하게. 사이트 파일 쪽 같은 헤더는 _headers 파일에 있어요
export const SECURITY = { "x-content-type-options": "nosniff", "x-frame-options": "DENY", "referrer-policy": "no-referrer" };

// JSON 응답을 만드는 작은 함수. 한글이 깨지지 않게 charset=utf-8을 붙여요.
export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...SECURITY, ...CORS, ...headers },
  });
}
