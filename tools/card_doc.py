#!/usr/bin/env python3
"""카드별 혜택 계산 설명서 만들기 — data/cards/<카드사>/<카드 id>.json 옆에 <카드 id>.md 를 만들어요.

실행 (저장소 맨 바깥에서):
    python3 tools/card_doc.py                    → 모든 카드의 설명서를 새로 만들어요
    python3 tools/card_doc.py hyundai-teens      → 카드 하나만 (카드 id, 여러 개 가능)
    python3 tools/card_doc.py --check            → 만들지 않고, 설명서가 카드 파일과 같은지만 확인

왜 필요한가요?
  카드 파일(JSON)은 컴퓨터가 읽기 좋지만, 사람이 "이 카드는 어떻게 계산되지?"를 알기는 어려워요.
  설명서에는 카드 1장의 계산 방법을 사람이 읽는 말로 적어요.
    - A. 계산하는 혜택 : 할인율·한도·실적·조건과 "1만원 내면 얼마" 예시
    - 통합한도·실적 구간 : 여러 혜택이 같이 쓰는 한도
    - B. 안내만 하는 혜택 : 앱이 금액을 계산하지 않는 혜택 (라운지·바우처 등)
    - C. 뺀 내용 / 정리 메모 : PDF에 있지만 일부러 안 넣은 것과 그 이유 (사람이 직접 적어요)

  설명서는 두 부분이에요.
    1) 위쪽 "자동" 부분 : 이 도구가 JSON을 읽어서 만들어요. 그래서 JSON과 항상 같아요. 손으로 고치면 덮어써져요.
    2) 아래쪽 "직접 적는" 부분 : `<!-- 자동 생성 끝 -->` 줄 아래. 이 도구가 건드리지 않아요.
       C단계로 뺀 내용, 근사치 환산 기준, 검수할 때 볼 곳처럼 JSON에 담기 어려운 판단을 적어요.

계산 순서는 앱(js/calc.js의 calc 함수)과 같게 적었어요. calc.js 순서를 바꾸면 여기 CALC_STEPS도 고쳐 주세요.
"""
import glob
import json
import os
import sys

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
CARDS_DIR = os.path.join(ROOT, "data", "cards")
# 금액을 계산하지 않는 혜택 유형 (js/util.js NOT_CALC와 같게). 이 유형이면 "B. 안내만"으로 분류해요.
NOT_CALC = {"가격고정", "무료제공", "멤버십", "수수료면제"}
# 자동 부분과 직접 적는 부분을 나누는 줄
MARK = "<!-- 자동 생성 끝 : 이 줄 위는 tools/card_doc.py가 JSON으로 다시 만들어요. 아래는 직접 적는 곳이에요 -->"
# 처음 만들 때 넣는 "직접 적는 부분" 틀
HAND_TEMPLATE = """
## C. 뺀 내용

- (PDF에 있지만 결제 순간 카드 선택과 상관없어서 넣지 않은 것과 그 이유)

## 정리 메모

- (A·B로 나눈 이유, 근사치로 환산한 기준, 검수할 때 PDF에서 볼 곳)
"""
# 앱의 계산 순서 (js/calc.js calc 함수). 카드마다 쓰는 단계만 골라서 보여줘요.
CALC_STEPS = [
    ("pack", "서비스팩: 고른 팩의 혜택만 계산해요"),
    ("perf", "지난달 실적: 혜택 줄의 실적 조건(`perf`)보다 적으면 0원이에요"),
    ("perf_below", "실적 구간: `perf_below`가 있는 줄은 실적이 그 금액 이상이면 0원이 되고, 윗 구간 줄이 대신 계산돼요"),
    ("date", "날짜: 요일·날짜 조건(`date`)과 기간(`from`~`until`) 밖이면 0원이에요"),
    ("min", "결제 금액: 건당 최소 금액(`min`)보다 적거나, `under` 이상이면 0원이에요"),
    ("notcalc", "B단계(`무료제공`·`멤버십` 등)는 여기서 멈추고 \"이런 혜택도 있어요\"로만 보여줘요"),
    ("value", "혜택 금액: 결제 금액 × 할인율(`rate`) 또는 정액(`fixed`). 1회 최대(`per_max`)가 있으면 그만큼까지만"),
    ("cnt", "횟수: 일·월·분기·연 횟수를 다 썼으면 0원이에요 (`cnt_ids`로 묶인 혜택은 횟수를 같이 써요)"),
    ("lim", "한도: 일 한도·월 한도·통합한도 중 가장 적게 남은 것까지만 받아요"),
    ("pay", "결제 조건: `pay` 문구는 화면에 안내로 보여줘요. KB Pay·하나페이 앱 설치·하나은행 결제계좌처럼 앱이 아는 조건(js/calc.js `PAY_APPS`)은 설정에서 켜야 계산되고, 안 켜면 \"○○하면 N원 더\"로만 안내해요"),
    ("best", "카드 안에서: 같은 결제에 맞는 혜택이 여러 줄이면 가장 큰 1줄만 받아요. `stack`이 \"동시 적용\"이면 다른 1줄과 더해요"),
]


def read_json(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def won(n):
    """12000 → '12,000원'"""
    return f"{int(n):,}원"


def man(n):
    """300000 → '30만원', 15000 → '1만5천원', 4000 → '4천원' (화면 문구와 비슷하게)"""
    n = int(n)
    if n >= 10000 and n % 10000 == 0:
        return f"{n // 10000:,}만원"
    if n >= 10000 and n % 1000 == 0:
        return f"{n // 10000:,}만{(n % 10000) // 1000}천원"
    if n < 10000 and n % 1000 == 0:
        return f"{n // 1000}천원"
    return won(n)


def pct(rate):
    """0.017 → '1.7%' (js/util.js pct와 같게. 반올림으로 1.7%를 2%로 보여주지 않아요)"""
    s = f"{rate * 100:.2f}".rstrip("0").rstrip(".")
    return s + "%"


def cell(s):
    """표 칸 안에 들어갈 글자: 줄바꿈·'|'가 있으면 표가 깨져서 바꿔요"""
    return str(s or "").replace("|", "/").replace("\n", " ").strip()


def perf_need(perf):
    """'30만원 이상' → 300000. 계산 안 되는 문구면 None"""
    import re
    m = re.match(r"^(\d+)만원 이상", str(perf or ""))
    return int(m.group(1)) * 10000 if m else None


def pool_limit(pools, name, last):
    """통합한도 구간 중 지난달 실적 last에 맞는 한도 (calc.js poolLimit와 같게)"""
    for lo, hi, lim in pools.get(name, []):
        if last >= lo and (hi is None or last < hi):
            return lim
    return 0


def amount_of(b):
    """예시에 쓸 결제 금액: 보통 1만원. 최소 금액이 더 크면 그 금액, `under` 미만이어야 하면 그 아래로"""
    amt = max(10000, b.get("min") or 0)
    if b.get("under") and amt >= b["under"]:
        amt = max(b.get("min") or 0, b["under"] - 1000, 1000)
    return amt


def example(b, all_pools):
    """혜택 1줄을 '1만원 → 1,000원'처럼 계산해 보여줘요. 지난 기록이 없다고(한도를 하나도 안 썼다고) 보고 계산해요."""
    amt = amount_of(b)
    if b.get("rate"):
        v = amt * b["rate"]
        how = f"{won(amt)} × {pct(b['rate'])}"
    elif b.get("fixed"):
        v = b["fixed"]
        how = f"{won(amt)} 결제 → 정액"
    else:
        return ""
    caps = []
    if b.get("per_max"):
        caps.append(("1회 최대", b["per_max"]))
    if b.get("day_lim"):
        caps.append(("일 한도", b["day_lim"]))
    if b.get("mon_lim"):
        caps.append(("월 한도", b["mon_lim"]))
    need = perf_need(b.get("perf")) or 0
    for key in ("pool", "pool2"):
        if b.get(key):
            caps.append((f"{b[key]} 한도", pool_limit(all_pools, b[key], need)))
    out = int(v)
    tail = ""
    for lab, lim in caps:
        if lim is not None and lim < out:
            out, tail = int(lim), f" ({lab} {won(lim)}까지)"
    return f"{how} = {won(out)}{tail}"


def value_text(b):
    if b.get("rate"):
        return pct(b["rate"])
    if b.get("fixed"):
        return won(b["fixed"])
    return "-"


def cond_text(b):
    """조건 칸: 실적·최소 금액·날짜·결제 수단 등 계산에 쓰는 조건을 짧게"""
    xs = []
    perf = b.get("perf")
    if perf and perf != "없음":
        xs.append(f"실적 {perf}")
    if b.get("perf_below"):
        xs.append(f"실적 {man(b['perf_below'])} 미만일 때 (이상이면 윗 구간 줄)")
    if b.get("perf_sal_free"):
        xs.append("급여이체 시 실적 면제")
    if b.get("min"):
        xs.append(f"{man(b['min'])} 이상 결제")
    if b.get("under"):
        xs.append(f"{man(b['under'])} 미만 결제")
    if b.get("date"):
        xs.append(str(b["date"]))
    if b.get("from") or b.get("until"):
        xs.append(f"기간 {b.get('from') or ''}~{b.get('until') or ''}")
    if b.get("all"):
        xs.append("모든 가맹점 기본 혜택" + (" (온라인만)" if b.get("online") else ""))
    if b.get("ex_cats"):
        xs.append("제외 분류: " + ", ".join(b["ex_cats"]))
    if b.get("pack"):
        xs.append(f"서비스팩 {b['pack']}")
    if b.get("pay"):
        xs.append(str(b["pay"]))
    if b.get("stack"):
        xs.append(str(b["stack"]))
    if b.get("noperf"):
        xs.append("이 혜택 받은 결제는 실적에서 빠짐")
    return " · ".join(cell(x) for x in xs) or "-"


def limit_text(b):
    xs = []
    if b.get("per_max"):
        xs.append(f"1회 최대 {won(b['per_max'])}")
    if b.get("day_lim"):
        xs.append(f"일 {won(b['day_lim'])}")
    if b.get("mon_lim"):
        xs.append(f"월 {won(b['mon_lim'])}")
    for key in ("pool", "pool2"):
        if b.get(key):
            xs.append(f"통합 `{b[key]}`")
    for f, lab in (("day_cnt", "일"), ("mon_cnt", "월"), ("q_cnt", "분기"), ("yr_cnt", "연")):
        if b.get(f):
            s = f"{lab} {b[f]}회"
            if b.get(f + "_sal") is not None:
                s += f" (급여이체 {b[f + '_sal']}회)"
            xs.append(s)
    if b.get("cnt_ids"):
        xs.append("횟수 공유: " + ", ".join(b["cnt_ids"]))
    return " · ".join(xs) or "없음"


def used_steps(card, a_rows, b_rows):
    """이 카드에서 실제로 쓰는 계산 단계만 고르기 (안 쓰는 단계까지 적으면 읽기 어려워요)"""
    keys = set()
    rows = a_rows + b_rows
    if card.get("packs"):
        keys.add("pack")
    if any(perf_need(b.get("perf")) for b in rows):
        keys.add("perf")
    if any(b.get("perf_below") for b in rows):
        keys.add("perf_below")
    if any(b.get("date") or b.get("from") or b.get("until") for b in rows):
        keys.add("date")
    if any(b.get("min") or b.get("under") for b in rows):
        keys.add("min")
    if b_rows:
        keys.add("notcalc")
    if a_rows:
        keys |= {"value", "best"}
    if any(b.get(k) for b in a_rows for k in ("day_cnt", "mon_cnt", "q_cnt", "yr_cnt")):
        keys.add("cnt")
    if any(b.get(k) for b in a_rows for k in ("day_lim", "mon_lim", "pool", "pool2")):
        keys.add("lim")
    if any(b.get("pay") for b in a_rows):
        keys.add("pay")
    return [t for k, t in CALC_STEPS if k in keys]


def auto_part(card, path):
    bens = card.get("benefits") or []
    a_rows = [b for b in bens if b.get("typ") not in NOT_CALC]
    b_rows = [b for b in bens if b.get("typ") in NOT_CALC]
    pools = card.get("pools") or {}
    src = card.get("source") or {}
    L = [f"# {card.get('name')} — 혜택 계산 설명서", ""]
    L.append("> 이 카드 1장의 혜택을 앱이 **어떻게 계산하는지** 적은 문서예요. "
             "원본은 같은 폴더의 `" + os.path.basename(path) + "`이고, 위쪽은 `python3 tools/card_doc.py`가 만들어요.")
    L.append("> 금액은 참고용 \"약 ○원\"이에요. 실제 혜택은 카드사 기준이 우선이에요.")
    L += ["", "| 항목 | 내용 |", "|---|---|"]
    L.append(f"| 카드사 · 종류 | {card.get('issuer')} · {card.get('kind')} |")
    fee = card.get("fee")
    L.append(f"| 연회비 | {won(fee) if fee else '없음'} |" if fee is not None else "| 연회비 | 확인 필요 |")
    L.append(f"| 상태 | {card.get('status')} " + ("(앱에 들어가요)" if card.get("status") in ("공개", "단종") else "(사람이 PDF와 대조하면 `공개`로 바꿔요)") + " |")
    L.append(f"| 출처 | {cell(src.get('text'))} |")
    if src.get("checked_at") or src.get("checked_by"):
        L.append(f"| 확인 | {src.get('checked_at') or '-'} · {src.get('checked_by') or '-'} |")
    if card.get("note"):
        L.append(f"| 참고 | {cell(card['note'])} |")
    if card.get("pool"):
        L.append(f"| 카드 전체 통합한도 | `{card['pool']}` |")
    L.append(f"| 혜택 줄 수 | A. 계산 {len(a_rows)}줄 · B. 안내만 {len(b_rows)}줄 |")

    # 실적 구간: 혜택 줄에 나오는 실적 조건을 작은 순서로 모아요
    perfs = sorted({perf_need(b.get("perf")) for b in bens if perf_need(b.get("perf"))})
    others = sorted({str(b.get("perf")) for b in bens if b.get("perf") and b.get("perf") != "없음" and not perf_need(b.get("perf"))})
    L += ["", "## 지난달 실적 구간", ""]
    if not perfs and not others:
        L.append("실적 조건이 없어요. 지난달에 얼마를 썼든 같은 혜택이에요.")
    else:
        if any((b.get("perf") or "없음") == "없음" for b in a_rows):
            L.append("- 실적 없이: " + ", ".join(f"`{b['id']}`" for b in a_rows if (b.get("perf") or "없음") == "없음"))
        for p in perfs:
            ids = [b["id"] for b in bens if perf_need(b.get("perf")) == p]
            L.append(f"- {man(p)} 이상: " + ", ".join(f"`{i}`" for i in ids))
        for o in others:
            ids = [b["id"] for b in bens if str(b.get("perf")) == o]
            L.append(f"- {cell(o)} (앱이 계산하지 못해 \"확인 필요\"로 보여요): " + ", ".join(f"`{i}`" for i in ids))
    pe = card.get("perf_exclude") or {}
    if pe.get("cats") or pe.get("re"):
        L.append("")
        L.append("앱이 실적에서 빼는 결제: " + ", ".join(pe.get("cats") or []) + (f" · 가맹점 이름 `{pe['re']}`" if pe.get("re") else "")
                 + (f" ({cell(pe.get('why'))})" if pe.get("why") else ""))
    if card.get("perf_rules"):
        L.append("")
        L.append("실적 제외 (카드사 기준, 글로만): " + "; ".join(cell(x) for x in card["perf_rules"]))

    if pools:
        L += ["", "## 통합한도", "", "여러 혜택이 한도 하나를 같이 써요. 지난달 실적에 따라 한도가 달라져요.", "",
              "| 이름 | 실적 구간 → 월 한도 | 같이 쓰는 혜택 |", "|---|---|---|"]
        for name, rows in pools.items():
            seg = ", ".join(f"{man(lo)}{'~' + man(hi) + ' 미만' if hi else ' 이상'} → {won(lim)}" for lo, hi, lim in rows)
            ids = [b["id"] for b in bens if name in (b.get("pool"), b.get("pool2"))] + (["카드 전체"] if card.get("pool") == name else [])
            L.append(f"| `{name}` | {seg} | {', '.join(ids) or '-'} |")

    L += ["", "## A. 계산하는 혜택", ""]
    if not a_rows:
        L.append("금액을 계산하는 혜택이 없어요. 이 카드는 추천 1위로 올라가지 않고, 아래 \"안내만\" 혜택으로만 보여요.")
    else:
        L += ["| id | 묶음 | 분류 | 가맹점 | 혜택 | 얼마나 | 한도·횟수 | 조건 | 예시 (한도 안 썼을 때) |",
              "|---|---|---|---|---|---|---|---|---|"]
        for b in a_rows:
            L.append(f"| `{b['id']}` | {cell(b.get('grp'))} | {cell(b.get('cat'))} | {cell(b.get('merch'))} | {cell(b.get('typ'))} | "
                     f"{value_text(b)} | {cell(limit_text(b))} | {cond_text(b)} | {cell(example(b, pools))} |")
        extra = [b for b in a_rows if b.get("etc")]
        if extra:
            L += ["", "기타 조건 (계산에는 안 쓰고 화면에 글로 보여줘요)", ""]
            L += [f"- `{b['id']}`: {cell(b['etc'])}" for b in extra]

    L += ["", "## 계산 순서", "", "결제 1건이 들어오면 혜택 줄마다 아래 순서로 따져요 (js/calc.js `calc`).", ""]
    L += [f"{i}. {t}" for i, t in enumerate(used_steps(card, a_rows, b_rows), 1)]

    L += ["", "## B. 안내만 하는 혜택", ""]
    if not b_rows:
        L.append("없어요.")
    else:
        L += ["| id | 분류 | 혜택 | 유형 | 횟수·조건 |", "|---|---|---|---|---|"]
        for b in b_rows:
            cond = " · ".join(x for x in [limit_text(b) if limit_text(b) != "없음" else "", cond_text(b) if cond_text(b) != "-" else "", cell(b.get("etc"))] if x)
            L.append(f"| `{b['id']}` | {cell(b.get('cat'))} | {cell(b.get('merch'))} | {cell(b.get('typ'))} | {cond or '-'} |")

    checks = [b for b in bens if b.get("check")]
    L += ["", "## 확인이 필요한 점", ""]
    if checks:
        L += [f"- `{b['id']}`: {cell(b['check'])}" for b in checks]
    else:
        L.append("없어요.")
    L += [""]
    return "\n".join(L)


def doc_path(card_path):
    return os.path.splitext(card_path)[0] + ".md"


def build(card_path):
    """(설명서 경로, 새 내용) — 직접 적는 부분은 기존 파일에서 그대로 가져와요"""
    card = read_json(card_path)
    md = doc_path(card_path)
    hand = HAND_TEMPLATE
    if os.path.exists(md):
        old = open(md, encoding="utf-8").read()
        # 표시 줄이 있으면 그 아래만, 없으면(처음 손으로 쓴 파일) 전체를 직접 적는 부분으로 봐요
        hand = old.split(MARK, 1)[1] if MARK in old else "\n" + old.strip() + "\n"
    # 표시 줄 바로 뒤부터가 직접 적는 부분이라, 몇 번을 다시 만들어도 같은 내용이 나와요
    return md, auto_part(card, card_path) + MARK + hand


def main(argv):
    check = "--check" in argv
    ids = [a for a in argv if not a.startswith("--")]
    paths = sorted(glob.glob(os.path.join(CARDS_DIR, "*", "*.json")))
    if ids:
        paths = [p for p in paths if os.path.splitext(os.path.basename(p))[0] in ids]
        missing = set(ids) - {os.path.splitext(os.path.basename(p))[0] for p in paths}
        if missing:
            sys.exit("카드 파일을 못 찾았어요: " + ", ".join(sorted(missing)))
    stale = []
    for p in paths:
        md, text = build(p)
        old = open(md, encoding="utf-8").read() if os.path.exists(md) else None
        if old == text:
            continue
        if check:
            stale.append(os.path.relpath(md, ROOT))
        else:
            with open(md, "w", encoding="utf-8") as f:
                f.write(text)
    if check:
        if stale:
            print("설명서가 카드 파일과 달라요. python3 tools/card_doc.py 를 실행해 주세요:")
            print("\n".join("  " + s for s in stale))
            sys.exit(1)
        print(f"설명서 {len(paths)}개 모두 카드 파일과 같아요")
    else:
        print(f"설명서 {len(paths)}개 확인 → 바뀐 것만 새로 썼어요")


if __name__ == "__main__":
    main(sys.argv[1:])
