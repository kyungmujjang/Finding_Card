"""
나눠진 파일(index.html + css + js)을 HTML 파일 하나로 합쳐요.

언제 쓰나요?
  - Claude 아티팩트처럼 파일 하나만 올릴 수 있는 곳에서 테스트할 때
  - 인터넷 없이 파일 앱에서 바로 열어 보고 싶을 때

실행 방법 (저장소 맨 바깥에서)
  python tools/bundle.py
  → build/card-app.html 이 만들어져요. (build 폴더는 Git에 올라가지 않아요)
"""
import os
import re

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")


def read(path):
    with open(os.path.join(ROOT, path), encoding="utf-8") as f:
        return f.read()


def bundle():
    html = read("index.html")

    # <link rel="stylesheet" href="css/xxx.css"> → <style>내용</style>
    def inline_css(m):
        return "<style>\n" + read(m.group(1)) + "</style>"
    html = re.sub(r'<link rel="stylesheet" href="(css/[^"]+)">', inline_css, html)

    # JS 파일 순서는 js/boot.js의 APP_SCRIPTS에 있어요.
    # 한 파일 버전은 서버가 없으니 boot.js 대신 js/data.js + APP_SCRIPTS를 그대로 합쳐요.
    boot = read("js/boot.js")
    names = re.findall(r'"([a-z_]+)"', re.search(r"APP_SCRIPTS = \[(.*?)\];", boot, re.S).group(1))
    scripts = ["js/data.js"] + [f"js/{n}.js" for n in names]
    joined = "\n".join(f"// ===== {p} =====\n" + read(p) for p in scripts)
    first = True
    def inline_js(m):
        nonlocal first
        if first:
            first = False
            return "<script>\n" + joined + "</script>"
        return ""
    html = re.sub(r'<script src="js/[^"]+"></script>\n?', inline_js, html)

    os.makedirs(os.path.join(ROOT, "build"), exist_ok=True)
    out = os.path.join(ROOT, "build", "card-app.html")
    with open(out, "w", encoding="utf-8") as f:
        f.write(html)
    print(f"완성: build/card-app.html ({len(scripts)}개 JS 파일을 합쳤어요)")


if __name__ == "__main__":
    bundle()
