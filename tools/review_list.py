#!/usr/bin/env python3
"""검수 목록 만들기 — 아직 공개 전인 카드(AI 초안·초안·검수 중)를 사람이 PDF와 대조할 수 있게 한 장으로 모아요.

실행 (저장소 맨 바깥에서):
    python3 tools/review_list.py          → docs/검수목록.md

왜 필요한가요?
  AI가 만든 카드 파일은 애매한 곳마다 혜택 줄의 `check` 필드에 "무엇을 확인해야 하는지" 적어 둬요.
  하지만 카드가 100장이 넘으면 파일을 하나씩 열어서 check를 찾기 어려워요.
  이 도구는 카드별로 (1) 원본 PDF 위치, (2) check 항목, (3) 꼭 볼 숫자(할인율·한도·실적)를 한 표로 모아 줘요.
  검수가 끝나 check를 지우거나 status를 "공개"로 바꾼 뒤 다시 돌리면 목록에서 빠져요.
"""
import glob
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "docs", "검수목록.md")
# 앱에 들어가는 상태. 이 두 상태가 아닌 카드만 검수 목록에 넣어요.
PUBLISHED = {"공개", "단종"}


def pct(r):
    """0.015 → '1.5%' (반올림하면 1.7%가 2%가 되는 실수를 막으려고 소수점을 그대로 둬요)"""
    return f"{r * 100:g}%"


def rule_of(b):
    """혜택 한 줄을 사람이 PDF와 비교하기 쉬운 짧은 문장으로 (할인율/정액 · 한도 · 실적)"""
    parts = [pct(b["rate"]) if "rate" in b else (f"{b['fixed']:,}원" if "fixed" in b else b.get("typ", ""))]
    for k, lab in (("min", "{:,}원 이상"), ("per_max", "건당 {:,}원"), ("day_lim", "일 {:,}원"), ("mon_lim", "월 {:,}원"),
                   ("mon_cnt", "월 {}회"), ("yr_cnt", "연 {}회")):
        if b.get(k):
            parts.append(lab.format(b[k]))
    if b.get("pool"):
        parts.append(f"통합한도 {b['pool']}")
    if b.get("perf") and b["perf"] != "없음":
        parts.append(f"실적 {b['perf']}")
    return " · ".join(parts)


def main():
    cards = []
    for f in sorted(glob.glob(os.path.join(ROOT, "data", "cards", "*", "*.json"))):
        c = json.load(open(f, encoding="utf-8"))
        if c.get("status") not in PUBLISHED:
            c["_path"] = os.path.relpath(f, ROOT)
            cards.append(c)
    cards.sort(key=lambda c: (c.get("order") or 0))
    n_check = sum(1 for c in cards for b in c.get("benefits", []) if b.get("check"))

    L = ["# 검수 목록 (자동 생성 — 직접 고치지 마세요)", "",
         "`python3 tools/review_list.py`가 공개 전 카드 파일에서 만들어요. 검수가 끝나면 카드 파일의 `check`를 지우거나 고치고, "
         "`status`를 `공개`로 바꾼 뒤 이 도구를 다시 돌리면 목록에서 빠져요.", "",
         f"- 공개 전 카드 **{len(cards)}장**, 확인이 필요한 줄(`check`) **{n_check}개**",
         "- 순서: 카드 파일을 PDF와 나란히 놓고 → 아래 '확인 필요'부터 → 그다음 '혜택 숫자' 표의 할인율·한도·실적을 대조해요.", "",
         "## 1. 확인 필요(`check`)가 있는 카드", ""]
    for c in cards:
        checks = [b for b in c.get("benefits", []) if b.get("check")]
        if not checks:
            continue
        pdf = re.search(r"data/[^,)]+\.pdf", (c.get("source") or {}).get("text", ""))
        L.append(f"### {c['name']}  `{c['id']}`")
        L.append(f"- 파일: `{c['_path']}`" + (f" · PDF: `{pdf.group(0)}`" if pdf else ""))
        for b in checks:
            L.append(f"- [ ] **{b['id']}** {b.get('merch', '')} ({rule_of(b)}) — {b['check']}")
        L.append("")

    L += ["## 2. 모든 공개 전 카드의 혜택 숫자 (PDF 대조용)", "",
          "| 카드 | 상태 | 연회비 | 혜택 줄 | 확인 필요 |", "|---|---|---:|---:|---:|"]
    for c in cards:
        bs = c.get("benefits", [])
        L.append(f"| {c['name']} | {c.get('status')} | {c.get('fee') or 0:,}원 | {len(bs)} | {sum(1 for b in bs if b.get('check'))} |")
    L.append("")
    for c in cards:
        L.append(f"<details><summary>{c['name']} — 혜택 {len(c.get('benefits', []))}줄</summary>")
        L.append("")
        for b in c.get("benefits", []):
            L.append(f"- [ ] {b['id']} · {b.get('cat')} · {b.get('merch')} · {rule_of(b)}")
        L += ["", "</details>", ""]

    open(OUT, "w", encoding="utf-8").write("\n".join(L))
    print(f"✓ {os.path.relpath(OUT, ROOT)} 만들기 완료 (카드 {len(cards)}장, 확인 필요 {n_check}개)")


if __name__ == "__main__":
    main()
