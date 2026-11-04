"""
식단 앱 파일 만들기 — data/meals/raw/<부대 번호>.json → js/meals/index.js + js/meals/<부대 번호>.js

왜 이렇게 하나요?
  원본(raw)은 국방부 API가 준 줄을 그대로 둔 것이라(tools/fetch_meals.py), 한 줄에 아침·점심·저녁 음식이 하나씩 섞여 있고
  음식 이름 뒤에 알레르기 번호 "(1)(5)(6)"가 붙어 있어요. 앱이 바로 쓰기 좋게 날짜별 [아침, 점심, 저녁] 목록으로 바꿔요.
  - 부대마다 파일을 나눠요: 사용자는 자기 부대 하나만 보니까, 그 부대 파일만 받으면 돼요 (js/meals.js가 그때 불러요)
  - index.js 에는 부대 목록과 식단이 있는 기간(from~to)만 있어요. 작아서 군 생활 탭을 열 때 바로 불러요
  js/meals/ 아래 파일은 손으로 고치지 마세요 (이 스크립트가 다시 만들어요).

실행 (저장소 맨 바깥에서)
  python3 tools/build_meals.py            → js/meals/ 새로 만들기
  python3 tools/build_meals.py --check    → 만들지 않고, 지금 파일이 원본과 같은지만 (GitHub Actions용)
  python3 tools/build_meals.py --selftest → 줄 → 날짜별 식단 바꾸기 검사 (가짜 줄로)

필요한 것: 파이썬 3.9 이상 (기본 기능만 써요)
"""
import json
import os
import re
import sys

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
DIR = os.path.join(ROOT, "data", "meals")
OUT = os.path.join(ROOT, "js", "meals")

DATE_RE = re.compile(r"(\d{4})[-.]?(\d{2})[-.]?(\d{2})")
# 알레르기 번호: "돼지고기김치찌개(5)(6)(9)(10)", "우유(2)", "쌀밥(1.5.6)" 같은 꼴
ALLERGY_RE = re.compile(r"\(\s*\d+(?:\s*[.,·]\s*\d+)*\s*\.?\)")
EMPTY = {"", "-", "null", "None"}


def unit_ids():
    return [u if isinstance(u, str) else u["id"]
            for u in json.load(open(os.path.join(DIR, "units.json"), encoding="utf-8"))["units"]]


def clean(name):
    s = ALLERGY_RE.sub("", str(name or ""))
    s = re.sub(r"\s+", " ", s).strip(" ,·")
    return "" if s in EMPTY else s


def parse(rows):
    """API 줄 → {"YYYY-MM-DD": [[아침 음식…], [점심 음식…], [저녁 음식…]]}
    날짜가 빈 줄은 바로 앞 줄과 같은 날(그날 이어지는 음식)로 봐요. 같은 끼니에 같은 음식이 두 번이면 한 번만."""
    days, last = {}, ""
    for r in rows:
        m = DATE_RE.search(str(r.get("dates") or ""))
        d = f"{m.group(1)}-{m.group(2)}-{m.group(3)}" if m else last
        last = d
        if not d:
            continue
        day = days.setdefault(d, [[], [], []])
        for i, k in enumerate(("brst", "lunc", "dinr")):
            n = clean(r.get(k))
            if n and n not in day[i]:
                day[i].append(n)
    # 세 끼가 다 비어 있는 날은 빼요
    return {d: v for d, v in sorted(days.items()) if any(v)}


def build():
    """만들 파일들 {경로: 내용}"""
    files, index = {}, []
    for uid in unit_ids():
        path = os.path.join(DIR, "raw", f"{uid}.json")
        item = {"id": uid, "label": f"제{uid}부대"}
        if os.path.exists(path):
            raw = json.load(open(path, encoding="utf-8"))
            days = parse(raw.get("rows") or [])
            if days:
                item.update({"from": min(days), "to": max(days), "fetched": raw.get("fetched", "")})
                body = json.dumps(days, ensure_ascii=False, separators=(",", ":"))
                files[os.path.join(OUT, f"{uid}.js")] = (
                    "// 자동 생성 (tools/build_meals.py) — 손으로 고치지 마세요. 원본: data/meals/raw/" + uid + ".json\n"
                    f'(window.MEALS=window.MEALS||{{}})["{uid}"]={body};\n')
        index.append(item)
    files[os.path.join(OUT, "index.js")] = (
        "// 자동 생성 (tools/build_meals.py) — 손으로 고치지 마세요. 부대 목록과 식단이 있는 기간\n"
        "window.MEALS_INDEX=" + json.dumps({"units": index}, ensure_ascii=False, separators=(",", ":")) + ";\n")
    return files


def selftest():
    rows = [
        {"dates": "2026-11-02", "brst": "쌀밥(1)", "lunc": "돼지고기김치찌개(5)(6)(9)", "dinr": "카레라이스(5.6)"},
        {"dates": "", "brst": "미역국(5)(6)", "lunc": "쌀밥", "dinr": ""},
        {"dates": "2026-11-02(월)", "brst": "쌀밥(1)", "lunc": "우유(2)", "dinr": "-"},
        {"dates": "20261103", "brst": "", "lunc": "", "dinr": ""},
        {"dates": "2026.11.04", "brst": "토스트", "lunc": " 짜장면  ( 5 , 6 ) ", "dinr": "닭볶음탕"},
    ]
    got = parse(rows)
    want = {"2026-11-02": [["쌀밥", "미역국"], ["돼지고기김치찌개", "쌀밥", "우유"], ["카레라이스"]],
            "2026-11-04": [["토스트"], ["짜장면"], ["닭볶음탕"]]}
    if got != want:
        raise SystemExit(f"✗ selftest\n  기대 {want}\n  실제 {got}")
    print("✓ 식단 바꾸기 selftest (알레르기 번호 빼기·빈 날짜 이어 붙이기·날짜 꼴 3가지·빈 날 빼기·같은 음식 한 번)")


def main():
    if "--selftest" in sys.argv:
        selftest()
        return
    files = build()
    if "--check" in sys.argv:
        bad = [p for p, c in files.items() if not os.path.exists(p) or open(p, encoding="utf-8").read() != c]
        extra = [os.path.join(OUT, f) for f in os.listdir(OUT) if os.path.join(OUT, f) not in files] if os.path.isdir(OUT) else []
        if bad or extra:
            for p in bad:
                print(f"✗ 최신이 아니에요: {os.path.relpath(p, ROOT)}")
            for p in extra:
                print(f"✗ 원본이 없는 파일: {os.path.relpath(p, ROOT)}")
            raise SystemExit("python3 tools/build_meals.py 를 돌리고 같이 커밋해 주세요.")
        selftest()
        print(f"✓ 식단 파일 최신 (부대 {len(files) - 1}곳 식단 있음)")
        return
    os.makedirs(OUT, exist_ok=True)
    for f in os.listdir(OUT):
        if os.path.join(OUT, f) not in files:
            os.remove(os.path.join(OUT, f))
    for p, c in files.items():
        open(p, "w", encoding="utf-8").write(c)
    print(f"✓ js/meals/ 만들기: 부대 {len(unit_ids())}곳 중 식단 있는 곳 {len(files) - 1}곳")


if __name__ == "__main__":
    main()
