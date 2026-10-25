"""
카드 데이터 만들기 — data/cards/**/*.json → js/data.js (앱이 읽는 파일) + 엑셀 (사람이 훑어보는 파일)

왜 이렇게 하나요?
  카드 혜택의 "원본"은 data/cards/ 아래 카드별 JSON 파일 하나뿐이에요.
  js/data.js와 data/나라사랑카드_혜택데이터.xlsx는 이 스크립트가 만들어요. 두 파일은 손으로 고치지 마세요.
  (예전엔 data.js와 엑셀을 따로 고쳐서 둘이 어긋나기 쉬웠어요.)

실행 방법 (저장소 맨 바깥에서)
  python3 tools/build_data.py            → js/data.js와 엑셀을 새로 만들어요
  python3 tools/build_data.py --check    → 만들지 않고, js/data.js가 카드 파일과 같은지만 확인 (GitHub Actions용)
  python3 tools/build_data.py --format   → 카드 JSON 파일들의 줄 맞춤만 정리 (혜택 1개 = 1줄)

읽는 파일
  data/cards/<카드사>/<카드 id>.json : 카드 1장 = 파일 1개 (형식은 data/README.md)
  data/issuers.json                 : 카드사·은행 목록 (ISSUER_INFO)
  data/dictionary.json              : 사용자가 말하는 단어 → 분류(categories), 줄임말 → 가맹점(aliases)
  data/엑셀_변경이력.txt             : 엑셀 "안내" 시트 아래쪽에 붙일 예전 변경 기록

필요한 것: 파이썬 3.9 이상, openpyxl (pip install openpyxl) — 엑셀을 만들 때만
"""
import glob
import json
import os
import sys
from datetime import date

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
CARDS_DIR = os.path.join(ROOT, "data", "cards")
OUT_JS = os.path.join(ROOT, "js", "data.js")
OUT_XLSX = os.path.join(ROOT, "data", "나라사랑카드_혜택데이터.xlsx")

# 앱에 보여주는 카드 상태. "초안"·"검수 중"은 data.js에 안 들어가요.
#   단종: 새로 고를 수는 없게 표시하지만, 이미 가진 사람을 위해 데이터는 남겨요
#   AI 초안: 지금은 검수 없이 올리는 대로 써 보는 단계라 일부러 앱에 넣어요 (2026-10 결정).
#            모든 카드사 카드를 다 올린 뒤 검수를 시작하면, 여기서 "AI 초안"을 빼면 돼요.
PUBLISHED = {"공개", "단종", "AI 초안"}
# 카드 파일에만 있고 앱(CARDS)에는 안 보내는 필드
CARD_FILE_ONLY = {"id", "order", "status", "source", "perf_exclude", "perf_rules", "pools", "benefits"}
# 혜택 줄에서 앱에 안 보내는 필드 (출처는 엑셀에만)
BENEFIT_FILE_ONLY = {"src"}


def read_json(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def J(o):
    """한 줄 JSON (한글 그대로, 기존 data.js와 같은 띄어쓰기)"""
    return json.dumps(o, ensure_ascii=False)


# ---------- 읽기 ----------
def card_files():
    return sorted(glob.glob(os.path.join(CARDS_DIR, "**", "*.json"), recursive=True))


def load_all():
    """카드 파일 전부 + 카드사 + 사전. 카드는 order(화면 순서) → id 순으로 정렬해요."""
    cards = []
    for p in card_files():
        c = read_json(p)
        c["_path"] = os.path.relpath(p, ROOT)
        cards.append(c)
    cards.sort(key=lambda c: (c.get("order", 10**9), c.get("id", "")))
    issuers = read_json(os.path.join(ROOT, "data", "issuers.json"))
    dic = read_json(os.path.join(ROOT, "data", "dictionary.json"))
    return cards, issuers, dic


def published(cards):
    return [c for c in cards if c.get("status") in PUBLISHED]


# ---------- 카드 파일 줄 맞춤 ----------
def format_card(c):
    """카드 JSON을 사람이 읽기 좋게: 카드 정보는 한 칸씩, 혜택·통합한도는 1개 = 1줄 (PR에서 바뀐 혜택만 보이게)"""
    c = {k: v for k, v in c.items() if not k.startswith("_")}
    lines = ["{"]
    keys = [k for k in c if k not in ("pools", "benefits")]
    for k in keys:
        lines.append(f"  {J(k)}: {J(c[k])},")
    pools = c.get("pools") or {}
    lines.append('  "pools": {' + ("" if pools else "},"))
    if pools:
        items = list(pools.items())
        for i, (k, v) in enumerate(items):
            lines.append(f"    {J(k)}: {J(v)}" + ("," if i < len(items) - 1 else ""))
        lines.append("  },")
    bens = c.get("benefits") or []
    lines.append('  "benefits": [')
    for i, b in enumerate(bens):
        lines.append("    " + J(b) + ("," if i < len(bens) - 1 else ""))
    lines.append("  ]")
    lines.append("}")
    return "\n".join(lines) + "\n"


# ---------- js/data.js 만들기 ----------
HEADER = """// 어떤 카드 낼까 — 데이터
// ⚠️ 이 파일은 tools/build_data.py가 자동으로 만들어요. 직접 고치지 마세요.
//    혜택을 고치려면 data/cards/<카드사>/<카드>.json 을 고친 뒤
//    python3 tools/build_data.py 를 실행하세요. (형식 설명: data/README.md)
"""

BENEFIT_DOC = """  // 혜택 1개 = 1줄. id로 찾아 고치면 돼요. (원본: data/cards/)
  // 주요 필드: rate(할인율) fixed(정액) min(건당 최소) under(건당 미만) per_max(1회 최대)
  //   day_lim/mon_lim(일·월 한도 금액) day_cnt/mon_cnt/q_cnt/yr_cnt(일·월·분기·연 횟수, _sal은 급여이체자용)
  //   pool(통합한도 이름) pool2(같이 쓰는 두 번째 통합한도) cnt_ids(횟수를 같이 쓰는 혜택 묶음)
  //   perf(전월실적 조건) perf_below(이 실적 이상이면 다른 구간 혜택으로 대체) perf_sal_free(급여이체 시 실적 면제)
  //   all(모든 가맹점에 적용되는 기본 혜택) pack(서비스팩을 골라 쓰는 카드에서 이 팩일 때만)
  //   stack("동시 적용" 등 다른 혜택과 함께 받는 경우) date/from/until(날짜·기간 조건)
  //   online(모든 가맹점 혜택 중 온라인 결제에만 적용) noperf(이 혜택을 받은 결제는 전월실적에서 빠짐) ex_cats(모든 가맹점 혜택에서 빠지는 분류)
"""

CARDS_DOC = """// 카드 정보
//   name   : 카드 이름 (혜택의 card 값과 같아요. 사용자 기록이 이 이름으로 저장돼 있어서 바꾸면 안 돼요)
//   short  : 화면에 짧게 보여줄 이름
//   pool   : 카드 전체 통합한도 이름 (없으면 null)
//   bank   : 군 급여이체 은행 (나라사랑카드만)
//   issuer : 카드사 / kind : 체크·신용 / group : 묶음 이름 (나라사랑)
//   fee    : 연회비(원, 일반카드 기준) / note : 참고 문구
//   packs  : 서비스팩을 골라 쓰는 카드의 팩 목록 (혜택의 pack 값과 같은 id)
//   say    : 말로 부르는 다른 이름 ("제이드로 썼어" → JADE Classic)
"""

ISSUER_DOC = """// 카드를 발급하는 국내 카드사·은행 목록 (원본: data/issuers.json)
//   kr    : 가나다 순으로 정렬할 때 쓰는 읽는 법 (영문 이름도 한글 발음으로: KB → 케이비)
//   badge : 아이콘에 들어갈 짧은 글자, color/ink : 아이콘 배경색·글자색
//   logo  : 공식 로고 이미지 경로. 은행 로고는 상표라서 사용 허락을 받은 뒤에만 넣어요.
//           비워 두면 badge 글자로 만든 원형 아이콘을 보여줘요.
// 카드 데이터(CARDS)가 있는 카드사는 고를 수 있고, 없는 카드사는 "준비 중"으로 보여줘요.
"""

PERF_DOC = """// 카드별 전월실적 제외 규칙 (원본: 각 카드 파일의 perf_exclude, 쓰는 곳: js/alerts.js)
//   cats : 실적에서 빠지는 분류   re : 사용처·가맹점 이름으로 판단하는 규칙(대소문자 무시)   why : 근거
"""


def js_lines(items, indent="  "):
    return (",\n").join(indent + x for x in items)


def app_card_parts(c):
    """카드 파일 1장 → 앱에 보내는 조각 (혜택 줄, 통합한도, 카드 정보, 실적 제외).
    js/data.js(build_js)와 서버 DB(tools/export_d1.py)가 이 함수를 같이 써요.
    그래서 두 곳의 데이터가 항상 똑같아요. 여기를 고치면 둘 다 바뀌어요."""
    benefits = []
    for b in c.get("benefits", []):
        row = {"id": b["id"], "card": c["name"]}
        row.update({k: v for k, v in b.items() if k != "id" and k not in BENEFIT_FILE_ONLY})
        benefits.append(row)
    ac = {k: v for k, v in c.items() if k not in CARD_FILE_ONLY and not k.startswith("_")}
    if c.get("status") == "단종":
        ac["discontinued"] = True
    return benefits, (c.get("pools") or {}), ac, (c.get("perf_exclude") or None)


def build_js(cards, issuers, dic):
    pub = published(cards)
    benefits, pools, app_cards, perf = [], {}, [], {}
    for c in pub:
        b_rows, c_pools, ac, c_perf = app_card_parts(c)
        benefits += b_rows
        pools.update(c_pools)
        app_cards.append(ac)
        if c_perf:
            perf[c["name"]] = c_perf

    # 혜택은 카드가 바뀔 때마다 구분 주석을 넣어요 (찾기 쉽게)
    ben_lines, cur = [], None
    for i, b in enumerate(benefits):
        if b["card"] != cur:
            cur = b["card"]
            kind = next((c.get("kind", "") for c in pub if c["name"] == cur), "")
            ben_lines.append(f"    // ----- {cur} ({kind}) -----")
        ben_lines.append("    " + J(b) + ("," if i < len(benefits) - 1 else ""))

    out = [HEADER, "const DATA = {", BENEFIT_DOC.rstrip("\n"), '  "benefits": [']
    out += ben_lines
    out += ["  ],", "  // 통합한도: 전월실적 구간별 한도 [실적 이상, 실적 미만(null=끝없음), 월 한도]", '  "pools": {']
    out.append(js_lines([f"{J(k)}: {J(v)}" for k, v in pools.items()], "    "))
    out += ["  },", "  // 사용자가 말하는 단어 → 분류 (원본: data/dictionary.json)", '  "categories": {']
    out.append(js_lines([f"{J(k)}: {J(v)}" for k, v in dic["categories"].items()], "    "))
    out += ["  }", "};", "", CARDS_DOC.rstrip("\n"), "const CARDS = ["]
    out.append(js_lines([J(c) for c in app_cards]))
    out += ["];", "", '// 줄임말 → 가맹점 이름 ("스벅"이라고 말하면 "스타벅스"로 알아들어요. 원본: data/dictionary.json)', "const ALIASES = {"]
    out.append(js_lines([f"{J(k)}: {J(v)}" for k, v in dic["aliases"].items()]))
    out += ["};", "", ISSUER_DOC.rstrip("\n"), "const ISSUER_INFO = ["]
    out.append(js_lines([J(x) for x in issuers]))
    out += ["];", "", PERF_DOC.rstrip("\n"), "const CARD_PERF_EXCLUDE = {"]
    out.append(js_lines([f"{J(k)}: {J(v)}" for k, v in perf.items()]))
    out += ["};", ""]
    return "\n".join(out)


# ---------- 엑셀 만들기 ----------
# 혜택목록 열: (엑셀 머리글, 필드). tools/card recommender.py가 머리글 이름으로 읽어요. 앞 24열은 순서를 바꾸지 마세요.
COLS = [("혜택ID", "id"), ("카드", "card"), ("서비스그룹", "grp"), ("사용처\n카테고리", "cat"), ("세부 가맹점", "merch"),
        ("혜택유형", "typ"), ("할인율", "rate"), ("정액\n할인(원)", "fixed"), ("건당 최소\n결제(원)", "min"),
        ("건당 결제\n미만(원)", "under"), ("1회 최대\n혜택(원)", "per_max"), ("일 한도\n(원)", "day_lim"), ("일 횟수", "day_cnt"),
        ("월 개별\n한도(원)", "mon_lim"), ("월 횟수", "mon_cnt"), ("연 횟수", "yr_cnt"), ("통합한도\n그룹", "pool"),
        ("전월실적\n조건", "perf"), ("적용 날짜", "date"), ("결제방식 조건", "pay"), ("중복·연계", "stack"),
        ("기타조건", "etc"), ("확인필요", "check"), ("출처", "src"),
        # 25열부터: 예전 엑셀에 없던 필드 (앱 계산에 쓰여요)
        ("시작일", "from"), ("종료일", "until"), ("분기 횟수", "q_cnt"), ("두 번째\n통합한도", "pool2"),
        ("횟수 공유", "cnt_ids"), ("실적 이상이면\n윗 구간", "perf_below"), ("서비스팩", "pack"), ("모든 가맹점", "all"),
        ("온라인만", "online"), ("기본혜택\n제외 분류", "ex_cats"), ("실적 제외\n(받으면)", "noperf"), ("함께 안 됨", "nostack")]
SAL = ["mon_cnt_sal", "yr_cnt_sal", "perf_sal_free"]


def cell_value(v):
    if isinstance(v, list):
        return ", ".join(map(str, v))
    if v is True:
        return "O"
    return v


def build_xlsx(cards, issuers, dic):
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Font, PatternFill

    head_font = Font(bold=True, color="FFFFFF")
    head_fill = PatternFill("solid", fgColor="1F2A44")
    yellow = PatternFill("solid", fgColor="FFF2CC")
    wrap = Alignment(wrap_text=True, vertical="top")

    def sheet(wb, title, headers, widths):
        ws = wb.create_sheet(title)
        ws.append(headers)
        for i, cell in enumerate(ws[1]):
            cell.font, cell.fill, cell.alignment = head_font, head_fill, Alignment(wrap_text=True, vertical="center")
            ws.column_dimensions[cell.column_letter].width = widths[i] if i < len(widths) else 12
        ws.freeze_panes = "A2"
        return ws

    wb = Workbook()
    guide = wb.active
    guide.title = "안내"
    pub = published(cards)
    n_ben = sum(len(c.get("benefits", [])) for c in pub)
    lines = [f"카드 혜택 데이터 (자동 생성 {date.today().isoformat()})", "",
             "⚠️ 이 파일은 tools/build_data.py가 data/cards/의 카드 파일로 만들어요. 여기서 고쳐도 다음 실행 때 지워져요.",
             "   혜택을 고치려면 data/cards/<카드사>/<카드>.json 을 고치세요. (형식: data/README.md)", "",
             f"앱에 넣은 카드 {len(pub)}장 · 혜택 {n_ben}개 · 전체 카드 파일 {len(cards)}개", "",
             "시트 구성",
             "· 카드목록: 카드 1장 = 1행. 상태(공개·초안·검수 중·단종)와 출처, 마지막 확인일",
             "· 혜택목록: 혜택 1개 = 1행. 노란 칸 = 확인 필요. 25열부터는 앱 계산용 추가 필드",
             "· 통합한도: 여러 혜택이 함께 쓰는 한도. 개별 월 한도와 통합 한도가 '둘 다' 적용",
             "· 실적제외: 카드별 캐시백·실적에서 빠지는 거래",
             "· 카테고리사전: 사용자가 말하는 표현 → 카테고리", ""]
    old = os.path.join(ROOT, "data", "엑셀_변경이력.txt")
    if os.path.exists(old):
        lines += ["── 예전 엑셀 안내 (직접 관리하던 시절) ──"] + open(old, encoding="utf-8").read().splitlines()
    for t in lines:
        guide.append([t])
    guide.column_dimensions["A"].width = 110

    ws = sheet(wb, "카드목록", ["카드", "짧은 이름", "카드사", "종류", "연회비(원)", "통합한도", "서비스팩", "참고",
                             "카드 id", "상태", "출처", "마지막 확인일", "확인한 사람", "파일"],
               [24, 16, 12, 8, 11, 12, 20, 40, 26, 8, 36, 12, 10, 40])
    for c in cards:
        s = c.get("source") or {}
        ws.append([c["name"], c.get("short"), c.get("issuer"), c.get("kind"), c.get("fee") or None, c.get("pool"),
                   ", ".join(p.get("label", p.get("id", "")) for p in c.get("packs") or []) or None, c.get("note"),
                   c.get("id"), c.get("status"), s.get("text"), s.get("checked_at"), s.get("checked_by"), c["_path"]])

    ws = sheet(wb, "혜택목록", [h for h, _ in COLS] + ["급여이체 조건"], [9, 20, 14, 10, 30, 10] + [9] * 16 + [30, 24, 24])
    for c in cards:
        for b in c.get("benefits", []):
            row = dict(b, card=c["name"], src=b.get("src") or (c.get("source") or {}).get("text"))
            vals = [cell_value(row.get(f)) for _, f in COLS]
            sal = "; ".join(f"{k}={row[k]}" for k in SAL if k in row)
            ws.append(vals + [sal or None])
            r = ws.max_row
            for cell in ws[r]:
                cell.alignment = wrap
            if row.get("check"):
                for cell in ws[r]:
                    cell.fill = yellow

    ws = sheet(wb, "통합한도", ["통합한도 그룹", "카드", "전월실적 이상(원)", "전월실적 미만(원)", "월 통합 한도(원)", "비고"], [18, 24, 14, 14, 14, 30])
    for c in cards:
        for name, tiers in (c.get("pools") or {}).items():
            for lo, hi, lim in tiers:
                ws.append([name, c["name"], lo, hi, lim, None])

    ws = sheet(wb, "실적제외", ["카드", "캐시백·할인 제외 대상 / 실적 규칙"], [24, 100])
    for c in cards:
        pe = c.get("perf_exclude")
        if pe:
            ws.append([c["name"], f"[앱 계산] {', '.join(pe.get('cats') or [])} {('/ ' + pe['re']) if pe.get('re') else ''} — {pe.get('why', '')}"])
        for t in c.get("perf_rules") or []:
            ws.append([c["name"], t])

    ws = sheet(wb, "카테고리사전", ["카테고리", "사용자가 말할 수 있는 표현 (음성인식용)"], [16, 100])
    by = {}
    for w, cat in dic["categories"].items():
        by.setdefault(cat, []).append(w)
    for cat, ws_ in by.items():
        ws.append([cat, ", ".join(ws_)])

    wb.save(OUT_XLSX)


# ---------- 실행 ----------
def main():
    args = set(sys.argv[1:])
    cards, issuers, dic = load_all()
    if "--format" in args:
        for c in cards:
            p = os.path.join(ROOT, c["_path"])
            open(p, "w", encoding="utf-8").write(format_card(c))
        print(f"카드 파일 {len(cards)}개 줄 맞춤 완료")
        return
    js = build_js(cards, issuers, dic)
    if "--check" in args:
        now = open(OUT_JS, encoding="utf-8").read() if os.path.exists(OUT_JS) else ""
        if now != js:
            print("✗ js/data.js가 data/cards/와 달라요. python3 tools/build_data.py 를 실행해서 다시 만든 뒤 커밋하세요.")
            sys.exit(1)
        print("✓ js/data.js가 카드 파일과 같아요")
        return
    open(OUT_JS, "w", encoding="utf-8").write(js)
    print(f"✓ js/data.js 만들기 완료 (앱에 넣은 카드 {len(published(cards))}장)")
    try:
        build_xlsx(cards, issuers, dic)
        print("✓ 엑셀 만들기 완료:", os.path.relpath(OUT_XLSX, ROOT))
    except ImportError:
        print("· openpyxl이 없어서 엑셀은 건너뛰었어요 (pip install openpyxl)")


if __name__ == "__main__":
    main()
