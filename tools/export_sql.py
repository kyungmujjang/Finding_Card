"""
카드 데이터를 SQL 데이터베이스로 옮기기 — data/cards/ → build/cards.sqlite (+ data/schema.sql)

왜 있나요?
  지금 앱은 서버 없이 js/data.js를 읽지만, 나중에 서버(Supabase 등)나 관리 화면을 만들면 SQL로 옮길 수 있어요.
  카드 파일 형식이 SQL 표로 그대로 옮겨지는지 이 스크립트로 늘 확인해 둬요. (GitHub Actions에서도 돌려요)

실행 방법 (저장소 맨 바깥에서)
  python3 tools/export_sql.py            → build/cards.sqlite 만들기 (build/는 git에 안 올라가요)
  python3 tools/export_sql.py --schema   → data/schema.sql (표 설계도)만 다시 쓰기

표 구성
  issuers        카드사·은행           cards        카드 1장 = 1행 (id, name 모두 고유)
  card_says      말로 부르는 이름       card_packs   서비스팩
  pool_tiers     통합한도 구간          benefits     혜택 1개 = 1행 (값이 하나인 필드는 전부 열)
  benefit_cnt_ids  횟수 공유 묶음       benefit_ex_cats  기본 혜택에서 빠지는 분류   benefit_nostack  같이 안 되는 분류
  perf_exclude   카드별 실적 제외 규칙   perf_rules   실적 제외 설명 문장
  categories     단어 → 분류           aliases      줄임말 → 가맹점
목록(배열) 필드는 따로 표로 나눠요. 그래야 "이 분류가 빠지는 카드" 같은 검색을 SQL로 할 수 있어요.
"""
import os
import sqlite3
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_data import ROOT, load_all  # noqa: E402

# 혜택 열: (열 이름, SQL 타입). 카드 파일의 필드 이름과 같아요.
BENEFIT_COLS = [
    ("grp", "TEXT"), ("cat", "TEXT NOT NULL"), ("merch", "TEXT NOT NULL"), ("typ", "TEXT NOT NULL"),
    ("rate", "REAL"), ("fixed", "INTEGER"), ("min", "INTEGER"), ("under", "INTEGER"), ("per_max", "INTEGER"),
    ("day_lim", "INTEGER"), ("mon_lim", "INTEGER"), ("day_cnt", "INTEGER"), ("mon_cnt", "INTEGER"), ("q_cnt", "INTEGER"),
    ("yr_cnt", "INTEGER"), ("mon_cnt_sal", "INTEGER"), ("yr_cnt_sal", "INTEGER"),
    ("pool", "TEXT"), ("pool2", "TEXT"), ("perf", "TEXT"), ("perf_below", "INTEGER"), ("perf_sal_free", "TEXT"),
    ("date", "TEXT"), ("from", "TEXT"), ("until", "TEXT"), ("pay", "TEXT"), ("stack", "TEXT"),
    ("etc", "TEXT"), ("check", "TEXT"), ("all", "INTEGER"), ("online", "INTEGER"), ("noperf", "INTEGER"),
    ("pack", "TEXT"), ("src", "TEXT"),
]
LIST_FIELDS = {"cnt_ids", "ex_cats", "nostack"}  # 따로 표로 나누는 목록 필드


def q(name):
    """SQL 예약어(from, all, check…)도 열 이름으로 쓸 수 있게 따옴표로 감싸요"""
    return '"' + name + '"'


SCHEMA = f"""-- 카드 혜택 데이터 SQL 설계도 (tools/export_sql.py가 만들어요. 원본은 data/cards/)
-- SQLite·PostgreSQL 둘 다 거의 그대로 쓸 수 있게 기본 타입만 썼어요.
CREATE TABLE issuers (name TEXT PRIMARY KEY, kr TEXT, badge TEXT, color TEXT, ink TEXT, logo TEXT);
CREATE TABLE cards (
  id TEXT PRIMARY KEY,                 -- 파일 이름과 같은 고정 id (예: hana-jade-classic)
  name TEXT NOT NULL UNIQUE,           -- 앱·사용자 기록이 쓰는 카드 이름 (바꾸면 안 돼요)
  short TEXT, issuer TEXT NOT NULL REFERENCES issuers(name), kind TEXT CHECK (kind IN ('체크','신용')),
  status TEXT NOT NULL, ord INTEGER, color TEXT, ink TEXT, pool TEXT, bank TEXT, grp TEXT, fee INTEGER, note TEXT,
  source_text TEXT, checked_at TEXT, checked_by TEXT
);
CREATE TABLE card_says (card_id TEXT REFERENCES cards(id), say TEXT, PRIMARY KEY (card_id, say));
CREATE TABLE card_packs (card_id TEXT REFERENCES cards(id), pack_id TEXT, label TEXT, PRIMARY KEY (card_id, pack_id));
CREATE TABLE pool_tiers (pool TEXT, card_id TEXT REFERENCES cards(id), perf_from INTEGER, perf_to INTEGER, lim INTEGER,
  PRIMARY KEY (pool, perf_from));
CREATE TABLE benefits (
  id TEXT PRIMARY KEY, card_id TEXT NOT NULL REFERENCES cards(id), ord INTEGER,
  {(","+chr(10)+"  ").join(f"{q(n)} {t}" for n, t in BENEFIT_COLS)}
);
CREATE TABLE benefit_cnt_ids (benefit_id TEXT REFERENCES benefits(id), shares_with TEXT REFERENCES benefits(id));
CREATE TABLE benefit_ex_cats (benefit_id TEXT REFERENCES benefits(id), cat TEXT);
CREATE TABLE benefit_nostack (benefit_id TEXT REFERENCES benefits(id), cat TEXT);  -- 같이 안 되는 분류
CREATE TABLE perf_exclude (card_id TEXT PRIMARY KEY REFERENCES cards(id), cats TEXT, re TEXT, why TEXT);
CREATE TABLE perf_rules (card_id TEXT REFERENCES cards(id), ord INTEGER, rule TEXT);
CREATE TABLE categories (word TEXT PRIMARY KEY, cat TEXT NOT NULL);
CREATE TABLE aliases (word TEXT PRIMARY KEY, merch TEXT NOT NULL);
CREATE INDEX benefits_card ON benefits(card_id);
CREATE INDEX benefits_cat ON benefits(cat);
"""


def boolint(v):
    return 1 if v is True else (0 if v is False else v)


def export(path):
    cards, issuers, dic = load_all()
    if os.path.exists(path):
        os.remove(path)
    db = sqlite3.connect(path)
    db.execute("PRAGMA foreign_keys = ON")
    db.executescript(SCHEMA)
    db.executemany("INSERT INTO issuers VALUES (?,?,?,?,?,?)",
                   [(x["name"], x.get("kr"), x.get("badge"), x.get("color"), x.get("ink"), x.get("logo")) for x in issuers])
    known = {n for n, _ in BENEFIT_COLS} | LIST_FIELDS | {"id"}
    for c in cards:
        s = c.get("source") or {}
        db.execute("INSERT INTO cards VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                   (c["id"], c["name"], c.get("short"), c["issuer"], c.get("kind"), c.get("status"), c.get("order"),
                    c.get("color"), c.get("ink"), c.get("pool"), c.get("bank"), c.get("group"), c.get("fee"), c.get("note"),
                    s.get("text"), s.get("checked_at"), s.get("checked_by")))
        db.executemany("INSERT INTO card_says VALUES (?,?)", [(c["id"], x) for x in c.get("say") or []])
        db.executemany("INSERT INTO card_packs VALUES (?,?,?)", [(c["id"], p["id"], p.get("label")) for p in c.get("packs") or []])
        for pool, tiers in (c.get("pools") or {}).items():
            db.executemany("INSERT INTO pool_tiers VALUES (?,?,?,?,?)", [(pool, c["id"], lo, hi, lim) for lo, hi, lim in tiers])
        pe = c.get("perf_exclude")
        if pe:
            db.execute("INSERT INTO perf_exclude VALUES (?,?,?,?)", (c["id"], ",".join(pe.get("cats") or []), pe.get("re"), pe.get("why")))
        db.executemany("INSERT INTO perf_rules VALUES (?,?,?)", [(c["id"], i, t) for i, t in enumerate(c.get("perf_rules") or [])])
        for i, b in enumerate(c.get("benefits") or []):
            extra = set(b) - known
            if extra:  # 새 필드를 만들었는데 SQL 열이 없으면 여기서 알려줘요
                raise SystemExit(f"✗ {b['id']}: SQL 열이 없는 필드 {sorted(extra)} → export_sql.py BENEFIT_COLS에 추가해 주세요")
            cols = ["id", "card_id", "ord"] + [n for n, _ in BENEFIT_COLS]
            # pack이 여러 개(목록)면 "TO,TL"처럼 쉼표로 이어서 한 칸에 넣어요
            vals = [b["id"], c["id"], i] + [",".join(b[n]) if n == "pack" and isinstance(b.get(n), list) else boolint(b.get(n)) for n, _ in BENEFIT_COLS]
            db.execute(f"INSERT INTO benefits ({','.join(q(x) for x in cols)}) VALUES ({','.join('?' * len(cols))})", vals)
    # 목록 필드는 혜택을 다 넣은 뒤에 (서로 가리키니까)
    for c in cards:
        for b in c.get("benefits") or []:
            db.executemany("INSERT INTO benefit_cnt_ids VALUES (?,?)", [(b["id"], x) for x in b.get("cnt_ids") or []])
            db.executemany("INSERT INTO benefit_ex_cats VALUES (?,?)", [(b["id"], x) for x in b.get("ex_cats") or []])
            db.executemany("INSERT INTO benefit_nostack VALUES (?,?)", [(b["id"], x) for x in b.get("nostack") or []])
    db.executemany("INSERT INTO categories VALUES (?,?)", list(dic["categories"].items()))
    db.executemany("INSERT INTO aliases VALUES (?,?)", list(dic["aliases"].items()))
    bad = db.execute("PRAGMA foreign_key_check").fetchall()
    if bad:
        raise SystemExit(f"✗ 서로 가리키는 값이 안 맞아요: {bad[:5]}")
    db.commit()
    n = db.execute("SELECT (SELECT count(*) FROM cards), (SELECT count(*) FROM benefits)").fetchone()
    db.close()
    return n


def main():
    with open(os.path.join(ROOT, "data", "schema.sql"), "w", encoding="utf-8") as f:
        f.write(SCHEMA)
    if "--schema" in sys.argv:
        print("✓ data/schema.sql 다시 썼어요")
        return
    os.makedirs(os.path.join(ROOT, "build"), exist_ok=True)
    path = os.path.join(ROOT, "build", "cards.sqlite")
    cards, bens = export(path)
    print(f"✓ SQL로 옮기기 성공: 카드 {cards}장 · 혜택 {bens}개 → {os.path.relpath(path, ROOT)}")


if __name__ == "__main__":
    main()
