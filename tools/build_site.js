// 사이트 파일 모으기 — Cloudflare에 올릴 파일만 dist/ 폴더로 복사해요.
// 실행: node tools/build_site.js   (Cloudflare가 배포할 때마다 자동으로 실행해요)
//
// 왜 필요한가요?
//   레포 맨 위에는 tools/, data/cards/, docs/, tests/ 같은 작업용 파일도 있어요.
//   이걸 통째로 올리면 누구나 주소로 열어 볼 수 있어서, "손님에게 보여 줄 파일"만 골라 올려요.
//
// 새 파일·폴더를 사이트에 추가했으면 아래 SITE_FILES에도 꼭 넣어 주세요.
// (안 넣으면 내 컴퓨터에선 되는데 배포된 사이트에선 404가 나요.)

const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const OUT = path.join(ROOT, "dist");

// 사이트에 필요한 파일·폴더 목록 (레포 맨 위 기준)
const SITE_FILES = ["index.html", "manifest.webmanifest", "css", "js", "icons", "fonts", "sw.js", "_headers"];   // _headers: 보안 헤더 (Cloudflare가 읽고 손님에게는 안 보내요)   // sw.js: 오프라인으로 열리게 (서비스 워커)   // fonts: 앱 안 글꼴 (tools/vendor_fonts.js)

// 폴더 안에 있어도 올리지 않을 파일
const SKIP = new Set([".gitkeep", ".DS_Store"]);

// 예전 결과를 지우고 새로 만들어요 (지운 파일이 남아 있지 않게)
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

let count = 0;
function copy(src, dst) {
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dst, { recursive: true });
    for (const name of fs.readdirSync(src)) {
      if (SKIP.has(name)) continue;
      copy(path.join(src, name), path.join(dst, name));
    }
  } else {
    fs.copyFileSync(src, dst);
    count++;
  }
}

for (const item of SITE_FILES) {
  const src = path.join(ROOT, item);
  if (!fs.existsSync(src)) {
    console.error(`✗ ${item} 이(가) 없어요. SITE_FILES 목록을 확인해 주세요.`);
    process.exit(1);
  }
  copy(src, path.join(OUT, item));
}

// ---------- 약관·개인정보 공개 페이지 (/terms, /privacy) ----------
// 앱스토어·플레이스토어는 개인정보처리방침을 "공개된 웹 주소"로 내라고 해요 (앱 안 문서·PDF는 안 돼요).
// 문구는 js/legal.js(LEGAL_DOCS) 하나에서만 고치고, 여기서 배포할 때마다 페이지로 만들어요 (두 곳을 따로 고치다 어긋나지 않게).
//   주소: https://<사이트>/terms · https://<사이트>/privacy  (Cloudflare가 .html 없이도 열어 줘요)
{
  const vm = require("vm");
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, "js", "legal.js"), "utf8").replace(/^const /gm, "var "), ctx);
  const page = d => `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${d.title} · 맞후임</title><link rel="icon" type="image/png" href="icons/icon-192.png">
<style>body{margin:0 auto;max-width:720px;padding:24px 16px 48px;font:16px/1.7 system-ui,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;color:#1f2614;background:#f4f2ea;word-break:keep-all}
h1{font-size:22px}.muted{color:#6b6b6b}a{color:#4B5D2A}@media(prefers-color-scheme:dark){body{background:#151a10;color:#e6e2d3}a{color:#c9d6a3}}</style></head>
<body><h1>${d.title}</h1>${d.body}
<p class="muted"><a href="terms">이용약관</a> · <a href="privacy">개인정보 처리 안내</a> · <a href="./">맞후임 열기</a></p></body></html>
`;
  for (const [key, file] of [["terms", "terms.html"], ["privacy", "privacy.html"]]) {
    const d = ctx.LEGAL_DOCS && ctx.LEGAL_DOCS[key];
    if (!d) { console.error(`✗ js/legal.js에 LEGAL_DOCS.${key}가 없어요`); process.exit(1); }
    fs.writeFileSync(path.join(OUT, file), page(d));
    count++;
  }
}

// ---------- 오프라인용 파일 목록 (sw.js가 처음 설치될 때 한꺼번에 받아 둬요) ----------
// 화면·코드·글꼴 목록(fonts.css)·아이콘·약관 페이지. 글꼴 조각(fonts/files/*.woff2 276개)은 너무 많아서 빼고,
// 화면에 쓰인 조각만 쓰면서 저장해요 (sw.js). 새 파일을 SITE_FILES에 넣으면 여기도 저절로 들어가요
{
  const list = ["./"];
  const walk = (dir, rel) => {
    for (const name of fs.readdirSync(dir)) {
      const p = path.join(dir, name), r = rel ? rel + "/" + name : name;
      if (fs.statSync(p).isDirectory()) { if (r !== "fonts/files") walk(p, r); }
      else if (!/\.(txt|md)$/.test(name) && r !== "sw.js" && r !== "_headers") list.push(r);
    }
  };
  walk(OUT, "");
  fs.writeFileSync(path.join(OUT, "precache.json"), JSON.stringify(list));
  count++;
  console.log(`✓ 오프라인용 파일 목록 precache.json: ${list.length}개`);
}

console.log(`✓ 사이트 파일 ${count}개를 dist/에 모았어요 (약관 페이지 /terms · /privacy 포함)`);
