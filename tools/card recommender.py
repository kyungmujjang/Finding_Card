"""
나라사랑카드 추천 프로그램 v0.1
- 혜택 데이터(엑셀)를 읽어서, "스타벅스 15000" 같은 입력에 대해 카드별 예상 혜택을 계산하고 추천합니다.

실행 방법
  python card_recommender.py            # 직접 입력 모드
  python card_recommender.py --demo     # 예시 시나리오 실행
  python card_recommender.py --date 2026-10-01   # 날짜를 바꿔서 실행 (국군의날 테스트 등)

필요한 것: pip install openpyxl
"""
import os
import re
import sys
import json
import datetime
from collections import defaultdict
from openpyxl import load_workbook

# ==========================================================
# 1. 사용자 정보 (가상의 값 - 여기만 바꾸면 됩니다)
# ==========================================================
PROFILE = {
    "급여이체": "KB",  # 군 급여를 받는 은행 ("KB", "하나", "신한")
    "지난달실적": {     # 각 카드의 지난달 사용금액 (원)
        "신한 나라사랑": 300000,
        "하나 나라사랑": 200000,
        "KB국민 나라사랑": 150000,
    },
}
DATA_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "나라사랑카드_혜택데이터.xlsx")
USAGE_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "usage.json")  # 이번 달 혜택 사용 기록 (한도 계산용)

# 사람들이 줄여 말하는 표현 → 엑셀에 적힌 가맹점 이름
ALIASES = {
    "스벅": "스타벅스", "넷플": "넷플릭스", "배민": "배달의민족", "배달의 민족": "배달의민족",
    "맥날": "맥도날드", "씨유": "CU", "지에스": "GS25", "피엑스": "PX", "군마트": "PX",
    "유튜브": "유튜브 프리미엄", "카카오택시": "카카오T", "씨지비": "CGV", "와우": "쿠팡와우",
    "웹툰": "네이버웹툰", "예스24": "YES24", "아웃백스테이크": "아웃백",
}
SPECIAL_DAYS = [(10, 1), (6, 6)]  # 국군의날, 현충일
NOT_CALCULABLE = {"가격고정", "무료제공", "멤버십", "수수료면제"}

# ==========================================================
# 2. 엑셀 읽기
# ==========================================================
HEADER_KEYS = {
    "혜택ID": "id", "카드": "card", "서비스그룹": "grp", "사용처카테고리": "cat", "세부 가맹점": "merch",
    "혜택유형": "typ", "할인율": "rate", "정액할인(원)": "fixed", "건당 최소결제(원)": "min",
    "건당 결제미만(원)": "under", "1회 최대혜택(원)": "per_max", "일 한도(원)": "day_lim",
    "일 횟수": "day_cnt", "월 개별한도(원)": "mon_lim", "월 횟수": "mon_cnt", "연 횟수": "yr_cnt",
    "통합한도그룹": "pool", "전월실적조건": "perf", "적용 날짜": "date", "결제방식 조건": "pay",
    "중복·연계": "stack", "기타조건": "etc", "확인필요": "check", "출처": "src",
}


def load_data(path):
    wb = load_workbook(path, data_only=True)

    ws = wb["혜택목록"]
    headers = [str(c.value).replace("\n", "") for c in ws[1]]
    keys = [HEADER_KEYS.get(h, h) for h in headers]
    benefits = [dict(zip(keys, row)) for row in ws.iter_rows(min_row=2, values_only=True) if row[0]]

    pools = defaultdict(list)  # 통합한도 그룹 → [(실적 이상, 실적 미만, 한도)]
    for g, _card, lo, hi, lim, *_ in wb["통합한도"].iter_rows(min_row=2, values_only=True):
        if g and lim is not None:
            pools[g].append((lo or 0, hi, lim))

    categories = {}  # 표현 → 카테고리
    for cat, words in wb["카테고리사전"].iter_rows(min_row=2, values_only=True):
        if not cat:
            continue
        categories[cat.lower()] = cat
        for w in str(words).split("←")[0].split(","):
            w = re.sub(r"\(.*?\)", "", w).strip().lower()
            if w:
                categories.setdefault(w, cat)
    return benefits, pools, categories


# ==========================================================
# 3. 입력 해석: "스벅 1만5천원" → ("스타벅스", 15000)
# ==========================================================
def parse_amount(text):
    t = text.replace(",", "").replace("원", "").replace(" ", "")
    m = re.search(r"(\d+(?:\.\d+)?)?만(\d+)?천?|(\d+)천|(\d+)", t)
    if not m:
        return None
    if m.group(4):
        return int(m.group(4))
    if m.group(3):
        return int(m.group(3)) * 1000
    man = float(m.group(1)) if m.group(1) else 1
    rest = int(m.group(2)) * (1000 if "천" in m.group(0) else 1) if m.group(2) else 0
    return int(man * 10000 + rest)


def parse_query(text):
    amount = parse_amount(text)
    place = re.sub(r"[\d,.]+\s*(만|천)?\s*(\d+\s*천)?\s*원?", " ", text).strip()
    place = re.sub(r"(에서|결제|할거야|할 거야|쓸거야|사용)", "", place).strip()
    return place, amount


def find_benefits(place, benefits, categories):
    """사용처에 해당하는 혜택 목록과 매칭 방식('카테고리' 또는 '가맹점')을 돌려줍니다."""
    word = ALIASES.get(place, place)
    w = word.lower()
    cat_names = {b["cat"].lower(): b["cat"] for b in benefits}
    if w in cat_names or (w in categories and categories[w].lower() == w):  # 카테고리 이름 그대로
        cat = categories.get(w, cat_names.get(w))
        return [b for b in benefits if b["cat"] == cat], "카테고리", cat
    brand = [b for b in benefits if w in str(b["merch"]).lower()]
    if brand:
        return brand, "가맹점", word
    if w in categories:  # 동의어 (예: 카페 → 커피)
        cat = categories[w]
        return [b for b in benefits if b["cat"] == cat], "카테고리", cat
    return None, None, word


# ==========================================================
# 4. 혜택 계산
# ==========================================================
def load_usage():
    try:
        with open(USAGE_FILE, encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        return []


def save_usage(usage):
    with open(USAGE_FILE, "w", encoding="utf-8") as f:
        json.dump(usage, f, ensure_ascii=False, indent=1)


def used(usage, today, key, value, period):
    """이번 기간(day/month/year)에 key(id 또는 pool)로 받은 혜택 금액 합과 횟수."""
    prefix = {"day": today.isoformat(), "month": today.isoformat()[:7], "year": today.isoformat()[:4]}[period]
    rows = [u for u in usage if u["date"].startswith(prefix) and u.get(key) == value]
    return sum(u["value"] for u in rows), len(rows)


def check_perf(b, profile):
    """전월실적·급여이체 조건 확인. (통과 여부, 이유)"""
    perf = str(b["perf"] or "없음")
    if perf in ("없음", "None"):
        return True, ""
    if "급여이체" in perf:
        bank = profile["급여이체"]
        ok = bank in b["card"]
        return ok, "" if ok else f"군 급여이체를 {bank}로 받고 있어서 대상 아님"
    m = re.search(r"(\d+)만원 이상", perf)
    if m:
        need = int(m.group(1)) * 10000
        have = profile["지난달실적"].get(b["card"], 0)
        return (have >= need), "" if have >= need else f"지난달 실적 {have:,}원 < {need:,}원"
    return True, f"실적조건 '{perf}' 확인 필요"


def check_date(b, today):
    d = str(b["date"] or "")
    if not d or d == "None":
        return True
    special = (today.month, today.day) in SPECIAL_DAYS
    if "10일" in d:
        return (today.day == 10) != ("외" in d)
    if "국군의날" in d:
        return special != ("외" in d)
    return True


def pool_limit(pools, pool, last_month):
    for lo, hi, lim in pools.get(pool, []):
        if last_month >= lo and (hi is None or last_month < hi):
            return lim
    return 0


def calc(b, amount, today, usage, pools, profile):
    """혜택 1개에 대해 예상 혜택액을 계산. dict로 결과와 이유를 돌려줍니다."""
    r = {"b": b, "value": 0, "why": "", "notes": []}
    ok, why = check_perf(b, profile)
    if not ok:
        r["why"] = why
        return r
    if why:
        r["notes"].append(why)
    if not check_date(b, today):
        r["why"] = f"오늘은 적용 날짜 아님 ({b['date']})"
        return r
    if b["min"] and amount < b["min"]:
        r["why"] = f"건당 {b['min']:,}원 이상만 적용"
        return r
    if b["under"] and amount >= b["under"]:
        r["why"] = f"건당 {b['under']:,}원 미만만 적용"
        return r
    if b["typ"] in NOT_CALCULABLE:
        r["why"] = f"{b['typ']} 혜택 (금액 계산 불가): {b['etc'] or ''}"
        return r

    v = amount * b["rate"] if b["rate"] else (b["fixed"] or 0)
    if b["per_max"]:
        v = min(v, b["per_max"])

    # 횟수 제한
    for period, field in (("day", "day_cnt"), ("month", "mon_cnt"), ("year", "yr_cnt")):
        if b[field]:
            _, cnt = used(usage, today, "id", b["id"], period)
            if cnt >= b[field]:
                r["why"] = f"횟수 소진 ({ {'day':'일','month':'월','year':'연'}[period]} {b[field]}회)"
                return r
    # 금액 한도
    caps = []
    if b["day_lim"]:
        caps.append(b["day_lim"] - used(usage, today, "id", b["id"], "day")[0])
    if b["mon_lim"]:
        caps.append(b["mon_lim"] - used(usage, today, "id", b["id"], "month")[0])
    if b["pool"]:
        lim = pool_limit(pools, b["pool"], profile["지난달실적"].get(b["card"], 0))
        left = lim - used(usage, today, "pool", b["pool"], "month")[0]
        caps.append(left)
        r["notes"].append(f"{b['pool']} 한도 잔여 {max(left,0):,}원")
    if caps:
        v = min(v, max(min(caps), 0))
    r["value"] = int(v)
    if r["value"] == 0:
        r["why"] = "한도 소진"
    if b["pay"]:
        r["notes"].append(f"조건: {b['pay']}")
    if b["check"]:
        r["notes"].append(f"확인 필요: {b['check']}")
    return r


def best_for_card(results, amount, today, usage, pools, profile):
    """카드 1장의 최적 조합. 중복 가능한 즉시할인은 다른 혜택과 합산."""
    best = max(results, key=lambda r: r["value"])
    combo = [best] if best["value"] > 0 else []
    for s in results:
        if s["value"] > 0 and s["b"]["typ"] in ("즉시할인", "현장할인") and "중복 가능" in str(s["b"]["stack"] or ""):
            others = [calc(r["b"], amount - s["value"], today, usage, pools, profile)
                      for r in results if r["b"]["id"] != s["b"]["id"]]
            other = max(others, key=lambda r: r["value"], default=None)
            total = s["value"] + (other["value"] if other else 0)
            if total > sum(c["value"] for c in combo):
                combo = [s] + ([other] if other and other["value"] > 0 else [])
    return combo


# ==========================================================
# 5. 추천
# ==========================================================
def recommend(text, data, today, usage, profile=PROFILE, show=True):
    benefits, pools, categories = data
    place, amount = parse_query(text)
    out = []
    if amount is None:
        amount = 10000
        out.append("  (금액이 없어서 1만원 기준으로 계산했어요)")
    found, mode, label = find_benefits(place, benefits, categories)
    head = f"\n🔎 '{text}' → {label} {amount:,}원  [{today.isoformat()}]"
    if not found:
        msg = "모르는 사용처예요. 카테고리사전에 추가해주세요." if mode is None and label.lower() not in categories \
            else "세 카드 모두 혜택이 없어요. 아무 카드나 쓰셔도 돼요."
        if show:
            print(head + "\n  " + msg)
        return None

    by_card = defaultdict(list)
    for b in found:
        by_card[b["card"]].append(calc(b, amount, today, usage, pools, profile))
    ranking = []
    for card in PROFILE["지난달실적"]:
        results = by_card.get(card)
        if not results:
            ranking.append((card, 0, [], "해당 혜택 없음"))
            continue
        combo = best_for_card(results, amount, today, usage, pools, profile)
        total = sum(c["value"] for c in combo)
        reason = "" if combo else " / ".join(dict.fromkeys(r["why"] for r in results if r["why"]))
        ranking.append((card, total, combo, reason))
    ranking.sort(key=lambda x: -x[1])

    if show:
        print(head)
        for line in out:
            print(line)
        top = ranking[0][1]
        for i, (card, total, combo, reason) in enumerate(ranking):
            medal = "👑" if total == top and total > 0 else "  "
            if total > 0:
                ids = " + ".join(f"{c['b']['id']} {c['b']['merch'][:14]} {c['b']['rate'] and f'{c['b']['rate']:.0%}' or ''}"
                                 for c in combo)
                print(f" {medal} {card:<12} {total:>7,}원  ({ids})")
                for c in combo:
                    for n in c["notes"]:
                        print(f"        · {n}")
            else:
                print(f"    {card:<12} {'0':>7}원  ({reason})")
        if top == 0:
            print("  → 받을 수 있는 혜택이 없어요.")
    return ranking


def record(ranking, today, usage):
    """1위 카드로 결제했다고 기록 (한도 차감용)."""
    if not ranking or ranking[0][1] == 0:
        return
    for c in ranking[0][2]:
        usage.append({"date": today.isoformat(), "card": c["b"]["card"], "id": c["b"]["id"],
                      "pool": c["b"]["pool"], "value": c["value"]})
    save_usage(usage)


# ==========================================================
# 6. 실행
# ==========================================================
def main():
    today = datetime.date.today()
    if "--date" in sys.argv:
        today = datetime.date.fromisoformat(sys.argv[sys.argv.index("--date") + 1])
    data = load_data(DATA_FILE)

    if "--demo" in sys.argv:
        usage = []
        print("=" * 60 + "\n[가상 프로필]", PROFILE, "\n" + "=" * 60)
        for q in ["스타벅스 15000", "스벅 5000원", "넷플릭스 13500", "CU 5000", "PX 120000",
                  "PX 8000", "택시 12000", "에버랜드 6만원", "주유 50000"]:
            recommend(q, data, today, usage)
        print("\n" + "=" * 60 + "\n[한도 소진 테스트] 6일 동안 매일 CU에서 6,000원 결제 (1위 카드로 결제했다고 기록)")
        start = today.replace(day=12)
        for i in range(6):
            day = start + datetime.timedelta(days=i)
            record(recommend("CU 6000", data, day, usage, show=(i in (0, 4, 5))), day, usage)
            if i in (1, 2, 3):
                print(f"\n  ... {day.isoformat()} 결제 기록됨")
        print("\n" + "=" * 60 + "\n[국군의날 테스트]")
        recommend("CU 10000", data, datetime.date(today.year, 10, 1), [])
        return

    usage = load_usage()
    print("사용처와 금액을 입력하세요 (예: 스타벅스 15000). 끝내려면 q")
    while True:
        text = input("\n> ").strip()
        if text in ("q", "quit", "종료"):
            break
        ranking = recommend(text, data, today, usage)
        if ranking and ranking[0][1] > 0 and input("  1위 카드로 결제했나요? (y/n) ").lower() == "y":
            record(ranking, today, usage)
            print("  기록했어요. 한도에 반영됩니다.")


if __name__ == "__main__":
    main()
