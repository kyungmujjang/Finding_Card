#!/usr/bin/env python3
"""카드사 새 이벤트 알림 — 카드사 이벤트 "목록"만 읽어서, 지난번에 없던 이벤트를 알려줘요.

실행 (저장소 맨 바깥에서, 설치할 것 없음):
    python3 tools/watch_events.py              # 새 이벤트를 찾아서 build/events_new.md에 적어요
    python3 tools/watch_events.py --all        # 기억과 상관없이 지금 진행 중인 이벤트를 모두 적어요

하는 일과 하지 않는 일
  - 이벤트 "목록"의 제목·기간·태그만 읽어요. 상세 페이지·이미지는 읽지 않아요.
  - 카드 데이터(data/cards/)는 고치지 않아요. 무엇을 넣을지는 사람이 정해요.
    (넣는 기준: data/README.md "데이터 정리 기준", 프로모션은 기간·자동 적용·자주 쓰는 곳일 때만, until 필수)
  - 사용자 기록과는 아무 상관이 없어요. 앱에도 들어가지 않는 개발용 도구예요 (tools/는 배포 안 돼요).

예의 지키기 (카드사 서버에 부담 주지 않기)
  - 매번 robots.txt를 먼저 읽고, 막힌 주소면 그 카드사는 건너뛰어요.
  - 누가 읽는지 알 수 있게 USER_AGENT에 이 도구 이름과 레포 주소를 적어요. 브라우저인 척하지 않아요.
  - 한 쪽 읽을 때마다 DELAY초 쉬고, 최대 MAX_PAGES쪽까지만 읽어요. GitHub Actions에서 하루 1번 돌아요.

어떤 카드사를 읽나요? (2026-10-30 robots.txt 확인)
  - KB국민카드: 읽어요. 이벤트 목록(/BON/)이 허용돼 있어요.
  - 신한카드: 안 읽어요. 이벤트 목록 데이터가 막힌 주소(/mob/)에서 와요.
  - IBK기업은행, 삼성카드: 안 읽어요. 일반 프로그램은 전부 막혀 있어요 (Disallow: /).
  - 하나카드: 안 읽어요. 검색엔진 등 이름을 적은 프로그램만 허용하고 있어서, 뜻을 존중해 빼 두었어요.
  - 현대카드: 안 읽어요. 접속을 끊어서 robots.txt도 못 읽었어요.
  새 카드사를 넣으려면 robots.txt·이용약관을 먼저 확인하고 SOURCES에 함수를 추가해요.

기억 파일 (build/events_seen.json, git에 안 올라가요)
  - 처음 돌리면 지금 있는 이벤트를 "이미 본 것"으로 저장만 하고 알리지 않아요 (150개가 한꺼번에 오지 않게).
  - GitHub Actions에서는 캐시로 이 파일을 다음 실행에 넘겨줘요 (.github/workflows/watch-events.yml).
"""
import argparse, html, json, re, sys, time, urllib.parse, urllib.request, urllib.robotparser
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
STATE = ROOT / "build" / "events_seen.json"
REPORT = ROOT / "build" / "events_new.md"
USER_AGENT = "FindingCardEventWatcher/0.1 (+https://github.com/kyungmujjang/Finding_Card)"
DELAY = 2          # 한 쪽 읽고 쉬는 시간(초)
MAX_PAGES = 25     # 카드사마다 최대 몇 쪽까지 (KB는 2026-10 기준 13쪽쯤)
TIMEOUT = 30
FORGET_DAYS = 60   # 끝난 지 이만큼 지난 이벤트는 기억에서 지워요 (파일이 계속 커지지 않게)

_robots = {}


def allowed(url):
    """robots.txt가 이 주소를 우리 도구에게 허락하는지. 못 읽으면 안전하게 '안 됨'으로 봐요."""
    p = urllib.parse.urlsplit(url)
    base = f"{p.scheme}://{p.netloc}"
    if base not in _robots:
        rp = urllib.robotparser.RobotFileParser()
        try:
            req = urllib.request.Request(base + "/robots.txt", headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
                rp.parse(r.read().decode("utf-8", "replace").splitlines())
        except Exception as e:
            print(f"  robots.txt를 못 읽었어요 ({e}) → 건너뛰어요")
            rp = None
        _robots[base] = rp
    rp = _robots[base]
    return bool(rp) and rp.can_fetch(USER_AGENT, url)


def fetch(url, form=None):
    data = urllib.parse.urlencode(form).encode() if form is not None else None
    req = urllib.request.Request(url, data=data, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
        return r.read().decode("utf-8", "replace")


def clean(s):
    """HTML 조각 → 한 줄 글자 (<br>은 띄어쓰기로)"""
    s = re.sub(r"<br\s*/?>", " ", s, flags=re.I)
    s = re.sub(r"<[^>]+>", "", s)
    return re.sub(r"\s+", " ", html.unescape(s)).strip()


# ---------- 카드사별 읽는 방법 ----------
# 함수 하나가 카드사 하나예요. [{id, title, start, end, tags, url}]를 돌려줘요. 날짜는 "2026-11-30" 모양.

KB_LIST = "https://card.kbcard.com/BON/DVIEW/HBBMCXCRVNEC0001"
KB_DETAIL = "https://card.kbcard.com/BON/DVIEW/HBBMCXCRVNEC0001?mainCC=a&eventNum={}"
# 목록의 이벤트 하나: <a href="javascript:goDetail('1002559', ...)"> … <span class="subject">제목</span>
#   <span class="date">2026.11.01~2026.11.30</span> … <em class="sale">할인</em>
KB_ITEM = re.compile(r"goDetail\('(\d+)'.*?class=\"subject\">(.*?)</span>.*?class=\"date\">(.*?)</span>(.*?)</li>", re.S)


def kb_events():
    # 홈페이지의 "다음 쪽" 버튼이 하는 것과 같은 요청이에요 (pageCount만 바꿔서 보내요)
    url = KB_LIST + "?isAjax=Y&isNoFrame=Y"
    if not allowed(url):
        print("  robots.txt에서 막혀 있어요 → 건너뛰어요")
        return []
    out, ids = [], set()
    for page in range(1, MAX_PAGES + 1):
        if page > 1:
            time.sleep(DELAY)
        text = fetch(url, {"pageCount": page, "카드이벤트구분": "", "이벤트혜택구분": "ALL"})
        items = KB_ITEM.findall(text)
        fresh = [it for it in items if it[0] not in ids]
        if not fresh:      # 마지막 쪽을 넘으면 빈 목록이 와요
            break
        for eid, subject, period, rest in fresh:
            ids.add(eid)
            m = re.findall(r"(\d{4})\.(\d{2})\.(\d{2})", period)
            start, end = (["-".join(d) for d in m] + [None, None])[:2]
            out.append({
                "id": "kb-" + eid, "title": clean(subject), "start": start, "end": end,
                "tags": [clean(t) for t in re.findall(r"<em[^>]*>(.*?)</em>", rest, re.S) if clean(t)],
                "url": KB_DETAIL.format(eid),
            })
    return out


SOURCES = [
    {"issuer": "KB국민카드", "folder": "kb", "read": kb_events},
]


# ---------- 넣을지 판단을 돕는 힌트 ----------
# 사람이 고를 때 참고만 해요. 최종 판단은 data/README.md 기준으로.
SKIP_WORDS = {
    "응모": "응모해야 받는 이벤트 → 빼기 후보",
    "경품": "경품·추첨 → 빼기 후보",
    "추첨": "경품·추첨 → 빼기 후보",
    "신규": "신규 가입 이벤트 → 빼기 (가진 카드만 비교해요)",
    "첫 결제": "첫 결제 이벤트 → 빼기 후보",
    "금리": "대출·금리 → 빼기 (결제 카드 고르기와 상관없어요)",
    "카드론": "대출·금리 → 빼기 (결제 카드 고르기와 상관없어요)",
    "현금서비스": "대출·금리 → 빼기 (결제 카드 고르기와 상관없어요)",
    "무이자": "무이자 할부 → 빼기 (금액 혜택이 아니에요)",
}


def hints(ev, our_cards):
    words = ev["title"] + " " + " ".join(ev["tags"])
    out = sorted({msg for w, msg in SKIP_WORDS.items() if w in words})
    if ev["start"] and ev["end"]:
        days = (date.fromisoformat(ev["end"]) - date.fromisoformat(ev["start"])).days
        if days < 60:
            out.append(f"기간 {days + 1}일 → 단발성이면 빼기 (3개월 이상이나 매번 되풀이될 때만 넣어요)")
    named = [c for c in our_cards if c in ev["title"]]
    if named:
        out.insert(0, "우리 앱 카드: " + ", ".join(named))
    return out


def our_card_names(folder):
    """data/cards/<카드사>/의 카드 이름·줄임말. 이벤트 제목에 나오면 표시해 줘요."""
    names = set()
    for f in (ROOT / "data" / "cards" / folder).glob("*.json"):
        d = json.loads(f.read_text(encoding="utf-8"))
        for k in ("short", "name"):
            if len(d.get(k) or "") >= 2:
                names.add(d[k])
    return sorted(names, key=len, reverse=True)


# ---------- 보고서 ----------
def report(new_by_issuer, total):
    today = date.today().isoformat()
    lines = [f"# 카드사 새 이벤트 ({today})", "",
             f"지난번 확인 뒤 새로 생긴 이벤트가 **{total}개** 있어요. 목록의 제목·기간만 읽었어요.",
             "",
             "앱에 넣을지는 사람이 정해요. 기준: 카드사가 기간을 공지했고, 응모 없이 자동 적용되고, "
             "자주 가는 곳이고(월 1,000원 이상), 3개월 이상 가거나 되풀이될 때만 넣어요. 넣을 때는 `until` 필수예요 "
             "(`data/README.md` \"데이터 정리 기준\").", ""]
    for issuer, evs in new_by_issuer.items():
        if not evs:
            continue
        lines += [f"## {issuer} ({len(evs)}개)", "", "| 이벤트 | 기간 | 태그 | 참고 |", "|---|---|---|---|"]
        for ev in sorted(evs, key=lambda e: (e["end"] or "9999")):
            period = f"{ev['start'] or '?'} ~ {ev['end'] or '?'}"
            title = ev["title"].replace("|", "\\|")
            lines.append(f"| [{title}]({ev['url']}) | {period} | {', '.join(ev['tags'])} | {'<br>'.join(ev['hints'])} |")
        lines.append("")
    lines += ["---", "자동으로 만든 이슈예요 (`tools/watch_events.py`, GitHub Actions \"카드사 새 이벤트 알림\")."]
    return "\n".join(lines) + "\n"


def main():
    ap = argparse.ArgumentParser(description="카드사 이벤트 목록에서 새 이벤트 찾기")
    ap.add_argument("--all", action="store_true", help="기억과 상관없이 지금 진행 중인 이벤트를 모두 보고서에 적기")
    ap.add_argument("--state", type=Path, default=STATE)
    ap.add_argument("--report", type=Path, default=REPORT)
    args = ap.parse_args()

    first_run = not args.state.exists()
    seen = {} if first_run else json.loads(args.state.read_text(encoding="utf-8"))
    today = date.today().isoformat()
    new_by_issuer, total, failed = {}, 0, []

    for src in SOURCES:
        print(f"[{src['issuer']}] 이벤트 목록 읽는 중…")
        try:
            events = src["read"]()
        except Exception as e:
            # 한 카드사가 실패해도 다른 카드사는 계속해요. 사이트가 바뀌었을 수 있어요.
            print(f"  실패했어요: {e}")
            failed.append(src["issuer"])
            continue
        print(f"  진행 중 {len(events)}개")
        cards = our_card_names(src["folder"])
        new = []
        for ev in events:
            if ev["end"] and ev["end"] < today:
                continue                      # 이미 끝난 이벤트
            if args.all or (ev["id"] not in seen and not first_run):
                ev["hints"] = hints(ev, cards)
                new.append(ev)
            seen.setdefault(ev["id"], {"title": ev["title"], "end": ev["end"], "first_seen": today})
        new_by_issuer[src["issuer"]] = new
        total += len(new)

    # 끝난 지 오래된 이벤트는 기억에서 지워요
    old = (date.today() - timedelta(days=FORGET_DAYS)).isoformat()
    seen = {k: v for k, v in seen.items() if not v.get("end") or v["end"] >= old}
    args.state.parent.mkdir(parents=True, exist_ok=True)
    args.state.write_text(json.dumps(seen, ensure_ascii=False, indent=1), encoding="utf-8")

    if first_run and not args.all:
        print(f"처음 실행이라 지금 있는 이벤트 {len(seen)}개를 기억만 했어요. 다음 실행부터 새 이벤트를 알려줘요.")
        args.report.unlink(missing_ok=True)
    elif total:
        args.report.write_text(report(new_by_issuer, total), encoding="utf-8")
        print(f"새 이벤트 {total}개 → {args.report.relative_to(ROOT) if args.report.is_relative_to(ROOT) else args.report}")
    else:
        print("새 이벤트가 없어요.")
        args.report.unlink(missing_ok=True)

    # 모든 카드사를 못 읽었으면 실패로 끝내요 (Actions에서 빨간 ✗로 보여서 사이트가 바뀐 걸 알 수 있어요)
    if failed and len(failed) == len(SOURCES):
        sys.exit(1)


if __name__ == "__main__":
    main()
