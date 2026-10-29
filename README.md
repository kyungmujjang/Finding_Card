# 어떤 카드 낼까 — 카드 혜택 추천 + 가계부

가진 카드 중 **지금 결제에 가장 혜택이 큰 카드**를 알려주는 웹앱입니다.
"스벅 1만5천원"처럼 말하거나 입력하면 카드별 혜택을 계산해 추천하고, 결제 기록은 가계부로 쌓입니다.

- 배포 주소: https://card-for-me.sam030216.workers.dev (레포: kyungmujjang/Finding_Card, Cloudflare Workers)
- PR 미리보기 주소: `https://<브랜치 이름>-card-for-me.sam030216.workers.dev` (PR 댓글에 자동으로 달려요)
- 테스트용 (민서 fork): https://card-for-me.<민서 Cloudflare 계정 이름>.workers.dev (레포: Darlcber/Finding_Card_forkVer) ← 민서가 연결한 뒤 실제 주소로 바꿔 주세요
- 예전 주소 https://card-for-me.netlify.app 는 기록 옮기기가 끝나면 닫을 예정이에요
- 서버 확인: 배포 주소 뒤에 `/api/ping`을 붙여 열면 "서버가 잘 돌고 있어요"가 보여요
- 변경 이력: [docs/CHANGELOG.md](docs/CHANGELOG.md) (엑셀: docs/변경이력.xlsx, 만드는 법: `python3 tools/changelog.py`)

**지원 카드**: 6개 카드사 500장 — 신한카드 207장, 삼성카드 115장, 현대카드 100장, KB국민카드 72장, 하나카드 5장, IBK기업은행 1장 (나라사랑카드 4종 포함). 다른 카드사는 준비 중.

> ⚠ 지금은 검수 없이 올리는 대로 써 보는 단계예요. 이 중 371장(삼성·신한·현대 대부분과 KB 일부)은 AI가 정리한 `AI 초안` 데이터라, 실제 혜택과 다를 수 있어요.

## 주요 기능

**카드 추천 (검색 하나로 두 가지)**
- 금액까지 말하면("스벅 1만5천원") 한도까지 계산해서 한 장 추천
- 금액 없이 말하면("스타벅스", "카페", "여행") 내 카드들의 혜택 모아 보기 → 금액 버튼을 누르면 바로 추천
- 📍 근처 가게 찾기: 지금 위치 300m 안의 카페·편의점·음식점·마트·주유소·약국을 카카오 지도로 찾아서 가게마다 이득인 카드 표시 (카카오 JavaScript 키는 `js/map.js`에 있음, 카카오 콘솔에 등록한 주소에서만 동작, 위치는 저장하지 않음)
- 아래 "내 카드": 카드별 테마, 이번 달 실적, 남은 통합한도, 지난달 실적 고치기, 혜택 모두 보기
- 음성 입력(한국어) 및 텍스트 입력, 결과 음성 읽기
- 한글 금액("만오천원"), 별칭("스벅", "올영", "넷플"), 날짜("어제", "지난주 금요일", "10월 10일") 인식
- 카드별 개별 한도·통합한도·일/월 횟수·건당 최소금액·전월실적 조건 반영
- 매월 10일 PX 50%, 국군의날·현충일 특별 혜택 등 날짜별 혜택 반영
- 혜택이 같으면 다음 달 통합한도가 더 오르는 카드를 우선 추천
- 받는 방법 안내: 결제 시 즉시할인 / 계좌 캐시백(입금 예정일) / 포인트

**내 카드 설정**
- 카드사 선택 → 카드 종류(체크·신용) → 카드 선택 (국내 카드사 24곳, 가나다 순, 카드사 약자 아이콘)
- 가진 카드끼리만 비교, 서비스팩 카드(YOU Prime 등)는 팩 선택
- 나라사랑카드를 고른 경우에만 군 급여 받는 은행, IBK 현역병 인정 여부

**가계부 + 혜택 달력**
- 가계부 달력 하나에 쓴 돈과 혜택 일정을 함께 표시: 날짜마다 그날 쓴 금액, 🎯 혜택 있는 날(예: 매달 10일 PX 할인, 국군의날·현충일), 💰 캐시백 입금일, ⏳ 혜택 끝나는 날
- 날짜를 누르면 그날 혜택 일정과 기록, "이 날 기록 추가"
- 달력 위에 "이번 달 받을 수 있는 혜택": 다가오는 혜택 날, 안 쓰면 사라지는 월·연 혜택과 남은 횟수, 곧 끝나는 혜택
- "어차피 살 거라면 언제, 어떤 카드로"를 알려주는 방향 (소비를 부추기지 않기)
- 월별 지출, 아낀 금액, 예산과 하루 가용액, "들어올 돈" 캐시백 입금 일정
- 분류별·카드별 집계, 기록 수정·삭제, 현금 기록
- 설정이나 기록이 바뀌면 모든 기록의 혜택을 날짜 순서대로 다시 계산

## 파일 구성

| 경로 | 내용 |
|---|---|
| `index.html` | 화면 뼈대. CSS와 JS 파일을 불러와요 |
| `manifest.webmanifest`, `icons/` | 홈 화면 앱 이름·아이콘 |
| `css/style.css` | 디자인 (색, 글꼴, 배치, 다크 모드) |
| `js/boot.js` | 앱 시작 준비: 카드 데이터 받기 + JS 파일 순서 |
| `js/data.js` | 혜택 데이터(1혜택 1줄), 카드 정보, 줄임말. 서버가 안 될 때 쓰는 예비 데이터 |
| `js/util.js` | 여러 파일이 같이 쓰는 작은 함수 |
| `js/state.js` | 설정과 결제 기록 저장 |
| `js/parse.js` | 입력 해석 (금액, 가맹점, 날짜, 음성 오인식 보정) |
| `js/calc.js` | 혜택 계산 (한도, 횟수, 전월실적, 날짜 조건) |
| `js/score.js` | 체감 가치 점수 (받는 형태 가중치, 한도 기회비용, 다음 달 실적 가치) |
| `js/recommend.js` | 카드 비교와 순위 |
| `js/ui.js` | 추천 결과 화면, 기록하기 |
| `js/cards.js` | 내 카드(카드별 테마·실적·혜택 전체), 금액 없는 검색의 혜택 모아 보기 |
| `js/alerts.js` | 짧은 경고·확인·팁, 카드별 실적 제외 규칙(PERF_EXCLUDE) |
| `js/explain.js` | 가계부 기록을 눌렀을 때 받은 혜택의 조건, 못 받은 이유, 더 나은 카드 설명 |
| `js/book.js` | 가계부: 혜택 일정이 함께 표시되는 달력, 날짜별 상세, 기록 고치기, 설정 |
| `js/voice.js` | 음성 입력, 입력창 |
| `js/onboard.js` | 처음 켤 때 화면: 동의 → 카드사별 카드 선택 → 소비 유형 설문 |
| `js/legal.js` | 이용약관·개인정보 안내 문구 (초안, 전문가 검토 필요) |
| `js/survey.js` | 소비 유형 설문 질문과 개인별 가중치 계산 |
| `js/plan.js` | 혜택 달력 데이터(혜택 날·입금일·끝나는 날)와 가계부 위 "이번 달 받을 수 있는 혜택" 상자 |
| `js/rollover.js` | 매달 1일 지난달 기록으로 실적 자동 넘기기, 확인 안내 |
| `js/backup.js` | 기록 백업 (파일 저장·불러오기, 텍스트 복사, 엑셀 CSV) |
| `js/install.js` | 홈 화면에 추가 안내 |
| `js/map.js` | 근처 가게 지도 (카카오 지도 API, 위치는 버튼을 누를 때만 쓰고 저장 안 함). 키 넣는 법은 파일 맨 위 주석 |
| `js/main.js` | 버튼 연결과 앱 시작 (항상 마지막) |
| `data/나라사랑카드_혜택데이터.xlsx` | 혜택 데이터 엑셀 (`build_data.py`가 자동으로 만들어요) |
| `tools/bundle.py` | 위 파일들을 HTML 하나로 합치기 (`build/card-app.html`) |
| `tools/card_recommender.py` | 초기 Python 추천기 (참고용) |
| `src/index.js` · `src/data.js` | 서버 코드 (Cloudflare Worker). `/api/`로 시작하는 주소를 처리해요. 카드 데이터는 D1에서 읽어요 |
| `tools/export_d1.py` | 카드 파일 → 서버 DB(D1)에 넣을 SQL (`build/d1.sql`) |
| `wrangler.jsonc` | Cloudflare 배포 설정 |
| `tools/build_site.js` | 사이트에 필요한 파일만 `dist/`로 모아요 (배포할 때 자동 실행) |

`index.html`은 `js/boot.js`만 불러요. boot.js가 카드 데이터를 서버(`/api/data`)에서 받고(안 되면 `js/data.js`), 나머지 JS 파일을 `APP_SCRIPTS` 순서대로 불러요. 새 기능은 `js/기능이름.js`로 만들고 `APP_SCRIPTS`의 `"main"` 앞에 추가하면 돼요.

## 작업 방법

1. `feature/기능이름` 브랜치를 만들어 작업해요.
2. Pull request를 만들면 Cloudflare가 미리보기 주소를 PR 댓글로 달아 줘요. 거기서 테스트해요.
3. 확인되면 main에 합치고 브랜치를 지워요. main에 합치는 순간 실제 사이트에 배포돼요.

## 혜택 데이터

- 출처: 각 카드사 앱 혜택 화면(IBK는 앱 카드 상세), 상품설명서(KB 2026-04 심의, 하나 2025-12 심의), 신한카드 홈페이지 프로모션
- 정리 기준일: 2026년 10월
- 원본: `data/cards/<카드사>/<카드 id>.json` (카드 1장 = 파일 1개). 형식은 `data/README.md`
- `js/data.js`와 엑셀(안내 / 카드목록 / 혜택목록 / 통합한도 / 실적제외 / 카테고리사전)은 `tools/build_data.py`가 자동으로 만들어요. 직접 고치지 마세요.
- 엑셀의 노란 칸(확인필요)은 카드사 확인이 필요한 조건입니다.

```bash
python3 tools/check_data.py      # 카드 파일 검사
python3 tools/build_data.py      # js/data.js + 엑셀 만들기
node tests/run_cases.js          # 정답 테스트
python3 tools/export_sql.py      # SQL(build/cards.sqlite)로 옮겨지는지 확인
python3 tools/export_d1.py --test && node tests/check_api.mjs   # 서버 데이터가 data.js와 같은지
```

PR을 올리면 GitHub Actions(`.github/workflows/data-check.yml`)가 위 다섯 가지와 사이트 파일 모으기(`node tools/build_site.js`)를 자동으로 확인해요.
main에 카드 데이터가 합쳐지면 `.github/workflows/d1-upload.yml`(D1 데이터 올리기)이 서버 DB를 새 데이터로 바꿔요. 사이트를 다시 배포하지 않아도 5분 안에 앱에 반영돼요.

## Python 추천기 사용법

```bash
pip install openpyxl
cd tools
python card_recommender.py --demo
python card_recommender.py --date 2026-10-10
```

사용 기록은 `tools/usage.json`에 저장되며 Git에는 올라가지 않습니다(`.gitignore`).

## 배포 (Cloudflare Workers)

Cloudflare에 이 저장소를 연결하면 `main` 브랜치에 올릴 때마다 자동 배포돼요.

| 설정 (대시보드 → Worker → Settings → Build) | 값 |
|---|---|
| Worker 이름 | `card-for-me` (`wrangler.jsonc`의 `name`과 같아야 해요) |
| Build command | `node tools/build_site.js` |
| Deploy command | `npx wrangler deploy` |
| Non-production branch deploy command | `npx wrangler versions upload` |
| Root directory | `/` (비워 둬도 돼요) |
| Builds for non-production branches | 켜기 (PR 미리보기 주소용) |

- 사이트에 새 파일·폴더를 추가하면 `tools/build_site.js`의 `SITE_FILES`에도 넣어야 배포돼요.

### 서버 API

| 주소 | 내용 |
|---|---|
| `/api/ping` | 서버 확인 (`db: true`면 DB도 연결됨) |
| `/api/data` | 앱 전체 카드 데이터 (`js/data.js`와 같은 모양). 앱이 처음에 받아요 |
| `/api/cards` | 카드 목록 |
| `/api/cards/<카드 id>` | 카드 1장 (예: `/api/cards/kb-you-wish`) |

DB 처음 준비 (한 번만): Cloudflare → Storage & databases → D1 → `card-db` 만들기 → Database ID를 `wrangler.jsonc`의 `database_id`에 넣기 → Cloudflare API 토큰(D1 편집 권한)과 계정 ID를 GitHub Secrets `CLOUDFLARE_API_TOKEN`·`CLOUDFLARE_ACCOUNT_ID`에 넣기 → GitHub Actions에서 "D1 데이터 올리기" 실행.
- 내 컴퓨터에서 서버까지 같이 돌려 보기: `node tools/build_site.js` → `npx wrangler dev` → http://localhost:8787
- 근처 가게 지도: 카카오 개발자 콘솔 → 앱 → 플랫폼 키 → JavaScript 키 → JavaScript SDK 도메인에 배포 주소를 등록해야 지도가 떠요. PR 미리보기 주소는 브랜치마다 달라서, 지도를 미리보기에서 시험할 때만 그 주소를 따로 추가해요.
- 주소가 바뀌면 브라우저 저장소(localStorage)도 새로 시작돼요. 예전 주소의 기록은 설정 → 백업으로 파일 저장 → 새 주소에서 불러오기로 옮겨요.

## 앞으로 할 일

- 스크린샷으로 새 카드·혜택 등록
- 카드 결제 문자·알림으로 자동 기록
- 네이티브 앱 전환

### 로그인·개인정보 처리방침이 정해진 뒤에 할 일

로그인 방식과 개인정보 처리방침을 정하는 계획은 [docs/login-privacy-plan.md](docs/login-privacy-plan.md)에 있어요.
아래는 **그게 정해지고, 사용자가 따로 동의한 뒤에** 시작해요. 그 전에는 만들지 않아요.

**과거 기록으로 회귀모형을 만들어 추천에 반영하기**

지금 추천 점수(`js/score.js`)는 손으로 정한 숫자를 써요. 이 숫자 3곳을 과거 기록으로 학습한 값으로 바꾸는 계획이에요.

```
점수 = Σ(금액 × 받는 형태 가중치 × 확실도 × 수고)  −  α·기회비용  +  β·다음 달 가치
```

| 지금 손으로 정한 값 | 바꿀 내용 | 모형 |
|---|---|---|
| 받는 형태·수고 가중치, α, β (`SCORE`, 설문으로 ±0.15) | 사용자가 실제로 어떤 카드를 골랐는지로 가중치 추정 | 조건부 로짓 (선택 모형). "그때 1위로 보여준 카드" 항을 넣어 추천을 그냥 따르는 경향을 따로 빼요 |
| 기회비용의 수요: "60일 건수 ÷ 2, 중앙값" (`demandOf`) | 남은 기간에 그 혜택이 적용될 결제 횟수·금액 예측 | 음이항 GLM(요일·월초/월말·급여일·추세, 분류별 부분 풀링) + 금액 로그정규. `P(남은 건수 > 남은 횟수) × E[max(0, 그때 혜택 − 지금 혜택)]` |
| 다음 달 가치: "지금 실적 + 이번 금액"으로 확정 계산 (`nextMonthGain`, `poolUseRate`) | 이 달 말 실적이 구간을 넘을 확률 예측 | 남은 지출 회귀(감마 또는 hurdle). `[P(구간 도달 \| 이 결제 포함) − P(구간 도달 \| 미포함)] × 늘어나는 통합한도 × 예상 사용률` |

지켜야 할 것:
- **기록이 없으면 지금과 결과가 똑같아야 해요.** 지금 상수를 사전값(prior)으로 두고, 기록이 쌓일수록 개인 값 쪽으로 옮겨 가요 (MAP·릿지, 반영도 `n/(n+k)`). 정답 테스트(`tests/run_cases.js`)가 기록 없이 도니까 그대로 통과해야 해요.
- **설명할 수 있어야 해요.** 순위가 바뀌면 `scoreReason`에 쉬운 말로 이유를 붙여요 (예: "최근 기록을 보면 이번 달 커피 결제가 4번쯤 더 있을 것 같아서…").
- **소비를 부추기지 않아요.** 실적 예측은 "어차피 할 이 결제를 어느 카드로"에만 쓰고, "○원 더 쓰면 한도가 올라요" 같은 안내에는 쓰지 않아요.
- **기록이 다 남지 않아요.** 사용자가 모든 결제를 적지는 않아서 건수가 적게 잡혀요. 화면에는 "기록 기준 예측"이라고 밝혀요.

순서:
1. 결제 기록에 그때의 선택지 전체를 같이 저장해요 (`ui.js pay()`의 `rec`에 카드별 금액·받는 형태·확인 필요·수고·기회비용·다음 달 가치). 조건부 로짓에 꼭 필요한데 지금은 1위 카드만 남아요.
2. 가상 사용자 시뮬레이터(`tests/`)로 세 모형이 실제로 받는 혜택을 늘리는지, 기록 몇 건부터 쓸 만한지 먼저 확인해요.
3. 다음 달 가치 → 기회비용 수요 → 선호 가중치 순서로 넣어요 (필요한 데이터가 적은 것부터).
4. 계산은 기기 안에서 해요 (`js/model.js`, IRLS·뉴턴법, 외부 라이브러리 없이). 계수는 `S.model`에 저장하고, 기록이 바뀔 때 다시 맞춰요.
5. 여러 사용자 기록을 모아 전체 모형을 만들고 개인 모형의 사전값으로 쓰는 건, 서버로 보내는 데 대한 **선택 동의**를 받은 사용자 기록만으로 해요. 가명처리해서 써요.

## 주의

추천 결과는 참고용입니다. 실제 혜택은 각 카드사 기준을 따릅니다.
