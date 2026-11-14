"""
카드 데이터 검사 — data/cards/ 의 카드 파일에 실수가 없는지 확인해요.

실행 방법 (저장소 맨 바깥에서)
  python3 tools/check_data.py
  → ✗(오류)가 하나라도 있으면 실패(종료 코드 1). GitHub Actions가 PR마다 돌려요.
  → ⚠(경고)는 실패시키지 않아요. 한 번 보고 괜찮으면 넘어가도 돼요.

검사 항목은 예전에 실제로 생겼거나 생길 뻔한 실수들이에요. 새 실수 유형이 생기면 여기에 규칙을 추가해 주세요.
"""
import os
import re
import sys
from datetime import date, datetime

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_data import ROOT, load_all  # noqa: E402

# 혜택 유형. 아래 넷은 금액 계산을 안 해요 (js/calc.js의 NOT_CALC와 같아야 해요)
TYPES = {"캐시백", "청구할인", "현장할인", "즉시할인", "정액", "포인트적립", "환급할인", "적립", "할인", "결제일할인",
         "가격고정", "무료제공", "멤버십", "수수료면제"}
STATUS = {"초안", "AI 초안", "검수 중", "공개", "단종"}
KINDS = {"체크", "신용"}
# 숫자여야 하는 필드 (원·횟수)
INT_FIELDS = ["fixed", "min", "under", "per_max", "day_lim", "mon_lim", "day_cnt", "mon_cnt", "q_cnt", "yr_cnt",
              "mon_cnt_sal", "yr_cnt_sal", "perf_below", "max_qty"]
# 알고 있는 필드. 처음 보는 필드는 오타일 수 있어서 경고해요 (새 필드를 만들었으면 여기와 data/README.md에 추가)
KNOWN = {"id", "grp", "cat", "merch", "typ", "rate", "pool", "pool2", "cnt_ids", "perf", "perf_sal_free", "date",
         "from", "until", "pay", "stack", "nostack", "etc", "check", "all", "online", "ex_cats", "noperf", "src"} | set(INT_FIELDS)
CARD_KNOWN = {"id", "order", "status", "name", "short", "color", "ink", "pool", "bank", "issuer", "kind", "group", "fee",
              "note", "source", "perf_exclude", "perf_rules", "pools", "benefits", "_path"}
# 2026-11 나라사랑카드 전용으로 바꾸면서 앱에서 없앤 필드. 적혀 있으면 앱이 무시해서 계산이 틀리니까 오류로 알려줘요
REMOVED = {"pack": "서비스팩(pack)", "packs": "서비스팩 목록(packs)", "say": "카드 별명(say)"}
# 사전에 없어도 되는 분류 (화면 아이콘·테마로만 쓰여요)
EXTRA_CATS = {"전체", "바우처", "금융", "쿠폰", "쇼핑"}
PERF_RE = re.compile(r"^\d+만원 이상\*?$")
# 앱이 따로 처리하는 실적 조건 (calc.js checkPerf: 군 급여이체·현역병)
PERF_SPECIAL = re.compile(r"급여이체|현역")
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
# calc.js checkDate가 계산할 수 있는 날짜 조건
DATE_OK = re.compile(r"^(주말|평일|[월화수목금토일]\s*~\s*[월화수목금토일](요일)?|[월화수목금토일]([·,]\s*[월화수목금토일])*\s*요일|.*10일.*|.*국군의날.*)$")
norm = lambda s: re.sub(r"[\s·,./()\-]", "", str(s or "")).lower()


class Report:
    def __init__(self):
        self.err, self.warn = [], []

    def e(self, where, msg):
        self.err.append(f"✗ {where}: {msg}")

    def w(self, where, msg):
        self.warn.append(f"⚠ {where}: {msg}")


def check(cards, issuers, dic, r):
    issuer_names = {x["name"] for x in issuers}
    cats = set(dic["categories"].values()) | EXTRA_CATS
    card_ids, names, ben_ids, pool_owner = {}, {}, {}, {}

    for c in cards:
        where = c.get("id") or c["_path"]
        # --- 카드 정보 ---
        for k in ("id", "name", "short", "issuer", "kind", "status"):
            if not c.get(k):
                r.e(where, f"카드에 '{k}'가 없어요")
        for k in c:
            if k not in CARD_KNOWN:
                r.w(where, f"처음 보는 카드 필드 '{k}' (오타 아닌지)")
        fname = os.path.splitext(os.path.basename(c["_path"]))[0]
        if c.get("id") and c["id"] != fname:
            r.e(where, f"카드 id와 파일 이름이 달라요 (파일: {fname}.json)")
        if c.get("id") and not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", c["id"]):
            r.e(where, "카드 id는 영어 소문자·숫자·하이픈만 (예: hana-jade-classic)")
        if c.get("id") in card_ids:
            r.e(where, f"카드 id가 {card_ids[c['id']]}와 겹쳐요")
        card_ids[c.get("id")] = c["_path"]
        if c.get("name") in names:
            r.e(where, f"카드 이름 '{c['name']}'이 {names[c['name']]}와 겹쳐요")
        names[c.get("name")] = c["_path"]
        if c.get("issuer") and c["issuer"] not in issuer_names:
            r.e(where, f"카드사 '{c['issuer']}'가 data/issuers.json에 없어요")
        if c.get("kind") and c["kind"] not in KINDS:
            r.e(where, f"kind는 체크·신용 중 하나예요 (지금: {c['kind']})")
        if c.get("status") and c["status"] not in STATUS:
            r.e(where, f"status는 {', '.join(sorted(STATUS))} 중 하나예요")
        src = c.get("source") or {}
        if c.get("status") == "공개" and not src.get("text"):
            r.e(where, "공개 카드는 source.text(출처)가 있어야 해요")
        if src.get("checked_at"):
            try:
                age = (date.today() - datetime.strptime(src["checked_at"], "%Y-%m-%d").date()).days
                if age > 365:
                    r.w(where, f"마지막 확인이 {age}일 전이에요. 카드사 자료를 다시 확인해 주세요")
            except ValueError:
                r.e(where, "source.checked_at은 2026-10-21 형식이에요")
        pe = c.get("perf_exclude")
        if pe and pe.get("re"):
            try:
                re.compile(pe["re"])
            except re.error as ex:
                r.e(where, f"perf_exclude.re 정규식 오류: {ex}")
        if pe:
            for cat in pe.get("cats") or []:
                if cat not in cats:
                    r.e(where, f"perf_exclude의 분류 '{cat}'가 사전에 없어요")
        # --- 통합한도 ---
        pools = c.get("pools") or {}
        for p, tiers in pools.items():
            if p in pool_owner:
                r.e(where, f"통합한도 이름 '{p}'가 {pool_owner[p]} 카드와 겹쳐요. 카드 약자를 붙여 주세요 (예: IBK_PX소액)")
            pool_owner[p] = c.get("id")
            prev_hi = None
            for t in tiers:
                if not (isinstance(t, list) and len(t) == 3):
                    r.e(where, f"통합한도 '{p}' 구간은 [실적 이상, 실적 미만(또는 null), 한도] 3개예요")
                    continue
                lo, hi, lim = t
                if hi is not None and hi <= lo:
                    r.e(where, f"통합한도 '{p}' 구간 {t}: 미만 값이 이상 값보다 커야 해요")
                if prev_hi is not None and lo != prev_hi:
                    r.w(where, f"통합한도 '{p}' 구간 사이가 비거나 겹쳐요 ({prev_hi} → {lo})")
                prev_hi = hi
        if c.get("pool") and c["pool"] not in pools:
            r.e(where, f"카드 통합한도 '{c['pool']}'가 이 카드 pools에 없어요")
        used = set()
        for k in ("packs", "say"):
            if k in c:
                r.e(where, f"{REMOVED[k]}은 앱에서 없앴어요 (2026-11). 카드 파일에서 빼 주세요")
        ids_here = {b.get("id") for b in c.get("benefits") or []}
        if c.get("status") == "공개" and not c.get("benefits"):
            r.e(where, "공개 카드인데 혜택이 없어요")

        # --- 혜택 줄 ---
        for b in c.get("benefits") or []:
            bw = f"{where} {b.get('id', '?')}"
            for k in ("id", "cat", "merch", "typ"):
                if b.get(k) in (None, ""):
                    r.e(bw, f"'{k}'가 없어요")
            if b.get("card"):
                r.e(bw, "혜택에 card를 적지 마세요 (파일이 곧 카드라서 자동으로 붙어요)")
            for k in b:
                if k not in KNOWN and k != "card":
                    r.w(bw, f"처음 보는 필드 '{k}' (오타 아닌지, 새 필드면 check_data.py KNOWN에 추가)")
            if b.get("id") in ben_ids:
                r.e(bw, f"혜택 id가 {ben_ids[b['id']]}와 겹쳐요")
            ben_ids[b.get("id")] = where
            if b.get("typ") and b["typ"] not in TYPES:
                r.e(bw, f"혜택유형 '{b['typ']}'를 몰라요 ({', '.join(sorted(TYPES))})")
            if b.get("cat") and b["cat"] not in cats:
                close = [x for x in cats if norm(b["cat"]) in norm(x) or norm(x) in norm(b["cat"])]
                r.e(bw, f"분류 '{b['cat']}'가 사전에 없어요" + (f". 혹시 {close[0]}?" if close else ". data/dictionary.json에 단어를 추가하거나 기존 분류를 쓰세요"))
            if "rate" in b:
                if not isinstance(b["rate"], (int, float)) or not (0 < b["rate"] <= 1):
                    r.e(bw, f"rate {b['rate']} → 0~1 사이여야 해요 (10%면 0.1)")
            if "rate" in b and "fixed" in b:
                r.w(bw, "rate와 fixed가 둘 다 있어요. 보통 하나만 써요")
            if b.get("typ") in TYPES - {"가격고정", "무료제공", "멤버십", "수수료면제"} and "rate" not in b and "fixed" not in b:
                r.e(bw, "계산하는 혜택인데 rate(할인율)도 fixed(정액)도 없어요")
            for k in INT_FIELDS:
                if k in b and (not isinstance(b[k], int) or isinstance(b[k], bool) or b[k] < 0):
                    r.e(bw, f"{k}는 0 이상의 정수예요 (지금: {b[k]!r})")
            perf = b.get("perf")
            if perf and perf != "없음" and not PERF_RE.match(perf):
                if re.search(r"\d+만원\s*이상", perf):
                    r.e(bw, f"perf '{perf}' → '30만원 이상'처럼 써야 계산돼요 (띄어쓰기·앞뒤 글자 확인)")
                elif b.get("typ") not in ("가격고정", "무료제공", "멤버십", "수수료면제") and not PERF_SPECIAL.search(perf):
                    r.w(bw, f"perf '{perf}'는 계산이 안 돼서 '실적 조건 확인 필요'로 보여요")
            if b.get("perf_below") and perf and PERF_RE.match(perf):
                need = int(re.match(r"\d+", perf).group()) * 10000
                if b["perf_below"] <= need:
                    r.e(bw, f"perf_below({b['perf_below']})가 실적 조건({need})보다 커야 해요")
            for k in ("pool", "pool2"):
                if b.get(k):
                    used.add(b[k])
                    if b[k] not in pools:
                        r.e(bw, f"{k} '{b[k]}'가 이 카드 pools에 없어요" + (f" (있는 것: {', '.join(pools)})" if pools else ""))
            for x in b.get("cnt_ids") or []:
                if x not in ids_here:
                    r.e(bw, f"cnt_ids의 '{x}'가 이 카드 혜택에 없어요")
            if "pack" in b:
                r.e(bw, f"{REMOVED['pack']}은 앱에서 없앴어요 (2026-11). 이 줄에서 빼 주세요")
            # date: 앱(calc.js checkDate)이 알아듣는 형식만. 모르는 문구는 "항상 적용"으로 계산돼서 위험해요
            if b.get("date") and not DATE_OK.match(str(b["date"])):
                r.e(bw, f"date '{b['date']}'를 앱이 몰라요 (주말·평일·월~목·금~일·수요일·매월 10일·10일 외·국군의날(10/1)·현충일(6/6) 형식)")
            for k in ("from", "until"):
                if b.get(k) and not DATE_RE.match(str(b[k])):
                    r.e(bw, f"{k}는 2026-12-31 형식이에요")
            if b.get("from") and b.get("until") and b["from"] > b["until"]:
                r.e(bw, "from이 until보다 늦어요")
            if b.get("until") and b["until"] < date.today().isoformat():
                r.w(bw, f"until {b['until']}이 지났어요. 끝난 혜택이면 지우거나 새 혜택으로 바꿔 주세요")
            if (b.get("online") or b.get("ex_cats")) and not b.get("all"):
                r.e(bw, "online·ex_cats는 all(모든 가맹점) 혜택에만 써요")
            for x in b.get("ex_cats") or []:
                if x not in cats:
                    r.e(bw, f"ex_cats의 '{x}'가 사전에 없어요")
            if (b.get("rate") or 0) >= 0.3 and not any(b.get(k) for k in ("mon_lim", "per_max", "pool", "day_lim", "mon_cnt", "yr_cnt", "day_cnt")):
                r.w(bw, f"할인율 {round(b['rate']*100)}%인데 한도가 없어요. 정말 한도가 없나요?")
        for p in pools:
            if p not in used and p != c.get("pool"):
                r.w(where, f"통합한도 '{p}'를 쓰는 혜택이 없어요")

    # --- 사전 ---
    all_merch = " ".join(norm(b.get("merch")) for c in cards for b in c.get("benefits") or [])
    card_names = {norm(c.get("short")) for c in cards} | {norm(c.get("name")) for c in cards}
    for word, target in dic["aliases"].items():
        if norm(target) in card_names:
            continue
        if norm(target) not in all_merch and target not in dic["categories"].values() and norm(target) not in {norm(k) for k in dic["categories"]}:
            r.w(f"aliases '{word}'", f"'{target}'라고 적힌 가맹점이 없어요. 다른 카드가 다르게 적었으면 그 카드에서 안 잡혀요 (예: '아시아나항공' vs '아시아나')")
    for word in dic["categories"]:
        if word != word.lower():
            r.e(f"categories '{word}'", "단어는 소문자로 적어요 (앱이 소문자로 바꿔서 찾아요)")


def check_filenames(r):
    """한글 파일 이름이 한 가지 방식(NFC)으로 저장됐는지 검사해요.

    왜 필요한가요?
      맥에서 GitHub 웹으로 올리면 한글 이름이 'ㄴ+ㅏ+ㄹ…'처럼 자모가 풀린 방식(NFD)으로 저장될 때가 있어요.
      눈으로는 같은 이름이지만 컴퓨터에는 다른 이름이라서,
        - 같은 이름 파일이 두 개 생기거나 (예전 docs/변경이력.xlsx)
        - build_data.py가 엑셀을 만들 때마다 새 파일이 하나 더 생기거나
        - 압축·전송 중에 '#U1102…'처럼 이름이 깨져요.
      그래서 레포의 모든 파일 이름은 NFC로 맞춰요. 고치는 법: git mv "옛 이름" "새 이름"
    """
    import subprocess, unicodedata
    try:
        out = subprocess.run(["git", "ls-files", "-z"], cwd=ROOT, capture_output=True, text=True, check=True).stdout
        files = [f for f in out.split("\0") if f]
    except (OSError, subprocess.CalledProcessError):
        return   # git이 없는 곳(압축 파일 등)에서는 건너뛰어요
    seen = {}
    for f in files:
        nfc = unicodedata.normalize("NFC", f)
        if f != nfc:
            r.e(f"파일 이름 '{nfc}'", "한글이 자모로 풀린 방식(NFD)으로 저장돼 있어요. NFC 이름으로 git mv 해 주세요")
        if nfc in seen and seen[nfc] != f:
            r.e(f"파일 이름 '{nfc}'", "눈으로는 같은 이름인 파일이 두 개 있어요. 하나만 남겨 주세요")
        seen[nfc] = f


def main():
    cards, issuers, dic = load_all()
    r = Report()
    check(cards, issuers, dic, r)
    check_filenames(r)
    for m in r.warn:
        print(m)
    for m in r.err:
        print(m)
    n = sum(len(c.get("benefits") or []) for c in cards)
    print(f"\n카드 {len(cards)}장 · 혜택 {n}개 검사 → 오류 {len(r.err)}개, 경고 {len(r.warn)}개")
    sys.exit(1 if r.err else 0)


if __name__ == "__main__":
    main()
