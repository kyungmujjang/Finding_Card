// 서버 API 확인 — 서버(D1)가 내려줄 데이터가 js/data.js와 완전히 같은지, 주소들이 잘 동작하는지 봐요.
// 실행: python3 tools/export_d1.py --test && node tests/check_api.mjs   (GitHub Actions가 PR마다 실행해요)
//
// 진짜 D1 대신, export_d1.py --test가 SQLite로 실행해서 저장한 행(build/d1_rows.json)을 써요.
// 그 행을 흉내 낸 가짜 DB(fakeDB)에 넣고 서버 코드(src/index.js)를 그대로 불러요.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import worker from "../src/index.js";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let fail = 0;
const ok = (cond, msg) => { console.log((cond ? "✓ " : "✗ ") + msg); if (!cond) fail++; };

// 1) js/data.js를 읽어서 정답 만들기 (const → var로 바꿔야 vm 밖에서 보여요. run_cases.js와 같은 방법)
const ctx = {};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, "js", "data.js"), "utf8").replace(/^(const|let) /gm, "var "), ctx);
const expected = JSON.stringify({
  DATA: ctx.DATA, CARDS: ctx.CARDS, ALIASES: ctx.ALIASES, ISSUER_INFO: ctx.ISSUER_INFO, CARD_PERF_EXCLUDE: ctx.CARD_PERF_EXCLUDE,
});

// 2) 가짜 D1: 서버 코드가 쓰는 SQL 몇 개만 흉내 내요
const rowsFile = path.join(ROOT, "build", "d1_rows.json");
if (!fs.existsSync(rowsFile)) { console.error("✗ build/d1_rows.json이 없어요. 먼저 python3 tools/export_d1.py --test 를 실행하세요."); process.exit(1); }
const { cards, meta } = JSON.parse(fs.readFileSync(rowsFile, "utf8"));
function stmt(sql) {
  let args = [];
  const run = () => {
    if (sql.includes("FROM app_meta WHERE key = 'version'")) return meta.filter((m) => m.key === "version");
    if (sql.includes("FROM app_meta")) return meta;
    if (sql.includes("WHERE id = ?")) return cards.filter((c) => c.id === args[0]);
    if (sql.includes("FROM app_cards")) return [...cards].sort((a, b) => a.ord - b.ord);
    throw new Error("테스트가 모르는 SQL: " + sql);
  };
  const s = { bind: (...a) => { args = a; return s; }, first: async () => run()[0] ?? null, all: async () => ({ results: run() }) };
  return s;
}
const env = {
  DB: { prepare: stmt, batch: async (list) => Promise.all(list.map((s) => s.all())) },
  ASSETS: { fetch: async () => new Response("asset", { status: 404 }) },
};
const call = (p, headers = {}) => worker.fetch(new Request("https://test.local" + p, { headers }), env);

// 3) /api/data가 js/data.js와 같은지
const r = await call("/api/data");
const body = await r.json();
ok(r.status === 200, `/api/data 응답 200 (받은 값 ${r.status})`);
const got = JSON.stringify({
  DATA: body.DATA, CARDS: body.CARDS, ALIASES: body.ALIASES, ISSUER_INFO: body.ISSUER_INFO, CARD_PERF_EXCLUDE: body.CARD_PERF_EXCLUDE,
});
ok(got === expected, `/api/data가 js/data.js와 똑같아요 (카드 ${body.CARDS?.length}장 · 혜택 ${body.DATA?.benefits?.length}줄)`);
if (got !== expected) {
  for (const k of ["DATA", "CARDS", "ALIASES", "ISSUER_INFO", "CARD_PERF_EXCLUDE"]) {
    if (JSON.stringify(body[k]) !== JSON.stringify(ctx[k])) console.log("   다른 부분:", k);
  }
}

// 3-1) 앱(capacitor://localhost 등 다른 주소)에서도 읽을 수 있게 CORS 허락 표시가 있는지
ok(r.headers.get("access-control-allow-origin") === "*", "/api/data에 다른 주소 허락(CORS) 표시가 있어요 (앱으로 감쌀 때 필요)");

// 4) 버전이 같으면 304 (다시 안 받기)
const etag = r.headers.get("etag");
const r2 = await call("/api/data", { "if-none-match": etag });
ok(!!etag && r2.status === 304, `같은 버전이면 304 (ETag ${etag})`);

// 5) 카드 목록 · 카드 1장 · 없는 카드 · 이상한 주소
const list = await (await call("/api/cards")).json();
ok(list.count === ctx.CARDS.length, `/api/cards 카드 ${list.count}장`);
const one = await call("/api/cards/" + list.cards[0].id);
const oneBody = await one.json();
ok(one.status === 200 && oneBody.card.name === list.cards[0].name, `/api/cards/${list.cards[0].id} → ${oneBody.card?.name}`);
ok((await call("/api/cards/no-such-card")).status === 404, "없는 카드는 404");
ok((await call("/api/cards/'; DROP TABLE app_cards; --")).status === 404, "이상한 글자가 든 주소는 404 (SQL로 안 넘어가요)");
ok((await call("/api/nope")).status === 404, "없는 /api/ 주소는 404");
ok((await worker.fetch(new Request("https://test.local/api/data", { method: "POST" }), env)).status === 405, "POST는 405");

// 6) DB가 없을 때는 503 (앱은 이때 js/data.js로 대신해요)
const noDb = await worker.fetch(new Request("https://test.local/api/data"), { ASSETS: env.ASSETS });
ok(noDb.status === 503, "DB 연결이 없으면 503");

console.log(fail ? `\n서버 API 확인: 실패 ${fail}개` : "\n서버 API 확인: 모두 통과");
process.exit(fail ? 1 : 0);
