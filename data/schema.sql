-- 카드 혜택 데이터 SQL 설계도 (tools/export_sql.py가 만들어요. 원본은 data/cards/)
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
  "grp" TEXT,
  "cat" TEXT NOT NULL,
  "merch" TEXT NOT NULL,
  "typ" TEXT NOT NULL,
  "rate" REAL,
  "fixed" INTEGER,
  "min" INTEGER,
  "under" INTEGER,
  "per_max" INTEGER,
  "day_lim" INTEGER,
  "mon_lim" INTEGER,
  "day_cnt" INTEGER,
  "mon_cnt" INTEGER,
  "q_cnt" INTEGER,
  "yr_cnt" INTEGER,
  "mon_cnt_sal" INTEGER,
  "yr_cnt_sal" INTEGER,
  "pool" TEXT,
  "pool2" TEXT,
  "perf" TEXT,
  "perf_below" INTEGER,
  "perf_sal_free" TEXT,
  "date" TEXT,
  "from" TEXT,
  "until" TEXT,
  "pay" TEXT,
  "stack" TEXT,
  "etc" TEXT,
  "check" TEXT,
  "all" INTEGER,
  "online" INTEGER,
  "noperf" INTEGER,
  "pack" TEXT,
  "src" TEXT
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
