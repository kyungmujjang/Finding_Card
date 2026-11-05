// 글꼴을 앱 안에 넣기 — fonts/ 폴더 만들기 (2026-11)
//
// 왜?  예전엔 index.html이 Google Fonts(fonts.googleapis.com)에서 글꼴을 받아서, 앱을 열 때마다 사용자 IP가 구글로 갔어요.
//      개인정보 안내엔 "서버로 아무것도 안 보내요"라고 적혀 있고, 앱스토어 개인정보 라벨("수집 없음")과도 맞아야 해서
//      글꼴 파일을 우리 사이트에 같이 올려요. 앱(iOS·안드로이드)으로 감싸면 인터넷 없이도 글꼴이 나와요.
// 글꼴: Black Han Sans(제목·숫자), IBM Plex Sans KR 400·600(본문) — 둘 다 SIL Open Font License 1.1 (무료, 라이선스 파일을 같이 둬야 해요)
// 파일: 한글은 글자 범위마다 작은 조각(woff2)으로 나뉘어 있어서, 브라우저가 화면에 나온 글자의 조각만 받아요 (전체 ~4.7MB, 실제로 받는 건 일부)
//
// 다시 만들기 (글꼴을 새 버전으로 바꿀 때만):
//   npm i --no-save @fontsource/black-han-sans @fontsource/ibm-plex-sans-kr   (아무 폴더에서)
//   node tools/vendor_fonts.js <그 폴더>/node_modules/@fontsource
const fs = require("fs"), path = require("path");
const SRC = process.argv[2];
if (!SRC) { console.error("사용법: node tools/vendor_fonts.js <node_modules/@fontsource 경로>"); process.exit(1); }
const OUT = path.join(__dirname, "..", "fonts");
const PICK = [["black-han-sans", ["400"]], ["ibm-plex-sans-kr", ["400", "600"]]];
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, "files"), { recursive: true });
let css = "/* 자동 생성 (tools/vendor_fonts.js) — 손으로 고치지 마세요. 글꼴: SIL Open Font License 1.1 (fonts/LICENSE-*.txt) */\n", n = 0;
for (const [pkg, weights] of PICK) {
  const dir = path.join(SRC, pkg);
  fs.copyFileSync(path.join(dir, "LICENSE"), path.join(OUT, `LICENSE-${pkg}.txt`));
  for (const w of weights) {
    // woff(옛날 형식)는 빼고 woff2만 써요 (지금 폰 브라우저는 다 woff2를 읽어요)
    let c = fs.readFileSync(path.join(dir, `${w}.css`), "utf8")
      .replace(/,\s*url\([^)]*\.woff\)\s*format\('woff'\)/g, "")
      .replace(/url\(\.\/files\//g, "url(files/");
    for (const m of c.matchAll(/url\(files\/([^)]+\.woff2)\)/g)) { fs.copyFileSync(path.join(dir, "files", m[1]), path.join(OUT, "files", m[1])); n++; }
    css += c + "\n";
  }
}
fs.writeFileSync(path.join(OUT, "fonts.css"), css);
console.log(`✓ fonts/ 만들기: 글꼴 조각 ${n}개`);
