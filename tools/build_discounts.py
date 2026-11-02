"""
장병 할인업소 데이터 만들기 — data/discounts/raw/*.csv → js/discounts_data.js (앱이 읽는 파일)

왜 이렇게 하나요?
  할인업소 명단은 data.go.kr에서 지자체·기관마다 따로 받아요. 칸 이름도, 한글 인코딩도 제각각이에요.
    - 포천시: 상호명·업종·사업장 주소·할인내용·할인범위(사병/부사관/장교) … (CP949)
    - 파주시: 업종명·업소명·지역명·도로명주소·위도·경도·할인정보 … (UTF-8)
    - 국방복지포털(전국 제휴): 지역·시설명·할인행사명·시작일·종료일·상세설명 … (CP949)
  그래서 원본 CSV는 data/discounts/raw/ 에 받은 그대로 두고(무엇이 바뀌었는지 git으로 보이게),
  이 스크립트가 한 가지 모양으로 맞춰서 js/discounts_data.js 를 만들어요. js/discounts_data.js 는 손으로 고치지 마세요.

실행 방법 (저장소 맨 바깥에서)
  python3 tools/build_discounts.py          → js/discounts_data.js 새로 만들기
  python3 tools/build_discounts.py --check  → 만들지 않고, 지금 파일이 원본과 같은지 + 값 검사만 (GitHub Actions용)

새 지역 넣기
  1. data.go.kr에서 CSV를 받아 data/discounts/raw/<지역 id>.csv 로 그대로 넣어요 (인코딩은 손대지 않아도 돼요)
  2. data/discounts/sources.json 에 한 줄 추가 (id·label·kind·format·file·publisher·dataset·url)
  3. 칸 이름이 기존 것과 다르면 아래 FORMATS에 읽는 함수를 하나 추가해요
  4. 이 스크립트를 돌리고, 생긴 js/discounts_data.js를 같이 커밋해요

필요한 것: 파이썬 3.9 이상 (기본 기능만 써요)
"""
import csv
import io
import json
import os
import re
import sys

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
DIR = os.path.join(ROOT, "data", "discounts")
OUT_JS = os.path.join(ROOT, "js", "discounts_data.js")


# ---------- 읽기 ----------
def read_csv(path):
    """data.go.kr CSV는 UTF-8(BOM 포함)일 때도, CP949(EUC-KR)일 때도 있어서 둘 다 시도해요."""
    raw = open(path, "rb").read()
    for enc in ("utf-8-sig", "cp949"):
        try:
            text = raw.decode(enc)
            break
        except UnicodeDecodeError:
            continue
    else:
        raise SystemExit(f"✗ {path}: 한글 인코딩을 모르겠어요 (UTF-8·CP949 둘 다 아님)")
    return list(csv.DictReader(io.StringIO(text)))


def clean(s):
    """앞뒤 공백·두 칸 이상 공백 정리. '데이터 미집계'·'해당없음' 같은 빈 값 표시는 빈 칸으로."""
    s = re.sub(r"\s+", " ", str(s or "")).strip()
    return "" if s in ("데이터 미집계", "해당없음", "-") else s


# 업종 → 화면 분류 (분류 칩·카드 추천 연결에 써요)
CATS = [
    (r"일반음식점", "음식점"),
    (r"휴게음식점", "카페·간식"),
    (r"숙박|민박|호텔|모텔|펜션|리조트", "숙박"),
    (r"미용|이용", "미용"),
    (r"목욕|사우나|찜질", "목욕·사우나"),
]


def cat_of(kind):
    for pat, c in CATS:
        if re.search(pat, kind):
            return c
    return "기타"


def who_of(s):
    """포천시 '할인범위' → '병사·부사관·장교' (사병을 '병사'로 바꿔 보여줘요). 칸이 없으면 빈 값(모름)."""
    out = []
    for w, label in (("사병", "병사"), ("부사관", "부사관"), ("장교", "장교")):
        if w in s:
            out.append(label)
    return "·".join(out)


def num(s):
    try:
        return round(float(s), 7)
    except (TypeError, ValueError):
        return None


# ---------- 원본마다 읽는 방법 ----------
def fmt_paju(rows, src):
    for r in rows:
        yield {
            "n": clean(r.get("업소명")), "c": cat_of(r.get("업종명", "")), "k": clean(r.get("업종명")),
            "area": clean(r.get("지역명")), "a": clean(r.get("소재지도로명주소")) or clean(r.get("소재지지번주소")),
            "t": clean(r.get("업소전화번호")), "d": clean(r.get("할인정보")), "m": "", "w": "",
            "lat": num(r.get("위도")), "lng": num(r.get("경도")), "upd": clean(r.get("데이터기준일자")),
        }


def fmt_pocheon(rows, src):
    for r in rows:
        addr = clean(r.get("사업장 주소"))
        # 주소에서 읍·면·동 이름을 뽑아 "지역"으로 써요 (예: "경기도 포천시 일동면 화동로 1054" → "일동면")
        m = re.search(r"포천시\s+(\S+?[읍면동])\b", addr)
        yield {
            "n": clean(r.get("상호명")), "c": cat_of(r.get("업종", "")), "k": clean(r.get("업종")),
            "area": m.group(1) if m else "", "a": addr, "t": clean(r.get("전화번호")),
            "d": clean(r.get("할인내용")), "m": clean(r.get("주메뉴")), "w": who_of(r.get("할인범위", "")),
            "lat": None, "lng": None, "upd": clean(r.get("데이터기준일")),
        }


def fix_range(s):
    """국방복지 원본은 '40%~75%'의 '~'가 빠져 '40%75%', '20%  30%'처럼 들어 있어요 (받은 파일 바이트에도 없음).
    숫자% 두 개가 붙어 있으면 범위로 보고 '~'를 되살려요."""
    return re.sub(r"(\d+%)\s*(\d+%)", r"\1~\2", s)


def fmt_mnd(rows, src):
    for r in rows:
        name, ev = clean(r.get("시설명")), clean(r.get("할인행사명"))
        text = f"{name} {ev}"
        # 전국 제휴는 업종 칸이 없어서 이름·행사명으로 나눠요 (위에서부터 먼저 맞는 것)
        c = ("숙박" if "객실" in ev or re.search(r"호텔|리조트|콘도|펜션", name)
             else "교통" if re.search(r"운임|항공|수송사|렌트카|렌터카", text)
             else "영화·공연" if re.search(r"시네마|CGV|메가박스|영화|공연|축구|야구", text)
             else "교육" if re.search(r"교육|영어|스피킹", text)
             else "쇼핑·생활" if re.search(r"전자|패밀리몰|이사|안경|보험|이유식|차량", text)
             else "레저·기타")
        yield {
            "n": name, "c": c, "k": ev, "area": clean(r.get("지역")), "a": "",
            "t": clean(r.get("연락처")), "d": fix_range(clean(r.get("상세설명"))), "m": "", "w": "",
            "lat": None, "lng": None, "from": clean(r.get("시작일")), "to": clean(r.get("종료일")),
            "url": clean(r.get("홈페이지")),
        }


FORMATS = {"paju": fmt_paju, "pocheon": fmt_pocheon, "mnd_welfare": fmt_mnd}


# ---------- 검사 ----------
DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def check(src, places):
    """값이 이상한 줄을 찾아요. 오류가 있으면 data.js를 만들지 않아요."""
    errs = []
    seen = set()
    for i, p in enumerate(places, 2):          # 2 = CSV 첫 줄(칸 이름) 다음 줄부터
        where = f"{src['id']} {i}번째 줄({p.get('n') or '이름 없음'})"
        if not p["n"]:
            errs.append(f"{where}: 가게 이름이 비어 있어요")
        if not p["d"]:
            errs.append(f"{where}: 할인 내용이 비어 있어요")
        for k in ("from", "to", "upd"):
            if p.get(k) and not DATE.match(p[k]):
                errs.append(f"{where}: {k} 날짜 '{p[k]}'가 YYYY-MM-DD 모양이 아니에요")
        if p["lat"] is not None and not (33 <= p["lat"] <= 39 and 124 <= p["lng"] <= 132):
            errs.append(f"{where}: 위도·경도({p['lat']}, {p['lng']})가 우리나라 밖이에요")
        key = (p["n"], p["a"], p["k"])
        if key in seen:
            errs.append(f"{where}: 같은 가게가 두 번 있어요")
        seen.add(key)
    return errs


# ---------- 만들기 ----------
def build():
    sources = json.load(open(os.path.join(DIR, "sources.json"), encoding="utf-8"))
    all_places, src_out, errs = [], [], []
    for s in sources:
        rows = read_csv(os.path.join(DIR, s["file"]))
        places = [p for p in FORMATS[s["format"]](rows, s) if any(p.values())]
        errs += check(s, places)
        for p in places:
            p["s"] = s["id"]
            # 비어 있는 칸은 빼서 파일을 작게 (앱에서는 없으면 빈 값으로 봐요)
            for k in [k for k, v in p.items() if v in ("", None)]:
                del p[k]
        upd = max((p.get("upd", "") for p in places), default="")
        src_out.append({k: s[k] for k in ("id", "label", "kind", "publisher", "dataset", "url", "check")}
                       | {"count": len(places), "updated": upd})
        # 같은 지역 안에서는 동네 → 이름 순 (git에서 바뀐 줄만 보이게 순서를 고정해요)
        all_places += sorted(places, key=lambda p: (p.get("area", ""), p["n"], p.get("a", "")))
    return src_out, all_places, errs


def render(src_out, places):
    J = lambda o: json.dumps(o, ensure_ascii=False, separators=(",", ":"))
    lines = [
        "// 자동 생성 파일이에요. 직접 고치지 마세요.",
        "// 원본: data/discounts/raw/*.csv + data/discounts/sources.json → python3 tools/build_discounts.py",
        "// 장병 할인업소 (지자체·국방복지포털 공개 데이터). 앱은 군 생활 탭의 할인업소 칸을 열 때만 이 파일을 불러요 (js/discounts.js)",
        "window.DISCOUNTS = {",
        "sources:" + J(src_out) + ",",
        "places:[",
    ]
    lines += [J(p) + "," for p in places]
    lines += ["]};", ""]
    return "\n".join(lines)


def main():
    src_out, places, errs = build()
    for e in errs:
        print("✗", e)
    if errs:
        print(f"\n오류 {len(errs)}개 — 원본 CSV나 sources.json을 고쳐 주세요")
        sys.exit(1)
    text = render(src_out, places)
    summary = " · ".join(f"{s['label']} {s['count']}곳" for s in src_out)
    if "--check" in sys.argv:
        cur = open(OUT_JS, encoding="utf-8").read() if os.path.exists(OUT_JS) else ""
        if cur != text:
            print("✗ js/discounts_data.js가 원본과 달라요. python3 tools/build_discounts.py 를 돌려서 같이 커밋해 주세요")
            sys.exit(1)
        print(f"✓ js/discounts_data.js가 원본과 같아요 ({summary})")
        return
    open(OUT_JS, "w", encoding="utf-8").write(text)
    print(f"✓ js/discounts_data.js 만들기 완료: {summary}")


if __name__ == "__main__":
    main()
