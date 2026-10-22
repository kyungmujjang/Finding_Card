#!/usr/bin/env python3
"""PDF 자동 대조 — 카드 파일의 숫자·가맹점 이름이 원본 PDF에 실제로 있는지 컴퓨터가 찾아봐요.

실행 (저장소 맨 바깥에서):
    pip install pdfplumber                     # 처음 한 번 (없으면 pdftotext를 써요)
    python3 tools/verify_pdf.py                # 공개 전 카드 전체
    python3 tools/verify_pdf.py hyundai-teens  # 카드 하나만 (카드 id)

왜 필요한가요?
  AI가 PDF를 읽고 만든 카드 파일은 숫자를 잘못 옮기거나, PDF에 없는 숫자를 지어낼 수 있어요.
  사람이 543줄을 전부 PDF와 대조하기는 힘들어서, 먼저 컴퓨터가 "이 숫자가 PDF 어딘가에 있는지"를 찾아요.
    ✅ 모두 찾음      → 사람은 훑어보기만
    ⚠️ 이름 못 찾음   → 가맹점 이름이 PDF와 다르게 적혔을 수 있어요 (줄임말·띄어쓰기 등)
    ❌ 숫자 못 찾음   → PDF에 없는 숫자예요. 환산한 값(마일리지 등)이거나 잘못 옮긴 값이라 꼭 확인

한계 (꼭 알아 두세요):
  "5%"가 PDF에 있는지만 봐요. 그 5%가 이 가맹점의 것인지, 실적 구간이 맞는지는 몰라요.
  그래서 ✅여도 '검수 끝'이 아니에요. 사람이 볼 곳의 순서를 정해 주는 도구예요.

PDF 글자는 처음 한 번 뽑아서 build/pdf_text/에 저장해 둬요 (build/는 git에 안 올려요).
"""
import glob
import hashlib
import json
import os
import re
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, "build", "pdf_text")
PUBLISHED = {"공개", "단종"}
# 금액 계산을 안 하는 혜택 유형 (calc.js NOT_CALC와 같게). 숫자 대신 가맹점 이름만 확인해요.
NOT_CALC = {"가격고정", "무료제공", "멤버십", "수수료면제"}
# 가맹점 이름에서 떼어 내는 말 (PDF에는 "학원/유치원 업종"처럼 다르게 적혀 있어서 그대로 찾으면 못 찾아요)
DROP_WORDS = ["업종", "정기결제", "정기 결제", "자동납부", "이동통신 요금", "통신 요금", "렌탈·구독료", "렌탈 요금", "신차 구매",
              "(온라인)", "(오프라인)", "(온·오프라인)", "등"]


def pdf_path_of(card):
    """카드 source.text에 적힌 PDF 경로 (예: data/현대카드/the Green Edition4.pdf)"""
    # 파일 이름에 괄호가 들어갈 수 있어서 (예: "ZERO Up(할인형).pdf") ".pdf"까지 통째로 잡아요
    m = re.search(r"data/[^,]+?\.pdf", (card.get("source") or {}).get("text", ""))
    return os.path.join(ROOT, m.group(0)) if m else None


def pdf_text(path):
    """PDF 글자 뽑기 (캐시). pdfplumber가 있으면 그걸, 없으면 pdftotext를 써요."""
    os.makedirs(CACHE, exist_ok=True)
    key = hashlib.md5(open(path, "rb").read()).hexdigest()   # 같은 PDF는 이름이 달라도 한 번만 뽑아요
    cp = os.path.join(CACHE, key + ".txt")
    if os.path.exists(cp):
        return open(cp, encoding="utf-8").read()
    text = ""
    try:
        import pdfplumber
        with pdfplumber.open(path) as pdf:
            text = "\n".join((pg.extract_text() or "") for pg in pdf.pages)
    except ImportError:
        text = subprocess.run(["pdftotext", "-layout", path, "-"], capture_output=True, text=True).stdout
    open(cp, "w", encoding="utf-8").write(text)
    return text


def benefit_part(text):
    """PDF에서 '혜택 설명' 부분만 잘라요.

    상품설명서 앞뒤에는 리볼빙 수수료율(연 17%), 연체 금리, 가족카드 연회비 같은 숫자가 많아요.
    전체에서 찾으면 "7%"처럼 흔한 숫자를 엉뚱한 곳에서 찾아 버려서, 틀린 할인율도 ✅가 돼요.
    그래서 앞쪽 공통 안내(맨 끝이 '금융사기 피해를 주의하세요' 문단)가 끝난 뒤부터
    '이용대금·수수료율' 같은 뒷부분 직전까지만 봐요.
    ('주요 혜택' 제목으로 자르지 않는 이유: 글꼴 문제로 제목 글자가 안 뽑히는 PDF가 있어요)
    못 자르면(형식이 다른 안내장 등) 전체를 그대로 써요.
    """
    start = 0
    m = re.search(r"금융\s*사기", text)
    if m:
        e0 = re.search(r"바랍니다\.?", text[m.end():])
        start = m.end() + (e0.end() if e0 else 0)
    e = re.search(r"\n\s*\d+\.\s*(이용대금|이용 대금|수수료율|연회비 및|신용카드 이용대금|신용카드의 특성)|부가\s*서비스 이용 시 참고",
                  text[start:])
    part = text[start:start + e.start()] if e else text[start:]
    return part if len(part) > 300 else text


def squash(s):
    """비교용: 띄어쓰기·줄바꿈을 모두 지우고 소문자로 ("1만 5천원" → "1만5천원")"""
    return re.sub(r"\s+", "", str(s)).lower()


def won_variants(n):
    """금액을 PDF에 나올 수 있는 여러 모양으로: 35000 → 35,000 / 35000 / 3만5천"""
    v = {f"{n:,}", str(n)}
    man, rest = divmod(n, 10000)
    chun, rest2 = divmod(rest, 1000)
    baek = rest2 // 100
    korean = (f"{man}만" if man else "") + (f"{chun}천" if chun else "") + (f"{baek}백" if baek else "")
    if korean and rest2 % 100 == 0:
        v.add(korean)
    if man and not rest:            # 1200000 → "120만"
        v.add(f"{man}만")
    return v


def rate_variants(r):
    """0.015 → 1.5% (PDF는 보통 "1.5%"로 적어요)"""
    return {f"{r * 100:g}%"}


def merch_names(merch):
    """'스타벅스, 투썸플레이스 (온라인)' → ['스타벅스', '투썸플레이스'] — 비교할 가맹점 이름들"""
    s = re.sub(r"\([^)]*\)", "", str(merch))             # 괄호 속 설명은 빼요
    s = re.sub(r"^[^:]*:\s*", "", s)                       # "전기차 충전: 환경부, …" → 앞 설명 빼기
    out = []
    for t in re.split(r"[,/]", s):
        for w in DROP_WORDS:
            t = t.replace(w, "")
        t = t.strip()
        if len(t) >= 2:
            out.append(t)
    return out


def check_benefit(b, text, pools):
    """혜택 한 줄 → (못 찾은 숫자 목록, 못 찾은 이름 목록, 환산값이라 건너뛴 것)"""
    T = squash(text)
    miss_num, miss_name, derived = [], [], []

    def need(label, variants):
        if not any(squash(x) in T for x in variants):
            miss_num.append(label)

    if b.get("typ") not in NOT_CALC:
        if "rate" in b:
            if b["rate"] >= 1:
                derived.append("전액 할인(rate 1): 한도까지 결제 금액만큼 할인하는 방식")
            else:
                need(f"할인율 {b['rate'] * 100:g}%", rate_variants(b["rate"]))
        if "fixed" in b:
            need(f"정액 {b['fixed']:,}원", won_variants(b["fixed"]))
        for k, lab in (("min", "최소 결제"), ("under", "미만"), ("per_max", "건당 한도"), ("day_lim", "일 한도"), ("mon_lim", "월 한도")):
            if b.get(k):
                need(f"{lab} {b[k]:,}원", won_variants(b[k]))
        for k, pre in (("day_cnt", ["일{}회", "1일{}회"]), ("mon_cnt", ["월{}회"]), ("q_cnt", ["분기{}회"]), ("yr_cnt", ["연{}회", "연간{}회", "연{}매"])):
            if b.get(k):
                # 표로 된 PDF는 "월 할인 횟수 | 4회"처럼 머리글과 숫자가 떨어져 있어서 "4회"만 있어도 찾은 걸로 봐요
                need(f"{pre[0].format(b[k])}", [p.format(b[k]) for p in pre] + [f"{b[k]}회"])
        for k in ("pool", "pool2"):
            for lo, hi, lim in pools.get(b.get(k), []) if b.get(k) else []:
                need(f"통합한도 {lim:,}원", won_variants(lim))
    perf = str(b.get("perf") or "")
    m = re.match(r"(\d+)만원 이상$", perf)
    if m:
        need(f"실적 {perf}", [f"{m.group(1)}만원", f"{m.group(1)}만"])
    # 라운지·발레파킹·바우처처럼 금액 계산 안 하는 안내 줄은 merch가 설명 문장이라 이름 비교를 건너뛰어요
    names = [] if b.get("typ") in NOT_CALC else merch_names(b.get("merch", ""))
    for name in names:
        if squash(name) not in T:
            miss_name.append(name)
    return miss_num, miss_name, derived


def verify_card(card):
    """카드 하나 → {"pdf": 경로, "error": 문장|None, "lines": {혜택 id: {"status", "num", "name", "derived"}}}"""
    path = pdf_path_of(card)
    if not path or not os.path.exists(path):
        return {"pdf": path, "error": "원본 PDF를 찾을 수 없어요 (source.text의 경로 확인)", "lines": {}}
    full = pdf_text(path)
    if len(squash(full)) < 500:
        return {"pdf": path, "error": "PDF에서 글자를 거의 못 뽑았어요 (이미지로 된 PDF). 사람이 직접 봐야 해요", "lines": {}}
    text = benefit_part(full)
    pools = card.get("pools") or {}
    lines = {}
    for b in card.get("benefits", []):
        num, name, derived = check_benefit(b, text, pools)
        status = "❌" if num else ("⚠️" if name else "✅")
        lines[b["id"]] = {"status": status, "num": num, "name": name, "derived": derived}
    return {"pdf": path, "error": None, "lines": lines}


def load_cards(only=None):
    cards = []
    for f in sorted(glob.glob(os.path.join(ROOT, "data", "cards", "*", "*.json"))):
        c = json.load(open(f, encoding="utf-8"))
        if (only and c["id"] in only) or (not only and c.get("status") not in PUBLISHED):
            cards.append(c)
    return sorted(cards, key=lambda c: c.get("order") or 0)


def main():
    only = set(sys.argv[1:])
    total = {"✅": 0, "⚠️": 0, "❌": 0}
    for c in load_cards(only):
        r = verify_card(c)
        if r["error"]:
            print(f"✗ {c['name']}: {r['error']}")
            continue
        bad = {k: v for k, v in r["lines"].items() if v["status"] != "✅"}
        for v in r["lines"].values():
            total[v["status"]] += 1
        if bad or only:
            print(f"■ {c['name']} ({c['id']})")
            for bid, v in r["lines"].items():
                if v["status"] != "✅" or only:
                    why = "; ".join(v["num"] + [f"이름 '{n}'" for n in v["name"]] + v["derived"])
                    print(f"   {v['status']} {bid} {why}")
    print(f"\n혜택 줄 대조: ✅ {total['✅']} · ⚠️ {total['⚠️']} · ❌ {total['❌']}")


if __name__ == "__main__":
    main()
