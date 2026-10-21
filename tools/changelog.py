#!/usr/bin/env python3
"""변경 이력 만들기 — docs/changelog.json → docs/변경이력.xlsx, docs/CHANGELOG.md

실행 (저장소 맨 바깥에서):
    pip install openpyxl          # 처음 한 번
    python3 tools/changelog.py

사람이 쓰는 부분은 docs/changelog.json 의 prs 목록뿐이에요 (제목·무엇이 바뀌었나·앱에서 달라진 점).
아래는 git에서 자동으로 채워요.
  - 합친 시각: "Merge pull request #N" 커밋 시각 (한국 시간)
  - 바뀐 파일·추가/삭제 줄: 합친 PR은 그 merge 커밋, 아직 안 합친 PR은 main과의 차이
    (지금 작업 중인 브랜치면 아직 커밋 안 한 변경과 새 파일까지 포함)
  - 커밋 기록: 지금 브랜치의 git log

가정: 자동으로 만드는 docs/CHANGELOG.md, docs/변경이력.xlsx 는 줄 수에서 빼요 (스스로를 세면 숫자가 계속 바뀌어서요).
엑셀의 합계는 수식이라 엑셀·구글 시트에서 열 때 계산돼요.
"""
import json, os, re, subprocess, sys, unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "docs" / "changelog.json"
OUT_XLSX = ROOT / "docs" / "변경이력.xlsx"
OUT_MD = ROOT / "docs" / "CHANGELOG.md"
GENERATED = {"docs/CHANGELOG.md", "docs/변경이력.xlsx"}
ENV = {**os.environ, "TZ": "Asia/Seoul"}


def git(*args):
    # core.quotepath=false: 한글 파일 이름을 "\353\263\200…" 대신 글자 그대로 받아요
    return subprocess.run(["git", "-c", "core.quotepath=false", *args], cwd=ROOT, env=ENV, capture_output=True, text=True, check=True).stdout


def ref_exists(ref):
    return subprocess.run(["git", "rev-parse", "--verify", "-q", ref], cwd=ROOT, capture_output=True).returncode == 0


def numstat(*args):
    """git diff --numstat 결과 → [(파일, 추가, 삭제, 구분)]"""
    rows = []
    out = git("diff", "--numstat", "-M", *args)
    status = {}
    for line in git("diff", "--name-status", "-M", *args).splitlines():
        p = line.split("\t")
        status[p[-1]] = "새 파일" if p[0].startswith("A") else "삭제" if p[0].startswith("D") else "이름 변경" if p[0].startswith("R") and p[0][1:] == "100" else "수정"
    for line in out.splitlines():
        a, d, f = line.split("\t", 2)
        if "=>" in f:  # 이름 바뀜: "old => new" 또는 "data/{old => new}.pdf"
            m = re.match(r"^(.*)\{(.*) => (.*)\}(.*)$", f)
            f = (m.group(1) + m.group(3) + m.group(4)).replace("//", "/") if m else f.split("=>")[-1].strip()
        if f in GENERATED:
            continue
        st = status.get(f, "수정")
        if not unicodedata.is_normalized("NFC", f):   # 맥 방식(자모가 풀린) 한글 이름이면 표시해 둬요
            f = unicodedata.normalize("NFC", f) + " (자모 풀린 이름)"
        rows.append((f, 0 if a == "-" else int(a), 0 if d == "-" else int(d), st))
    return rows


def untracked_rows():
    rows = []
    for f in git("ls-files", "--others", "--exclude-standard").splitlines():
        if f in GENERATED:
            continue
        try:
            n = sum(1 for _ in open(ROOT / f, encoding="utf-8"))
        except (UnicodeDecodeError, OSError):
            n = 0
        rows.append((f, n, 0, "새 파일"))
    return rows


def collect(cfg):
    main = "origin/main" if ref_exists("origin/main") else "main"
    current = git("rev-parse", "--abbrev-ref", "HEAD").strip()
    log = git("log", "--all", "--format=%h%x09%H%x09%ad%x09%an%x09%s", "--date=format:%Y-%m-%d %H:%M").splitlines()
    # "Merge pull request #12 from kyungmujjang/feature/new1021" → (12, "feature/new1021")
    # 번호만으로 찾으면 안 돼요. fork PR과 팀 레포 PR이 같은 기록 안에 섞여 있어서 번호가 겹칠 수 있거든요.
    # (예: fork #10과 팀 #10). 그래서 번호 + 브랜치 이름이 둘 다 맞는 merge 커밋을 찾아요.
    merges = {}
    for line in log:
        h, full, date, author, subj = line.split("\t", 4)
        m = re.match(r"Merge pull request #(\d+) from [^/\s]+/(\S+)", subj)
        if m:
            merges.setdefault((int(m.group(1)), m.group(2)), (h, full, date))
    prs = []
    for p in cfg["prs"]:
        if p.get("closed"):   # 합치지 않고 닫은 PR: 기록만 남겨요
            prs.append({**p, "status": "닫힘", "merged": "", "files": []})
            continue
        key = (p["pr"], p.get("branch", ""))
        if key in merges:
            h, full, date = merges[key]
            files = numstat(f"{full}^1", full)
            prs.append({**p, "status": "합쳐짐", "merged": date, "files": files})
            continue
        branch = p.get("branch", "")
        if branch == current:
            base = git("merge-base", main, "HEAD").strip()
            files = numstat(base) + untracked_rows()
        elif ref_exists(f"origin/{branch}"):
            files = numstat(f"{main}...origin/{branch}")
        else:
            files = []
        prs.append({**p, "status": "열림", "merged": "", "files": files})
    commits = []
    for line in git("log", "--format=%h%x09%ad%x09%an%x09%s", "--date=format:%Y-%m-%d %H:%M", "HEAD").splitlines():
        h, date, author, subj = line.split("\t", 3)
        kind = "출발점" if h.startswith(cfg["start_commit"][:7]) else "합치기" if subj.startswith("Merge pull request") else "작업"
        commits.append((date, h, author, subj, kind))
        if kind == "출발점":
            break
    return prs, commits


def pr_label(p):
    """fork PR은 "#3", 팀 레포 PR은 "팀 #12"처럼 보여줘요."""
    return f"팀 #{p['pr']}" if p.get("repo") == "team" else f"#{p['pr']}"


def pr_url(cfg, p):
    base = cfg.get("team_repo") if p.get("repo") == "team" else cfg["repo"]
    return f"{base}/pull/{p['pr']}"


def write_xlsx(cfg, prs, commits):
    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
    from openpyxl.utils import get_column_letter
    from openpyxl.comments import Comment

    REPO = cfg["repo"]; F = "Arial"
    hdr_font = Font(name=F, bold=True, color="FFFFFF"); hdr_fill = PatternFill("solid", fgColor="17213A")
    body = Font(name=F); muted = Font(name=F, color="5B667A"); bold = Font(name=F, bold=True)
    link = Font(name=F, color="0563C1", underline="single")
    border = Border(bottom=Side(style="thin", color="CBD3DE")); wrap = Alignment(wrap_text=True, vertical="top")
    num = Alignment(vertical="top", horizontal="right")

    def header(ws, cols, widths, row=1):
        for i, (c, w) in enumerate(zip(cols, widths), 1):
            x = ws.cell(row=row, column=i, value=c); x.font = hdr_font; x.fill = hdr_fill
            x.alignment = Alignment(vertical="center", wrap_text=True)
            ws.column_dimensions[get_column_letter(i)].width = w
        ws.freeze_panes = ws.cell(row=row + 1, column=1)

    def put(ws, r, vals, font=body):
        for c, v in enumerate(vals, 1):
            x = ws.cell(row=r, column=c, value=v); x.font = font; x.alignment = wrap; x.border = border

    wb = Workbook()
    # 1) 변경 이력
    ws = wb.active; ws.title = "변경 이력"
    ws["A1"] = "어떤 카드 낼까 · 변경 이력"; ws["A1"].font = Font(name=F, bold=True, size=14)
    ws["A2"] = f"레포: {REPO} · 시각은 한국 시간 · tools/changelog.py 로 만들어요"; ws["A2"].font = muted
    if cfg.get("scope_note"):
        ws["A3"] = cfg["scope_note"]; ws["A3"].font = muted
    header(ws, ["PR", "제목", "무엇이 바뀌었나", "앱에서 달라진 점", "상태", "합친 시각", "바뀐 파일 수", "추가 줄", "삭제 줄", "순증 줄", "브랜치", "링크"],
           [8, 30, 46, 34, 9, 16, 10, 9, 9, 9, 20, 12], row=4)
    r0 = 5
    for i, p in enumerate(prs):
        r = r0 + i
        add = sum(f[1] for f in p["files"]); dele = sum(f[2] for f in p["files"])
        put(ws, r, [pr_label(p), p["title"], p["what"], p["app"], p["status"], p["merged"] or "-",
                    len(p["files"]), add, dele, f"=H{r}-I{r}", p.get("branch", ""), "PR 열기"])
        for c in (7, 8, 9, 10):
            ws.cell(row=r, column=c).number_format = "#,##0"; ws.cell(row=r, column=c).alignment = num
        if p["status"] != "합쳐짐":
            ws.cell(row=r, column=5).font = Font(name=F, bold=True, color="8A5A00")
        x = ws.cell(row=r, column=12); x.hyperlink = pr_url(cfg, p); x.font = link
    rt = r0 + len(prs)
    ws.cell(row=rt, column=1, value="합계").font = bold
    ws.cell(row=rt, column=2, value=f'=COUNTA(A{r0}:A{rt-1})&"개 PR"').font = bold
    for c, col in ((7, "G"), (8, "H"), (9, "I"), (10, "J")):
        x = ws.cell(row=rt, column=c, value=f"=SUM({col}{r0}:{col}{rt-1})"); x.font = bold; x.number_format = "#,##0"
    ws.cell(row=rt, column=7).comment = Comment("PR마다 바뀐 파일 수를 더한 값이에요. 같은 파일이 여러 PR에서 바뀌면 여러 번 세요.", "changelog.py")
    ws.cell(row=rt + 2, column=1, value=f"{cfg['start_note']} ({cfg['start_commit']}). {cfg['upstream_note']}").font = muted
    ws.cell(row=rt + 3, column=1, value="줄 수에서 자동 생성 파일(docs/CHANGELOG.md, docs/변경이력.xlsx)은 빼요. '열림'은 아직 main에 안 합친 PR이에요.").font = muted
    ws.row_dimensions[4].height = 30

    # 2) 파일별 변경
    roles = cfg.get("file_roles", {})
    ws2 = wb.create_sheet("파일별 변경")
    header(ws2, ["PR", "파일", "구분", "추가 줄", "삭제 줄", "이 파일이 하는 일"], [8, 24, 9, 9, 9, 46])
    r = 2
    for p in prs:
        for f, a, d, s in p["files"]:
            put(ws2, r, [pr_label(p), f, s, a, d, roles.get(f, "")])
            if s == "새 파일":
                ws2.cell(row=r, column=3).font = Font(name=F, bold=True, color="1D7A4F")
            r += 1
    ws2.cell(row=r, column=1, value="합계").font = bold
    for c, col in ((4, "D"), (5, "E")):
        x = ws2.cell(row=r, column=c, value=f"=SUM({col}2:{col}{r-1})"); x.font = bold; x.number_format = "#,##0"
    ws2.cell(row=r + 1, column=1, value="확인: 위 합계는 '변경 이력' 시트의 추가·삭제 줄 합계와 같아야 해요 →").font = muted
    ws2.cell(row=r + 1, column=4, value=f"=IF(AND(D{r}='변경 이력'!H{rt},E{r}='변경 이력'!I{rt}),\"일치\",\"불일치\")").font = Font(name=F, color="008000")
    if r > 2:
        ws2.auto_filter.ref = f"A1:F{r-1}"

    # 3) 커밋 기록
    ws3 = wb.create_sheet("커밋 기록")
    header(ws3, ["시각", "커밋", "작성자", "메시지", "종류"], [17, 10, 13, 52, 12])
    for i, cm in enumerate(commits, 2):
        put(ws3, i, list(cm), muted if cm[4] == "합치기" else body)
        x = ws3.cell(row=i, column=2); x.hyperlink = f"{REPO}/commit/{cm[1]}"; x.font = link
    ws3.cell(row=len(commits) + 3, column=1,
             value="최신순이에요. '합치기'는 그 기능이 main에 들어간 시점, '작업'은 실제 코드 변경이에요. 커밋 번호를 누르면 바뀐 줄이 보여요.").font = muted

    # 4) 보는 방법
    ws4 = wb.create_sheet("보는 방법")
    header(ws4, ["어디서", "무엇을 볼 수 있나", "링크"], [22, 60, 22])
    ways = [("PR 목록 (추천)", "기능 단위로 보기. PR을 열면 설명(Conversation), 바뀐 줄(Files changed, 초록=추가·빨강=삭제), Deploy Preview 링크", f"{REPO}/pulls?q=is%3Apr", "PR 목록 열기"),
            ("커밋 기록", "시간 순서로 보기. 'Merge pull request #N'이 합쳐진 시점", f"{REPO}/commits/main", "커밋 목록 열기"),
            ("처음 ↔ 지금 비교", f"fork했을 때({cfg['start_commit']})부터 지금까지 바뀐 파일과 줄을 한 화면에", f"{REPO}/compare/{cfg['start_commit']}...main", "비교 화면 열기"),
            ("Netlify 배포 기록", "main이 바뀔 때마다 배포 기록. Netlify 로그인 → card-for-me-fork1 → Deploys", "https://app.netlify.com", "Netlify 열기"),
            ("지금 앱", "fork 배포 주소", "https://card-for-me-fork1.netlify.app", "앱 열기"),
            ("변경 이력 (GitHub)", "이 파일과 같은 내용을 GitHub에서 바로 읽기", f"{REPO}/blob/main/docs/CHANGELOG.md", "CHANGELOG 열기")]
    for i, (a, b, u, lab) in enumerate(ways, 2):
        put(ws4, i, [a, b, lab]); x = ws4.cell(row=i, column=3); x.hyperlink = u; x.font = link

    wb.calculation.fullCalcOnLoad = True   # 열 때 합계 수식을 다시 계산
    wb.save(OUT_XLSX)


def write_md(cfg, prs, commits):
    REPO = cfg["repo"]
    tot_f = sum(len(p["files"]) for p in prs); tot_a = sum(sum(f[1] for f in p["files"]) for p in prs); tot_d = sum(sum(f[2] for f in p["files"]) for p in prs)
    L = ["# 변경 이력", ""] + ([f"> {cfg['scope_note']}", ""] if cfg.get("scope_note") else []) + [
         f"`tools/changelog.py`가 `docs/changelog.json`과 git 기록으로 만드는 문서예요. 엑셀 버전: `docs/변경이력.xlsx`", "",
         f"- PR {len(prs)}개 · 바뀐 파일 {tot_f}개(중복 포함) · +{tot_a:,} / −{tot_d:,} 줄 (순증 {tot_a - tot_d:,})",
         f"- {cfg['start_note']} (`{cfg['start_commit']}`)", f"- {cfg['upstream_note']}", "",
         "| PR | 제목 | 상태 | 합친 시각 | 파일 | +줄 | −줄 |", "|---|---|---|---|---:|---:|---:|"]
    for p in reversed(prs):
        L.append(f"| [{pr_label(p)}]({pr_url(cfg, p)}) | {p['title']} | {p['status']} | {p['merged'] or '-'} | {len(p['files'])} | {sum(f[1] for f in p['files']):,} | {sum(f[2] for f in p['files']):,} |")
    L.append("")
    for p in reversed(prs):
        L += [f"## {pr_label(p)} {p['title']}", "", f"- **무엇이 바뀌었나**: {p['what']}", f"- **앱에서 달라진 점**: {p['app']}",
              f"- **상태**: {p['status']}{' · ' + p['merged'] if p['merged'] else ''} · 브랜치 `{p.get('branch', '')}`", ""]
        if p["files"]:
            # 이름만 바뀐 파일이 많으면(예: 한글 파일 이름 통일) 한 줄로 줄여요. 엑셀에는 다 있어요.
            ren = [f for f in p["files"] if f[3] == "이름 변경"]
            rows = [f for f in p["files"] if f[3] != "이름 변경"] if len(ren) > 10 else p["files"]
            L += ["| 파일 | 구분 | +줄 | −줄 |", "|---|---|---:|---:|"] + [f"| `{f}` | {s} | {a} | {d} |" for f, a, d, s in rows]
            if len(ren) > 10:
                L.append(f"| (파일 {len(ren)}개 이름만 바꿈 — 목록은 엑셀 '파일별 변경') | 이름 변경 | 0 | 0 |")
            L.append("")
    L += ["## 커밋 기록 (최신순)", "", "| 시각 | 커밋 | 작성자 | 메시지 |", "|---|---|---|---|"]
    L += [f"| {d} | [`{h}`]({REPO}/commit/{h}) | {a} | {s} |" for d, h, a, s, k in commits]
    OUT_MD.write_text("\n".join(L) + "\n", encoding="utf-8")


def main():
    cfg = json.loads(SRC.read_text(encoding="utf-8"))
    prs, commits = collect(cfg)
    write_xlsx(cfg, prs, commits)
    write_md(cfg, prs, commits)
    for p in prs:
        print(f"{pr_label(p):<6} {p['status']:<4} 파일 {len(p['files']):>2} +{sum(f[1] for f in p['files']):>4} -{sum(f[2] for f in p['files']):>4}  {p['title']}")
    print(f"완성: {OUT_XLSX.relative_to(ROOT)}, {OUT_MD.relative_to(ROOT)} (커밋 {len(commits)}개)")


if __name__ == "__main__":
    sys.exit(main())
