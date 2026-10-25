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
const SITE_FILES = ["index.html", "manifest.webmanifest", "css", "js", "icons"];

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

console.log(`✓ 사이트 파일 ${count}개를 dist/에 모았어요`);
