"""
부대별 식단 받기 — 국방부 공공데이터 OpenAPI → data/meals/raw/<부대 번호>.json

왜 이렇게 하나요?
  식단은 국방부 OpenAPI(openapi.mnd.go.kr)로만 받을 수 있고, 인증키가 필요해요.
  앱이 직접 부르면 인증키가 모두에게 보여서, CLAUDE.md 규칙대로 GitHub Actions가 받아서
  data/meals/raw/ 에 저장 → tools/build_meals.py 로 앱 파일(js/meals/)을 만들고 → PR을 만드는 방식으로 해요
  (.github/workflows/meals-update.yml, 매주 월요일 아침).

API 모양 (확인한 것)
  https://openapi.mnd.go.kr/{인증키}/json/DS_TB_MNDT_DATEBYMLSVC_{부대 번호}/{시작}/{끝}/
  → {"DS_TB_MNDT_DATEBYMLSVC_5322": {"list_total_count": 12345, "row": [{"dates","brst","lunc","dinr",...}, ...]}}
  - 한 줄 = 그날 아침·점심·저녁의 음식 한 가지씩. 그래서 하루에 여러 줄이에요.
  - 몇 년 치가 다 들어 있어서(수만 줄) 전부 받지 않고 **끝에서부터** 최근 줄만 받아요 (날짜 순서로 쌓인다고 보고).
    끝쪽에 최근 날짜가 하나도 없으면(순서가 다르면) 처음부터 끝까지 다 받아요.
  - 한 번에 최대 1000줄까지 받을 수 있어요.

저장하는 것
  받은 줄(row)을 **고치지 않고 그대로**, 최근 KEEP_DAYS일(오늘 기준 앞 14일 ~ 앞으로 올라온 날 전부)만 남겨요.
  (몇 년 치 전부를 git에 넣으면 너무 커서요)

실행 (저장소 맨 바깥에서)
  MND_API_KEY=인증키 python3 tools/fetch_meals.py            → 모든 부대
  MND_API_KEY=인증키 python3 tools/fetch_meals.py 5322 7369  → 고른 부대만

인증키: 공공데이터포털(data.go.kr)에서 "국방부 부대별 식단" 활용 신청 → 국방부 OpenAPI 인증키.
GitHub에서는 Settings → Secrets → Actions 에 MND_API_KEY 로 넣어요.
필요한 것: 파이썬 3.9 이상 (기본 기능만 써요)
"""
import datetime
import json
import os
import re
import sys
import time
import urllib.request

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
DIR = os.path.join(ROOT, "data", "meals")
BASE = "https://openapi.mnd.go.kr"
PAGE = 1000          # API 한 번에 받을 수 있는 최대 줄 수
TAIL = 3000          # 끝에서부터 받을 줄 수 (하루 10~20줄 × 몇 달)
KEEP_DAYS = 14       # 오늘보다 며칠 전 식단까지 남길지

DATE_RE = re.compile(r"(\d{4})[-.]?(\d{2})[-.]?(\d{2})")


def units():
    """data/meals/units.json → [(부대 번호, 서비스 이름)]"""
    out = []
    for u in json.load(open(os.path.join(DIR, "units.json"), encoding="utf-8"))["units"]:
        if isinstance(u, str):
            out.append((u, "DS_TB_MNDT_DATEBYMLSVC_" + u))
        else:
            out.append((u["id"], u.get("service") or "DS_TB_MNDT_DATEBYMLSVC_" + u["id"]))
    return out


def get(key, service, start, end):
    url = f"{BASE}/{key}/json/{service}/{start}/{end}/"
    for attempt in range(3):   # 국방부 서버가 가끔 느려서 3번까지 다시 해 봐요
        try:
            with urllib.request.urlopen(url, timeout=30) as r:
                data = json.loads(r.read().decode("utf-8"))
            body = data.get(service)
            if body is None:   # 인증키 오류 등은 {"RESULT": {...}} 모양으로 와요
                raise RuntimeError(json.dumps(data, ensure_ascii=False)[:200])
            return body.get("list_total_count", 0), body.get("row") or []
        except Exception as e:
            if attempt == 2:
                raise
            print(f"  다시 시도 ({e})")
            time.sleep(2 * (attempt + 1))


def row_date(row):
    m = DATE_RE.search(str(row.get("dates") or ""))
    return f"{m.group(1)}-{m.group(2)}-{m.group(3)}" if m else ""


def fetch(key, service, since):
    total, _ = get(key, service, 1, 1)
    rows = []
    for s in range(max(1, total - TAIL + 1), total + 1, PAGE):
        rows += get(key, service, s, min(total, s + PAGE - 1))[1]
    if total and not any(row_date(r) >= since for r in rows):
        # 끝쪽에 최근 날짜가 없으면 순서가 다른 거예요 → 전부 받아요
        rows = []
        for s in range(1, total + 1, PAGE):
            rows += get(key, service, s, min(total, s + PAGE - 1))[1]
    # 날짜가 비어 있는 줄은 바로 앞 줄과 같은 날로 봐요(그날 이어지는 음식). 그래서 순서를 지키며 남겨요
    keep, last = [], ""
    for r in rows:
        d = row_date(r) or last
        last = d
        if d and d >= since:
            keep.append(r)
    return total, keep


def main():
    key = os.environ.get("MND_API_KEY", "").strip()
    if not key:
        raise SystemExit("✗ MND_API_KEY(국방부 OpenAPI 인증키)가 없어요. 맨 위 설명을 봐 주세요.")
    want = set(sys.argv[1:])
    since = (datetime.date.today() - datetime.timedelta(days=KEEP_DAYS)).isoformat()
    os.makedirs(os.path.join(DIR, "raw"), exist_ok=True)
    fails = []
    for uid, service in units():
        if want and uid not in want:
            continue
        try:
            total, rows = fetch(key, service, since)
        except Exception as e:
            print(f"✗ {uid}: {e}")
            fails.append(uid)
            continue
        path = os.path.join(DIR, "raw", f"{uid}.json")
        # fetched(받은 날)는 화면의 "○일에 받은 식단"에 써요
        json.dump({"id": uid, "service": service, "fetched": datetime.date.today().isoformat(),
                   "total": total, "rows": rows}, open(path, "w", encoding="utf-8"), ensure_ascii=False, indent=0)
        print(f"✓ {uid}: 전체 {total}줄 중 {len(rows)}줄 ({since}부터)")
    if fails:
        # 한두 부대가 실패해도 나머지는 저장해요. 전부 실패면 오류로 끝내서 Actions에 빨간 ✗가 뜨게 해요
        print(f"받지 못한 부대: {', '.join(fails)}")
        if len(fails) == len([u for u in units() if not want or u[0] in want]):
            sys.exit(1)


if __name__ == "__main__":
    main()
