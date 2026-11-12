"""
서버 DB(Cloudflare D1)에 넣을 SQL 만들기 — data/cards/ → build/d1.sql

실행 방법 (저장소 맨 바깥에서)
  python3 tools/export_d1.py            → build/d1.sql 만들기
  python3 tools/export_d1.py --test     → 만든 SQL을 내 컴퓨터의 SQLite로 실제 실행해 보고,
                                          서버가 읽을 행을 build/d1_rows.json으로 저장 (tests/check_api.mjs가 씀)

DB에 올리기 (보통은 GitHub Actions "D1 데이터 올리기"가 main에 합칠 때 자동으로 해요)
  npx wrangler d1 execute card-db --remote --file build/d1.sql

표 구성 (서버 코드 src/data.js가 이 두 표를 읽어서 js/data.js와 똑같은 모양으로 다시 합쳐요)
  app_cards  카드 1장 = 1행. ord(앱 순서), id(파일 이름), name(카드 이름),
             card(카드 정보 JSON), benefits(혜택 줄 JSON 목록), pools(통합한도 JSON), perf_exclude(실적 제외 JSON)
  app_meta   key → value(JSON). categories(단어→분류), aliases(줄임말), issuers(카드사), version(데이터 버전), built_at

왜 카드마다 JSON으로 넣나요?
  - 계산 코드(calc.js 등)는 js/data.js 모양 그대로를 기대해요. 같은 모양을 쉽게 다시 만들 수 있어요.
  - 데이터 전체를 한 칸에 넣으면 D1의 칸 크기 한도(약 2MB)에 곧 걸려요. 카드마다 나누면 걱정 없어요.
  - (혜택을 SQL로 하나하나 나눈 표를 만들던 tools/export_sql.py는 2026-11에 뺐어요. 앱은 그 표를 안 읽어서요)

앱에 넣는 카드(공개·단종·AI 초안)는 tools/build_data.py의 PUBLISHED를 그대로 따라요.
"""
import hashlib
import json
import os
import sqlite3
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_data import ROOT, J, app_card_parts, load_all, published  # noqa: E402

OUT_SQL = os.path.join(ROOT, "build", "d1.sql")
OUT_ROWS = os.path.join(ROOT, "build", "d1_rows.json")

SCHEMA = """CREATE TABLE IF NOT EXISTS app_cards (
  ord INTEGER PRIMARY KEY,
  id TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL UNIQUE,
  card TEXT NOT NULL,
  benefits TEXT NOT NULL,
  pools TEXT NOT NULL,
  perf_exclude TEXT
);
CREATE TABLE IF NOT EXISTS app_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);"""


def q(v):
    """SQL 문자열 값. 작은따옴표는 두 번 써야 SQL이 안 깨져요."""
    if v is None:
        return "NULL"
    if isinstance(v, int):
        return str(v)
    return "'" + str(v).replace("'", "''") + "'"


def build_rows():
    cards, issuers, dic = load_all()
    card_rows = []
    for i, c in enumerate(published(cards)):
        benefits, pools, ac, perf = app_card_parts(c)
        card_rows.append({
            "ord": i, "id": c["id"], "name": c["name"], "card": J(ac),
            "benefits": J(benefits), "pools": J(pools), "perf_exclude": J(perf) if perf else None,
        })
    meta = {"categories": J(dic["categories"]), "aliases": J(dic["aliases"]), "issuers": J(issuers)}
    # 데이터 버전: 내용이 같으면 같은 값. 브라우저가 "바뀐 게 없으면 다시 안 받기"(ETag)에 써요.
    h = hashlib.sha256(J([card_rows, meta]).encode("utf-8")).hexdigest()[:12]
    meta["version"] = J(h)
    return card_rows, meta


def build_sql(card_rows, meta):
    # 순서: 표 만들기(처음 한 번) → 옛 데이터 지우기 → 새 데이터 넣기
    # D1은 BEGIN/COMMIT을 직접 쓰면 안 돼서 넣지 않았어요. (파일 하나를 통째로 실행해요)
    out = [SCHEMA, "DELETE FROM app_cards;", "DELETE FROM app_meta;"]
    for r in card_rows:
        out.append("INSERT INTO app_cards (ord, id, name, card, benefits, pools, perf_exclude) VALUES ("
                   + ", ".join(q(r[k]) for k in ("ord", "id", "name", "card", "benefits", "pools", "perf_exclude"))
                   + ");")
    for k, v in meta.items():
        out.append(f"INSERT INTO app_meta (key, value) VALUES ({q(k)}, {q(v)});")
    return "\n".join(out) + "\n"


def main():
    card_rows, meta = build_rows()
    sql = build_sql(card_rows, meta)
    # D1은 SQL 문장 하나가 100KB를 넘으면 실패해요. 미리 확인해요.
    biggest = max(len(line.encode("utf-8")) for line in sql.split("\n"))
    if biggest > 100_000:
        sys.exit(f"✗ SQL 문장 하나가 너무 커요 ({biggest:,} 바이트). 혜택이 아주 많은 카드가 있는지 확인해 주세요.")
    os.makedirs(os.path.dirname(OUT_SQL), exist_ok=True)
    with open(OUT_SQL, "w", encoding="utf-8") as f:
        f.write(sql)
    print(f"✓ build/d1.sql 만들기 완료: 카드 {len(card_rows)}장 · 버전 {json.loads(meta['version'])} "
          f"· 가장 긴 문장 {biggest:,} 바이트")

    if "--test" in sys.argv[1:]:
        # 같은 SQL을 두 번 실행해도 되는지(DELETE 후 다시 넣기)까지 확인해요
        db = sqlite3.connect(":memory:")
        db.executescript(sql)
        db.executescript(sql)
        db.row_factory = sqlite3.Row
        rows = [dict(r) for r in db.execute("SELECT * FROM app_cards ORDER BY ord")]
        metas = [dict(r) for r in db.execute("SELECT * FROM app_meta")]
        with open(OUT_ROWS, "w", encoding="utf-8") as f:
            json.dump({"cards": rows, "meta": metas}, f, ensure_ascii=False)
        print(f"✓ SQLite로 실행해 봤어요: 카드 {len(rows)}행 · 설정 {len(metas)}행 → build/d1_rows.json")


if __name__ == "__main__":
    main()
