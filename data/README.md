# 카드 데이터 (data/)

카드 혜택의 **원본은 `data/cards/` 아래 카드 파일뿐**이에요.
`js/data.js`와 `나라사랑카드_혜택데이터.xlsx`는 `tools/build_data.py`가 만들어요. 그 둘은 직접 고치지 마세요.

```
data/
  cards/<카드사>/<카드 id>.json   카드 1장 = 파일 1개  ← 여기만 고쳐요
  issuers.json                   카드사·은행 목록
  dictionary.json                사용자가 말하는 단어 → 분류(categories), 줄임말 → 가맹점(aliases)
  schema.sql                     SQL로 옮길 때의 표 설계도 (자동 생성)
  나라사랑카드_혜택데이터.xlsx      사람이 훑어보는 엑셀 (자동 생성)
  엑셀_변경이력.txt               예전 엑셀 "안내" 시트 내용 (보관용)
```

카드사 폴더 이름: `shinhan` `hana` `kb` `ibk` (새 카드사는 영어 소문자로 추가)

## 고치는 순서

1. 카드 파일을 고치거나 새로 만들어요.
2. `python3 tools/build_data.py --format` : 줄 맞춤 정리 (혜택 1개 = 1줄)
3. `python3 tools/check_data.py` : ✗ 오류가 0개가 될 때까지 고쳐요.
4. `python3 tools/build_data.py` : `js/data.js`와 엑셀을 새로 만들어요.
5. `node tests/run_cases.js` : 정답 테스트. 새 카드는 대표 문장 2~3개를 `tests/cases.json`에 추가해요.
6. 카드 파일, `js/data.js`, 엑셀, `tests/cases.json`을 같이 커밋해요.

PR을 올리면 GitHub Actions가 3~5번과 SQL 변환을 다시 확인해요.

## 카드 파일 형식

```json
{
  "id": "kb-k-pass-check",
  "order": 270,
  "status": "공개",
  "name": "KB 국민 K-패스 체크",
  "short": "K-패스 체크",
  "color": "var(--kb)",
  "ink": "#17213A",
  "pool": null,
  "issuer": "KB국민카드",
  "kind": "체크",
  "fee": 0,
  "say": ["K-패스", "k패스", "케이패스"],
  "note": "후불교통 요금은 실적에서 빠져요",
  "source": {"text": "KB국민카드 상품설명서 PDF (2024-02-15 심의)", "checked_at": "2026-10-21", "checked_by": "홍길동"},
  "perf_exclude": {"cats": ["대중교통"], "why": "후불교통요금은 전월 이용실적 제외"},
  "perf_rules": ["후불교통요금, 상품권·선불카드 구입 등은 전월실적 제외"],
  "pools": {
    "KP_LIFE": [[200000, null, 4000]]
  },
  "benefits": [
    {"id": "KP-01", "grp": "대중교통 적립", "cat": "대중교통", "merch": "버스, 지하철", "typ": "포인트적립", "rate": 0.1, "mon_lim": 2000, "perf": "20만원 이상"},
    {"id": "KP-03", "grp": "생활서비스 적립", "cat": "커피", "merch": "커피 업종", "typ": "포인트적립", "rate": 0.01, "min": 10000, "pool": "KP_LIFE", "perf": "20만원 이상"}
  ]
}
```

### 카드 정보

| 필드 | 뜻 | 주의 |
|---|---|---|
| `id` | 고정 id. 파일 이름과 같아요 | 영어 소문자·숫자·하이픈. 한 번 정하면 안 바꿔요 |
| `order` | 화면에 보이는 순서 (작을수록 앞) | 10 단위로 띄워 두면 사이에 끼워 넣기 쉬워요 |
| `status` | `초안` · `AI 초안` · `검수 중` · `공개` · `단종` | `공개`·`단종`만 앱에 들어가요 |
| `name` | 카드 이름 | **바꾸면 안 돼요.** 사용자 기록(지난달 실적, 결제 기록)이 이 이름으로 저장돼 있어요 |
| `short` `say` | 화면용 짧은 이름 / 말로 부르는 이름 | |
| `issuer` | 카드사 | `issuers.json`의 `name`과 같게 |
| `kind` `fee` `note` | 체크·신용 / 연회비(원) / 참고 문구 | |
| `pool` | 카드 전체 통합한도 (없으면 null) | |
| `bank` `group` `packs` | 나라사랑 급여은행 / 묶음 이름 / 서비스팩 목록 | 해당 카드만 |
| `source` | 출처 문구, 마지막 확인일, 확인한 사람 | 공개 카드는 `text` 필수. 1년 지나면 경고 |
| `perf_exclude` | 앱이 계산하는 실적 제외: `cats`(분류), `re`(가맹점 이름 규칙), `why`(근거) | |
| `perf_rules` | 실적 제외 설명 문장 (엑셀 "실적제외" 시트용) | |
| `pools` | 통합한도. `[실적 이상, 실적 미만(null=끝없음), 월 한도]` 구간 목록 | 이름은 카드 약자로 시작 (`KP_LIFE`). 다른 카드와 겹치면 오류 |

### 혜택 줄

혜택 1개 = 1줄이에요. 혜택에는 `card`를 적지 않아요. 파일 자체가 그 카드라서 빌드할 때 자동으로 붙어요.

| 필드 | 뜻 |
|---|---|
| `id` | 카드 약자 + 번호 (`KP-01`). **바꾸면 안 돼요** (사용자 기록이 이 id를 가리켜요) |
| `grp` `cat` `merch` `typ` | 서비스 묶음 / 분류(`dictionary.json`에 있는 것) / 가맹점 / 혜택 유형 |
| `rate` `fixed` | 할인율(0.1 = 10%) / 정액(원). 둘 중 하나 |
| `min` `under` `per_max` | 건당 최소 결제 / 이 금액 미만만 / 1회 최대 혜택 |
| `day_lim` `mon_lim` | 일·월 한도(원) |
| `day_cnt` `mon_cnt` `q_cnt` `yr_cnt` | 일·월·분기·연 횟수 (`_sal`: 급여이체자용) |
| `pool` `pool2` `cnt_ids` | 통합한도 / 두 번째 통합한도 / 횟수를 같이 쓰는 혜택 id |
| `perf` | 실적 조건. `"30만원 이상"` 형태여야 계산돼요. `"없음"`, `"군 급여이체"`, `"현역병"`도 돼요 |
| `perf_below` `perf_sal_free` | 이 실적 이상이면 윗 구간 혜택으로 / 급여이체 시 실적 면제 |
| `all` `online` `ex_cats` | 모든 가맹점 기본 혜택 / 그중 온라인 결제만 / 기본 혜택에서 빠지는 분류 |
| `noperf` | 이 혜택을 받은 결제는 전월실적에서 빠져요 |
| `pack` | 서비스팩 카드에서 이 팩일 때만 |
| `stack` `nostack` | `"동시 적용"`이 들어가면 함께 받아요 / 같이 안 되는 분류 |
| `date` `from` `until` | 날짜 조건(`"매월 10일"`, `"주말"`) / 기간(`2026-12-31` 형식) |
| `pay` | 결제 조건 문구. KB Pay·하나페이 앱 설치·하나은행 결제계좌는 앱이 이 문구로 찾아요 |
| `etc` `check` `src` | 기타 조건 / **확인 필요한 점** (엑셀에서 노란 칸) / 이 줄만 출처가 다를 때 |

PDF에 없는 숫자는 넣지 않아요. 애매하면 `check`에 무엇을 확인해야 하는지 적어요. 리터당·건당 할인처럼 비율로 환산한 값은 환산 기준도 `check`에 적어요.

## 새 필드가 필요할 때

PDF에 지금 필드로 표현할 수 없는 규칙이 나오면 이렇게 해요.

1. `js/calc.js` 등 앱 계산 코드에 처리를 추가해요.
2. 아래 세 곳에 필드를 추가해요.
   - `tools/check_data.py`의 `KNOWN`
   - `tools/export_sql.py`의 `BENEFIT_COLS` (목록이면 `LIST_FIELDS`와 새 표)
   - 이 문서의 표
3. 대표 문장을 `tests/cases.json`에 추가해요.

한 곳이라도 빠뜨리면 검사가 알려줘요.

## SQL로 옮길 때

`python3 tools/export_sql.py`를 실행하면 `build/cards.sqlite`가 만들어져요. 표 설계도는 `data/schema.sql`에 있어요.

- 카드는 `id`와 `name` 모두 고유하고, 혜택은 `id`가 고유해요. 그래서 그대로 기본키로 써요.
- 목록 필드(`say`, `packs`, `cnt_ids`, `ex_cats`, `nostack`, 통합한도 구간)는 따로 표로 나눠요.

나중에 서버 DB(Supabase/PostgreSQL 등)로 옮길 때는 이 표를 그대로 만들고 같은 값을 넣으면 돼요. 그때도 사용자 기록과의 연결은 카드 `name`, 혜택 `id`로 유지돼요.
