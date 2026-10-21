# 변경 이력

`tools/changelog.py`가 `docs/changelog.json`과 git 기록으로 만드는 문서예요. 엑셀 버전: `docs/변경이력.xlsx`

- PR 6개 · 바뀐 파일 30개(중복 포함) · +1,015 / −62 줄 (순증 953)
- 출발점: 경무님 레포를 fork한 시점 (kyungmujjang 'Add files via upload') (`62fb121`)
- 팀 원본 레포(kyungmujjang/Finding_Card)에는 아직 합치지 않았어요.

| PR | 제목 | 상태 | 합친 시각 | 파일 | +줄 | −줄 |
|---|---|---|---|---:|---:|---:|
| [#6](https://github.com/Darlcber/Finding_Card_forkVer/pull/6) | 변경 이력 문서와 자동 생성 스크립트 | 열림 | - | 4 | 306 | 0 |
| [#5](https://github.com/Darlcber/Finding_Card_forkVer/pull/5) | TIP 버튼: 중요도 순서로 하나씩 + 전체 목록 | 합쳐짐 | 2026-10-20 19:31 | 4 | 153 | 37 |
| [#4](https://github.com/Darlcber/Finding_Card_forkVer/pull/4) | 짧은 경고·확인·팁 (정보 표시 원칙 MVP) | 합쳐짐 | 2026-10-20 19:23 | 7 | 181 | 8 |
| [#3](https://github.com/Darlcber/Finding_Card_forkVer/pull/3) | 내 카드 탭: 카드별 테마, 혜택 한눈에 보기, 혜택 찾기 | 합쳐짐 | 2026-10-20 18:53 | 5 | 285 | 1 |
| [#2](https://github.com/Darlcber/Finding_Card_forkVer/pull/2) | README 배포 주소를 fork용 Netlify 주소로 변경 | 합쳐짐 | 2026-10-20 18:41 | 1 | 2 | 1 |
| [#1](https://github.com/Darlcber/Finding_Card_forkVer/pull/1) | 추천 로직 수정: KB Pay 조건, 가맹점 오매칭, PX 순위, 화면 문구 | 합쳐짐 | 2026-10-20 18:41 | 9 | 88 | 15 |

## #6 카드 5장 추가 + "카드 추천"과 "내 카드" 합치기 (작업 중, 커밋 전)

- **무엇이 바뀌었나**: 하나 애터미 Any PLUS·JADE Classic·CLUB SK·더넥스트 멤버스, KB 국민 K-패스 체크 혜택 65줄 · 탭 2개(카드 추천·가계부)로 · 금액 없는 검색은 혜택 모아 보기 · 이번 달 현황과 내 카드를 한 상자로
- **고친 문제**: 아웃백 5만원이 105만원으로 읽히던 문제 · 더 작은 혜택이 "실적 ○○이면" 조건으로 보이던 문제 · 목록에 없는 가게도 기본 혜택(1% 등) 계산 · 포인트 이름(하나머니·포인트리) · 1.7%가 2%로 보이던 표시 · 카드 이름 대신 카드사로 입금 방식 판단 · 금액 없는 "썼어"는 금액을 물어봄 · "하나로/제이드로 썼어" 카드 인식
- **새 데이터 필드**: online, ex_cats, noperf (혜택), say (카드). 새 조건 토글: 하나페이 앱, 하나은행 결제계좌

## #6 변경 이력 문서와 자동 생성 스크립트

- **무엇이 바뀌었나**: docs/changelog.json(요약 원본) + tools/changelog.py → docs/변경이력.xlsx, docs/CHANGELOG.md · 줄 수·커밋·합친 시각은 git에서 자동
- **앱에서 달라진 점**: 앱 화면 변화 없음
- **상태**: 열림 · 브랜치 `docs/changelog`

| 파일 | 구분 | +줄 | −줄 |
|---|---|---:|---:|
| `README.md` | 수정 | 1 | 0 |
| `docs/changelog.json` | 새 파일 | 72 | 0 |
| `"docs/\353\263\200\352\262\275\354\235\264\353\240\245.xlsx"` | 새 파일 | 0 | 0 |
| `tools/changelog.py` | 새 파일 | 233 | 0 |

## #5 TIP 버튼: 중요도 순서로 하나씩 + 전체 목록

- **무엇이 바뀌었나**: 중요도 = 금액 점수 × 긴급도 × 확실도 (0~100) · 팁 2종 추가(월말 남은 한도, 지난달 실적 추정치)
- **앱에서 달라진 점**: 맨 위 '💡 TIP N' 버튼 · 누를 때마다 다음 팁 · '전체 보기' 목록과 '그만 보기'
- **상태**: 합쳐짐 · 2026-10-20 19:31 · 브랜치 `feature/tip-button`

| 파일 | 구분 | +줄 | −줄 |
|---|---|---:|---:|
| `css/style.css` | 수정 | 17 | 1 |
| `index.html` | 수정 | 9 | 2 |
| `js/alerts.js` | 수정 | 126 | 33 |
| `js/book.js` | 수정 | 1 | 1 |

## #4 짧은 경고·확인·팁 (정보 표시 원칙 MVP)

- **무엇이 바뀌었나**: 새 파일 js/alerts.js · 결과 화면 경고 1줄(결제 방법·실적 제외·한도 소진·확인 필요) + 확인 1줄(실적 달성·날짜 혜택) · 실적 제외 표(PERF_EXCLUDE)
- **앱에서 달라진 점**: 결과 화면이 짧아짐(자세히·더 보기로 접기) · 추천 탭 맨 위 팁 카드 · 내 카드 탭 이번 달 실적 막대
- **상태**: 합쳐짐 · 2026-10-20 19:23 · 브랜치 `feature/alerts-tips`

| 파일 | 구분 | +줄 | −줄 |
|---|---|---:|---:|
| `css/style.css` | 수정 | 16 | 0 |
| `index.html` | 수정 | 2 | 0 |
| `js/alerts.js` | 새 파일 | 124 | 0 |
| `js/book.js` | 수정 | 1 | 0 |
| `js/cards.js` | 수정 | 5 | 1 |
| `js/recommend.js` | 수정 | 21 | 3 |
| `js/ui.js` | 수정 | 12 | 4 |

## #3 내 카드 탭: 카드별 테마, 혜택 한눈에 보기, 혜택 찾기

- **무엇이 바뀌었나**: 새 파일 js/cards.js · 혜택 데이터로 카드 테마 자동 계산(혜택 크기 × 드문 정도) · 같은 가맹점 혜택을 한 줄로 합치기 · 검색(카페·스타벅스·여행)
- **앱에서 달라진 점**: 세 번째 탭 '내 카드' · 테마 칩 · '혜택 보기' 버튼 · 혜택 찾기 검색창
- **상태**: 합쳐짐 · 2026-10-20 18:53 · 브랜치 `feature/my-cards`

| 파일 | 구분 | +줄 | −줄 |
|---|---|---:|---:|
| `css/style.css` | 수정 | 38 | 0 |
| `index.html` | 수정 | 15 | 0 |
| `js/book.js` | 수정 | 1 | 0 |
| `js/cards.js` | 새 파일 | 228 | 0 |
| `js/main.js` | 수정 | 3 | 1 |

## #2 README 배포 주소를 fork용 Netlify 주소로 변경

- **무엇이 바뀌었나**: README 배포 주소를 card-for-me-fork1.netlify.app으로 (팀 원본 주소는 참고로 남김)
- **앱에서 달라진 점**: 앱 화면 변화 없음
- **상태**: 합쳐짐 · 2026-10-20 18:41 · 브랜치 `chore/fork-url`

| 파일 | 구분 | +줄 | −줄 |
|---|---|---:|---:|
| `README.md` | 수정 | 2 | 1 |

## #1 추천 로직 수정: KB Pay 조건, 가맹점 오매칭, PX 순위, 화면 문구

- **무엇이 바뀌었나**: KB Pay 전용 혜택은 설정에서 켰을 때만 계산 · 오프라인 전용 혜택은 온라인 업종에서 제외 · 쿠팡≠쿠팡이츠, KT≠KTX 매칭 · 체감 점수 차이 15% 안이면 금액 큰 카드 우선 · 안 보이던 문구 CSS 수정
- **앱에서 달라진 점**: 결과 화면에 'KB Pay로 결제하면 +N원' 안내와 'KB Pay 써요' 버튼 · 설정에 KB Pay 체크박스
- **상태**: 합쳐짐 · 2026-10-20 18:41 · 브랜치 `fix/reco-logic`

| 파일 | 구분 | +줄 | −줄 |
|---|---|---:|---:|
| `css/style.css` | 수정 | 5 | 1 |
| `js/book.js` | 수정 | 2 | 0 |
| `js/calc.js` | 수정 | 18 | 2 |
| `js/onboard.js` | 수정 | 2 | 0 |
| `js/parse.js` | 수정 | 18 | 3 |
| `js/recommend.js` | 수정 | 26 | 3 |
| `js/score.js` | 수정 | 1 | 0 |
| `js/state.js` | 수정 | 3 | 1 |
| `js/ui.js` | 수정 | 13 | 5 |

## 커밋 기록 (최신순)

| 시각 | 커밋 | 작성자 | 메시지 |
|---|---|---|---|
| 2026-10-20 19:31 | [`e7a5426`](https://github.com/Darlcber/Finding_Card_forkVer/commit/e7a5426) | Darlcber | Merge pull request #5 from Darlcber/feature/tip-button |
| 2026-10-20 19:30 | [`68066c7`](https://github.com/Darlcber/Finding_Card_forkVer/commit/68066c7) | Claude | TIP 버튼: 중요도 순서로 하나씩 + 전체 목록 |
| 2026-10-20 19:23 | [`4a6519a`](https://github.com/Darlcber/Finding_Card_forkVer/commit/4a6519a) | Darlcber | Merge pull request #4 from Darlcber/feature/alerts-tips |
| 2026-10-20 19:22 | [`0a6a5a8`](https://github.com/Darlcber/Finding_Card_forkVer/commit/0a6a5a8) | Claude | 짧은 경고·확인·팁 (정보 표시 원칙 v1 MVP) |
| 2026-10-20 18:53 | [`5b1327e`](https://github.com/Darlcber/Finding_Card_forkVer/commit/5b1327e) | Darlcber | Merge pull request #3 from Darlcber/feature/my-cards |
| 2026-10-20 18:51 | [`7f4b7f3`](https://github.com/Darlcber/Finding_Card_forkVer/commit/7f4b7f3) | Claude | 내 카드 탭: 카드별 테마, 혜택 한눈에 보기, 혜택 찾기 |
| 2026-10-20 18:41 | [`f21d4c9`](https://github.com/Darlcber/Finding_Card_forkVer/commit/f21d4c9) | Darlcber | Merge pull request #2 from Darlcber/chore/fork-url |
| 2026-10-20 18:41 | [`b7d2754`](https://github.com/Darlcber/Finding_Card_forkVer/commit/b7d2754) | Darlcber | Merge pull request #1 from Darlcber/fix/reco-logic |
| 2026-10-20 18:39 | [`1e40cf6`](https://github.com/Darlcber/Finding_Card_forkVer/commit/1e40cf6) | Claude | README 배포 주소를 fork용 Netlify 주소로 변경 |
| 2026-10-20 18:27 | [`9e3f6ca`](https://github.com/Darlcber/Finding_Card_forkVer/commit/9e3f6ca) | Claude | 추천 로직 수정: KB Pay 조건, 가맹점 오매칭, PX 순위, 화면 문구 |
| 2026-10-20 10:36 | [`62fb121`](https://github.com/Darlcber/Finding_Card_forkVer/commit/62fb121) | kyungmujjang | Add files via upload |
