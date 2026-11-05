# 맞후임 — 군 장병 나라사랑카드 도우미

**군 장병**이 가진 나라사랑카드 중 **지금 결제에 가장 혜택이 큰 카드**를 알려주고, 휴가·월급·적금·전역일 같은 군 생활을 함께 챙기는 웹앱(PWA)과 iOS·안드로이드 앱이에요.
"PX 2만원"처럼 말하거나 입력하면 카드별 혜택을 계산해 추천하고, 결제 기록은 가계부로 쌓여요.

- 배포 주소: https://card-for-me.sam030216.workers.dev (Cloudflare Workers)
- PR 미리보기 주소: `https://<브랜치 이름>-card-for-me.sam030216.workers.dev` (PR 댓글에 자동으로 달려요)
- 서버 확인: 배포 주소 뒤에 `/api/ping`
- 개발할 때 Claude가 지키는 규칙·자세한 설명: [CLAUDE.md](CLAUDE.md) · 카드 데이터 형식: [data/README.md](data/README.md) · 앱 빌드·스토어: [app/README.md](app/README.md)

**🔒 개인정보**: 로그인·회원가입이 없어요. 입대일·휴가·결제 기록은 서버로 보내지 않고 기기에만 저장해요. 서버는 모두에게 같은 카드 혜택 정보만 줘요.

**지원 카드**: 나라사랑카드 4장 — 신한·하나·KB국민·IBK기업은행. 국방부·병무청·카드사와 관계없는 개인이 만든 앱이고, 추천은 참고용이에요.

## 주요 기능

탭 5개: **군 생활 · 카드 추천 · 달력·가계부 · 할인업소 · 설정**. 앱을 켜면 군 생활 탭부터 보여요. 말투는 늘 후임(다나까)이에요.

**💳 카드 추천**
- 금액까지 말하면("스벅 1만5천원") 한도·횟수·지난달 실적·날짜(매월 10일, 국군의날·현충일) 조건까지 계산해서 한 장 추천. 금액 없이 말하면("카페") 내 카드들의 혜택 모아 보기
- 한도가 끝난 카드는 빼고, "○○가 아닌 이유"와 "이번 결제로 한도 끝"을 알려줘요
- ✂️ **나눠 결제**: 카드 2~4장으로 나눠 낼 때의 경우의 수를 모두, 많이 받는 순으로
- 🎖️ **PX 남은 혜택** 한 줄, 실적이 모자란 혜택엔 "실적 10만↑부터 · 지난달 4만원"
- 혜택이 없을 때는 실적을 어느 카드에 쌓을지(설정 "실적 모을 카드" 또는 다음 실적 조건에 가까운 카드)
- 한글 금액("만오천원"), 줄임말("스벅", "올영"), 날짜("어제", "지난주 금요일"), 음성 입력·읽기

**📋 기록하기**
- 추천 결과에서 "결제했어", 입력창에 "어제 편의점 4천원 현금으로 썼어", 직접 기록하기
- **결제 문자·알림으로 기록**: 카드사 문자·카톡 알림톡을 붙여넣거나, 앱에서는 결제 알림을 자동으로 모아요(안드로이드 알림 접근, 아이폰 단축어). 확인한 것만 기록해요

**🎖️ 군 생활**
- 입대일·군 종류로 전역일 D-day, 실시간 복무율, 진급 일정(조기·누락 고치기), 진급 축하
- 💸 놓치면 손해 · 🗺️ 퀘스트(자기개발비·현충시설 견학·구직 청원휴가 등) · 🏖️ 휴가(받은·쓴·남은 휴가 정리) · ✅ 전역 준비 · 👥 다른 사람 D-day
- 👋 처음 시작하기 목록

**📅 달력·가계부**
- 한 달력에 쓴 돈, 혜택 날, 캐시백 입금일, 💵 월급날, 🎖️ 진급, 🎉 전역, 휴가(종류를 고르고 날짜를 눌러 칠하기)
- 💵 월급(계급별 봉급 − 적금) · 💰 장병내일준비적금 만기 예상 · 🎯 전역 때 목돈 예상
- 분류·카드별 합계, 예산(직접 넣었을 때만)

**🏷️ 할인업소**: 장병 할인업소(경기 파주시·포천시, 전국 제휴) 지역 → 분류 → 검색, 전화·지도·"낼 카드". 원본은 data.go.kr 공개 데이터

**📱 앱(iOS·안드로이드)**: 바탕화면 D-day 위젯, 결제 알림 자동 기록. 인터넷이 없어도 열려요(웹은 서비스 워커)

## 파일 구성

| 경로 | 내용 |
|---|---|
| `index.html` · `css/style.css` · `fonts/` · `icons/` · `manifest.webmanifest` · `sw.js` | 화면 뼈대, 디자인, 앱 안 글꼴, 아이콘, 홈 화면 앱 정보, 오프라인용 서비스 워커 |
| `js/boot.js` | 앱 시작: 카드 데이터 받기(서버 `/api/data`, 안 되면 `js/data.js`) + JS 파일을 `APP_SCRIPTS` 순서대로 불러오기 |
| `js/data.js` | 카드 혜택 데이터 (자동 생성, 원본 `data/cards/`) |
| `js/parse.js` · `calc.js` · `score.js` · `model.js` · `recommend.js` | 입력 해석 · 혜택 계산 · 체감 가치 점수 · 내 기록으로 예측(지금은 관찰만) · 카드 순위·나눠 결제 |
| `js/ui.js` · `explain.js` · `cards.js` · `plan.js` · `alerts.js` · `rollover.js` | 추천 결과 화면 · 기록 설명 · 내 카드·혜택 모아 보기 · 이번 달 챙길 혜택 · 경고·팁 · 새 달 실적 넘기기 |
| `js/book.js` · `voice.js` · `backup.js` · `sms.js` | 달력·가계부·설정 탭·입력 나누기(`run()`) · 음성 · 백업 · 결제 문자·알림 |
| `js/service.js` · `savings.js` · `pay.js` · `goal.js` · `leave.js` · `checklist.js` · `quests.js` · `miss.js` · `guide.js` · `others.js` | 군 생활: D-day·진급 · 적금 · 월급 · 목돈 · 휴가 · 전역 준비 · 퀘스트 · 놓치면 손해 · 처음 시작하기 · 다른 사람 D-day |
| `js/discounts.js` · `discounts_data.js` | 장병 할인업소 / 그 데이터(자동 생성, 원본 `data/discounts/`) |
| `js/onboard.js` · `legal.js` · `contact.js` · `tone.js` · `datepick.js` · `widget.js` · `state.js` · `util.js` · `main.js` | 처음 화면 · 약관·개인정보 안내 · 문의하기 · 말투 · 날짜 고르기 · 위젯 연결 · 저장 · 공용 함수 · 버튼 연결(항상 마지막) |
| `data/` | 카드 혜택 원본(`cards/`), 사전, 할인업소 원본, 자동 생성 엑셀 |
| `src/` · `wrangler.jsonc` | 서버(Cloudflare Worker, `/api/`만 처리, 카드 데이터는 D1) · 배포 설정 |
| `app/` | iOS·안드로이드 앱 (Capacitor). 빌드·위젯·결제 알림·스토어 출시는 [app/README.md](app/README.md) |
| `tools/` | 데이터 만들기·검사(`build_data.py`·`check_data.py`·`card_doc.py`·`build_discounts.py`·`export_sql.py`·`export_d1.py`), 사이트 모으기(`build_site.js`), 한 파일 버전(`bundle.py`), 아이콘·글꼴 |
| `tests/` | 정답 테스트(`run_cases.js`·`cases.json`), 군 생활 계산(`check_service.js`), 서버 API(`check_api.mjs`), 화면 시나리오(`ui/scenario.js`), 가상 사용자 시뮬레이터(`sim/`) |
| `docs/login-privacy-plan.md` | 로그인·개인정보 처리방침을 정할 때의 계획 (지금은 만들지 않아요) |

새 기능은 `js/기능이름.js`로 만들고 `js/boot.js`의 `APP_SCRIPTS`에서 `"main"` 앞에 넣어요.

## 작업 방법

1. 브랜치를 만들어 작업해요 (`feature/…`, `fix/…`, `data/…`).
2. PR을 만들면 GitHub Actions가 검사하고, Cloudflare가 미리보기 주소를 PR 댓글로 달아 줘요. 거기서 확인해요.
3. main에 합치는 순간 실제 사이트에 배포돼요. PR은 하나씩, 순서대로 합쳐요.

## 혜택 데이터

- 원본: `data/cards/<카드사>/<카드 id>.json` (카드 1장 = 파일 1개). 형식과 정리 기준은 [data/README.md](data/README.md)
- 출처: 카드사 상품설명서·앱·홈페이지 (2026-11 네 카드 모두 대조. 카드 파일의 `source`에 자료·확인한 날)
- `js/data.js`와 엑셀은 `tools/build_data.py`가 만들어요. 직접 고치지 마세요
- main에 합치면 GitHub Actions "D1 데이터 올리기"가 서버 DB를 바꿔서, 사이트·앱을 다시 내지 않아도 반영돼요

## 확인 방법

```bash
python3 tools/check_data.py                 # 카드 파일 검사
python3 tools/build_data.py                 # js/data.js + 엑셀 만들기
node tests/run_cases.js                     # 정답 테스트
node tests/check_service.js                 # 군 생활 계산 (전역일·적금·월급·휴가·퀘스트·할인업소)
python3 tools/build_discounts.py --check    # 할인업소 데이터
node tests/ui/scenario.js                   # 화면 시나리오 (처음 한 번: cd tests/ui && npm install && npx playwright install chromium)
python3 tools/export_d1.py --test && node tests/check_api.mjs   # 서버 데이터가 data.js와 같은지
```

PR을 올리면 GitHub Actions(`.github/workflows/data-check.yml`)가 카드 파일 검사, data.js·설명서가 최신인지, 정답 테스트, 군 생활 계산, 할인업소 데이터, 화면 시나리오, SQL로 옮기기를 확인해요.

화면은 `index.html`을 브라우저로 열면 바로 볼 수 있어요(서버 없이 `js/data.js`를 써요). 서버까지 같이 보려면 `node tools/build_site.js` → `npx wrangler dev` → http://localhost:8787

## 배포 (Cloudflare Workers)

`main`에 올릴 때마다 자동 배포돼요.

| 설정 (대시보드 → Worker → Settings → Build) | 값 |
|---|---|
| Worker 이름 | `card-for-me` (`wrangler.jsonc`의 `name`과 같아야 해요) |
| Build command | `node tools/build_site.js` |
| Deploy command | `npx wrangler deploy` |
| Non-production branch deploy command | `npx wrangler versions upload` |
| Builds for non-production branches | 켜기 (PR 미리보기 주소용) |

- 사이트에 새 파일·폴더를 추가하면 `tools/build_site.js`의 `SITE_FILES`에도 넣어야 배포돼요
- 약관·개인정보 공개 페이지 `/terms`·`/privacy`는 배포할 때 `js/legal.js`로 만들어져요

### 서버 API (읽기만)

| 주소 | 내용 |
|---|---|
| `/api/ping` | 서버 확인 (`db: true`면 DB도 연결됨) |
| `/api/data` | 앱 전체 카드 데이터 (`js/data.js`와 같은 모양) |
| `/api/cards` | 카드 목록 |
| `/api/cards/<카드 id>` | 카드 1장 (예: `/api/cards/kb-narasarang`) |

DB 처음 준비 (한 번만): Cloudflare → D1 → `card-db` 만들기 → Database ID를 `wrangler.jsonc`의 `database_id`에 넣기 → Cloudflare API 토큰(D1 편집 권한)과 계정 ID를 GitHub Secrets `CLOUDFLARE_API_TOKEN`·`CLOUDFLARE_ACCOUNT_ID`에 넣기 → GitHub Actions에서 "D1 데이터 올리기" 실행.

## 앞으로 할 일

- 로그인·기기 간 동기화: 로그인 방식과 개인정보 처리방침을 먼저 정해요 ([docs/login-privacy-plan.md](docs/login-privacy-plan.md)). 그 전에는 만들지 않아요
- 내 기록으로 추천 조정(`js/model.js`): 지금은 관찰만 해요. 켜기 전에 시뮬레이터(`node tests/sim/simulate.js`)로 손해가 없는지 확인해요

## 주의

추천 결과는 참고용이에요. 실제 혜택은 각 카드사 기준을 따라요.
