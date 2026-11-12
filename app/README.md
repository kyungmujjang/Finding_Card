# 맞후임 앱 (iOS · 안드로이드)

웹앱(레포 맨 위 `index.html`·`js/`·`css/`…)을 [Capacitor](https://capacitorjs.com) 8로 감싼 앱이에요.
화면은 웹앱과 똑같고, 앱에만 있는 건 **바탕화면 D-day 위젯**과 **📲 결제 알림 자동 기록**이에요.

```
app/
├─ package.json · capacitor.config.json   앱 이름 "맞후임", 앱 id "kr.matuim.app", 화면 = ../dist (tools/build_site.js가 만들어요)
├─ android/                                안드로이드 프로젝트 (Android Studio로 열어요)
│   └─ app/src/main/java/kr/matuim/app/
│       ├─ MainActivity.java               WidgetBridge·PayNoti 플러그인 등록
│       ├─ WidgetBridgePlugin.java         웹 → 위젯으로 날짜 넘기기 (SharedPreferences)
│       ├─ DdayWidget.java                 바탕화면 위젯 (res/layout/widget_dday.xml, res/xml/widget_dday_info.xml)
│       ├─ PayNotiService.java             결제 알림 읽기 (알림 접근, AndroidManifest.xml의 <service>)
│       └─ PayNotiPlugin.java              웹 ↔ 결제 알림 (status·openSettings·drain)
├─ ios/                                    iOS 프로젝트 (Mac의 Xcode로 열어요)
│   ├─ App/App/SceneDelegate.swift         WidgetBridge·PayNoti 플러그인 — 맨 아래에 있어요
│   └─ App/App/Info.plist                  matuim:// 주소 (단축어가 결제 문자를 넘길 때)
└─ ios-widget/MatuimWidget.swift           iOS 위젯 코드 (Xcode에서 위젯 타깃을 만든 뒤 넣어요, 아래 설명)
```

## 위젯이 보여주는 것

```
┌──────────────────┐
│ 민수 · 상병         │  이름 · 지금 계급 (입대 전이면 "입대까지")
│ D-283             │  전역까지 남은 날
│ 48.1% · 28.5.10 전역 │  복무율 · 전역일
│ 🏖️ 휴가 D-7         │  앞으로 나갈 휴가가 있으면
└──────────────────┘
```

- 앱(웹 쪽 `js/widget.js`)이 **날짜만**(입대일·전역일·진급일·휴가 첫날·이름) 위젯에 넘기고, 위젯이 매일 오늘 날짜로 D-day를 직접 세요.
  그래서 앱을 며칠 안 열어도 숫자가 맞아요. 자정이 지나면 다음 날 숫자로 바뀌어요.
- 이 데이터도 폰 안에서만 오가요 (서버로 안 보내요). 앱스토어 개인정보 라벨은 "수집 없음"으로 낼 수 있어요.
- 위젯을 누르면 앱이 열려요.

## 처음 한 번

```bash
cd app
npm install
```

## 웹앱을 고친 뒤 앱에 반영하기

```bash
cd app
npm run sync        # = node ../tools/build_site.js (dist/ 만들기) + npx cap sync (앱 프로젝트에 복사)
```

## 안드로이드 (Windows·Mac·Linux 다 돼요)

1. [Android Studio](https://developer.android.com/studio) 설치
2. `cd app && npm run android` → Android Studio가 열려요 (또는 Android Studio에서 `app/android` 폴더 열기)
3. ▶ 실행 → 폰·에뮬레이터에 앱이 깔리면, 바탕화면을 길게 눌러 **위젯 → 맞후임 D-day** 추가
4. 앱을 한 번 열어 입대일을 넣으면 위젯에 D-day가 나와요

> 여기(클라우드 개발 환경)에서는 안드로이드 SDK를 받을 수 없어서 **실제 빌드는 못 해 봤어요.**
> 위젯 자바 코드는 안드로이드 15 프레임워크로 컴파일해 보고, 날짜 계산(`DdayWidget.texts`)은 실제 날짜로 돌려서 앱과 같은 결과인지 확인했어요.
> 처음 빌드할 때 오류가 나면 오류 문구를 알려 주세요.

## iOS (Mac + Xcode가 필요해요)

1. `cd app && npm run ios` → Xcode가 열려요
2. **위젯 타깃 만들기**: File → New → Target… → **Widget Extension**
   - Product Name: `MatuimWidget`
   - "Include Live Activity"·"Include Configuration App Intent" 체크 **해제**
   - "Activate scheme?" → Activate
   - 만들어진 `MatuimWidget/MatuimWidget.swift` 내용을 **`app/ios-widget/MatuimWidget.swift` 내용으로 통째로 바꿔요**
     (같이 만들어진 `MatuimWidgetBundle.swift`가 있으면 지워요 — 우리 파일에 `@main`이 있어서 두 개면 오류가 나요)
   - 위젯 타깃의 Minimum Deployments는 **iOS 17** 이상 (위젯 배경 코드가 iOS 17부터예요. 앱 자체는 iOS 15부터 그대로)
3. **App Groups 켜기** (앱과 위젯이 데이터를 같이 보려면 꼭 필요해요)
   - App 타깃 → Signing & Capabilities → + Capability → **App Groups** → `group.kr.matuim.app` 추가
   - MatuimWidget 타깃에도 똑같이 `group.kr.matuim.app` 추가
   - 이름을 바꾸면 `ios/App/App/SceneDelegate.swift`의 `WIDGET_APP_GROUP`과 `ios-widget/MatuimWidget.swift`의 `APP_GROUP`도 같이 바꿔요
4. ▶ 실행 → 바탕화면을 길게 눌러 위젯 추가 (작은 크기 + 잠금화면 직사각형)

> iOS 코드는 여기서 컴파일할 수 없어서(Mac이 필요해요) **확인을 못 했어요.** Xcode에서 오류가 나면 알려 주세요.

## 앱 아이콘·시작 화면

`icons/icon.svg`(웹 아이콘과 같은 원본)로 만들어요: `node tools/make_app_icons.js` (레포 맨 위에서). 안드로이드 네모·동그라미·적응형 아이콘(바탕 국방색), iOS 1024px 아이콘, 두 쪽 시작 화면(국방색 바탕 + 가운데 아이콘)을 덮어써요.
`npx cap add`로 프로젝트를 다시 만들었으면 이것도 다시 돌려요.

## 앱 id·이름을 바꾸려면

`capacitor.config.json`의 `appId`(지금 `kr.matuim.app`)는 스토어에 올리기 **전에만** 바꿀 수 있어요 (올린 뒤엔 못 바꿔요).
바꾸면 `android/`·`ios/` 폴더를 지우고 `npx cap add android`·`npx cap add ios`로 다시 만든 뒤, 위 위젯 파일들을 다시 넣어야 해요.

## 📲 결제 알림 자동 기록 (2026-11)

결제 알림을 받아서 카드 추천 탭 맨 위 "📲 결제 알림 n건"에 모아 둬요. 사용자가 확인하고 고른 것만 기록해요. 읽는 규칙은 웹앱 `js/sms.js`(`smsParse`)가 하고, 네이티브는 글을 받아 모아 두기만 해요. 서버로 보내는 건 없어요.

**안드로이드** (`PayNotiService.java` · `PayNotiPlugin.java`, `AndroidManifest.xml`의 `<service>`)
- 앱 ⚙️ 설정 탭 → 💳 내 카드 → "📲 결제 알림 자동 기록 · 알림 접근 켜기" → 안드로이드 설정에서 맞후임을 켜요
- 카드사 앱 알림, **문자 앱 알림**(카드사 문자 내용), **카카오톡 알림톡**(예: "[하나카드] 체크카드 승인 안내")을 모두 받아요. 문자 읽기 권한(`READ_SMS`)은 Google Play가 가계부 앱에 허락하지 않아서 안 써요
  - 카톡은 "대화 모양" 알림이라 본문을 메시지 목록(`EXTRA_MESSAGES`)에서도 읽어요. 카카오톡 설정에서 **알림 미리보기를 끄면** 알림에 내용이 없어서 못 읽어요
- "카드사 이름 + 승인/결제/사용 + ○○원"이 함께 있는 알림만 모으고(결제 예정·청구 금액·명세서·광고는 빼요), 나머지는 바로 버려요
- 확인할 것: 실제 폰에서 신한 SOL페이·하나Pay·KB Pay·페이북(IBK, BC카드 망) 알림과 문자 알림이 들어오는지. 못 읽은 알림은 미리 보기의 "못 읽은 알림"에 원문이 보여요 → 그 글로 `smsParse`를 고쳐요
- Google Play: 알림 접근을 쓰는 이유(결제 기록)를 앱 안과 스토어 등록 정보에 적어요. 앱 안에서는 사용자가 직접 켜기 전엔 아무것도 읽지 않아요

**아이폰** (`SceneDelegate.swift`의 `PayNotiPlugin`, `Info.plist`의 `CFBundleURLTypes` → `matuim://`)
- iOS는 다른 앱의 알림·문자를 읽을 수 없어요. 사용자가 단축어 앱에서 한 번 만들어요:
  1. 단축어 → 자동화 → 새로운 자동화 → **메시지**
  2. 메시지에 포함: `승인` · **즉시 실행**
  3. 동작: **URL 인코딩**(입력: 단축어 입력/메시지) → **URL 열기**: `matuim://sms?text=` 뒤에 URL 인코딩 결과
- 그러면 카드사 문자가 올 때 앱이 열리며 받은 함에 들어가요. 웹에서는 `https://<사이트>/?sms=문자내용`도 같아요
- **카카오톡 알림톡은 아이폰에서 자동으로 안 돼요** (단축어 "메시지" 자동화는 문자 앱만 봐요). 알림톡을 길게 눌러 복사 → 카드 추천 입력창이나 달력·가계부 탭 "📋 결제 문자로 기록"에 붙여넣으면 돼요

**알림 문구가 바뀌거나 새 모양이 오면**: 미리 보기 "못 읽은 알림"에 원문이 보여요 → 그 글을 `tests/run_cases.js`의 결제 문자 검사에 넣고 `js/sms.js smsParseOne`을 고쳐요. 이름표 모양("사용금액 :", "가맹점명 :")은 이름표로 먼저 읽어요

## ✅ 사람이 직접 해야 할 일 (이 레포의 자동 검사로는 못 해요)

결제 알림 자동 기록(2026-11)은 웹 쪽만 자동 테스트가 있어요. 네이티브 코드(`PayNotiService.java`·`PayNotiPlugin.java`·`SceneDelegate.swift`)는 개발 환경에 안드로이드 SDK·Xcode가 없어서 **빌드도 못 해 봤어요.** 아래를 직접 확인해요.

1. **안드로이드 폰에서 확인**
   - [ ] `npm run android` → Android Studio에서 빌드·설치 (빌드 오류가 나면 오류 문구를 그대로 Claude에게)
   - [ ] ⚙️ 설정 탭 → 💳 내 카드 → "📲 결제 알림 자동 기록 · 알림 접근 켜기" → 안내 창 → 안드로이드 설정에서 맞후임 켜기 → 앱으로 돌아오면 "켜짐"
   - [ ] 카드로 한 번 결제 → 카드사 앱 알림 / 문자 / 카톡 알림톡 각각 카드 추천 탭 맨 위 "📲 결제 알림 n건"에 들어오는지
   - [ ] 같은 결제가 앱·문자·카톡으로 여러 번 와도 미리 보기에서 하나만 체크돼 있는지 ("같은 결제 알림")
   - [ ] 안 들어오거나 "못 읽은 알림"으로 가면 그 원문을 복사해서 Claude에게 (읽는 규칙을 맞춰요)
   - [ ] **뒤로 버튼** (2026-11 "새 창 + 뒤로가기"): 군 생활 탭 "휴가"를 눌러 창을 연 뒤 폰 뒤로 버튼 → 창만 닫히는지, 설정 탭에서 뒤로 버튼 → 군 생활 탭으로, 군 생활 탭에서 뒤로 버튼 → 앱이 닫히는지. 창 대신 앱이 바로 닫히면 Claude에게 (Capacitor가 웹 방문 기록을 안 보는 경우라 `@capacitor/app`의 `backButton`을 붙여야 해요)
   - [ ] **보안 점검(2026-11)으로 바뀐 것**: 백업 끄기(`allowBackup="false"` + `res/xml/data_extraction_rules.xml`)를 넣고 빌드가 되는지. 기존 사용자 기록은 그대로 남는지(앱 업데이트는 데이터를 안 지워요)
   - [ ] 처음 화면·카드 추천·할인업소가 잘 뜨는지 (화면에 보안 정책 CSP가 생겼어요. 막힌 게 있으면 Android Studio Logcat에 "Refused to …"가 나와요 → 그 줄을 Claude에게)
   - [ ] 결제 알림 거르기(2026-11 점검): 카톡으로 친구가 "하나 사는데 3만원 결제했어"를 보내도 받은 함에 안 들어오는지. 카드사 앱 알림(날짜 없는 것 포함)은 들어오는지
   - [ ] 결제 알림: 카드사·문자·카톡이 아닌 앱이 보낸 "승인" 알림은 미리 보기에서 체크가 빠지고 "⚠ 카드사·문자 앱이 아닌 곳에서 온 알림"이 나와요. **진짜 카드사 앱 알림인데 이게 뜨면** 그 앱의 패키지 이름(Play 스토어 주소의 `id=` 뒤)을 `js/sms.js NOTI_TRUSTED_PKG`에 넣어요
   - [ ] ⚙️ 설정 탭 → 문의하기 → [메일로 보내기]를 누르면 메일 앱(Gmail 등)이 받는 사람·제목·내용이 채워진 채로 열리는지 (앱 안 화면에서 `mailto:` 주소로 이동해요, `contact.js`). 안 열리면 Claude에게 — Capacitor에서 바깥 앱으로 넘기는 처리를 붙여야 해요
2. **아이폰에서 확인**
   - [ ] `npm run ios` → Xcode에서 빌드·설치 (`Info.plist`에 `matuim` 주소가 들어 있어요)
   - [ ] 단축어 자동화 만들기 (위 📲 결제 알림 → 아이폰) → 카드사 문자가 오면 앱이 열리며 받은 함에 들어가는지
   - [ ] 사파리 주소창에 `matuim://sms?text=신한체크승인%203,000원%2011/05%20CU` → 앱이 열리고 "📲 결제 알림 1건"
   - [ ] ⚙️ 설정 탭 → 문의하기 → [메일로 보내기]로 메일 앱이 열리는지
   - [ ] 칸을 눌러 창을 연 뒤 화면 왼쪽 끝에서 오른쪽으로 밀면 창이 닫히는지 (아이폰은 뒤로 버튼이 없어서 앱이 직접 만든 제스처예요)
3. **스토어에 올릴 때 (결제 알림 기능 때문에 새로 생긴 것)**
   - [ ] **Google Play 데이터 보안 양식**: 결제 알림 글은 기기 안에서만 처리하고 서버로 보내지 않아서 "수집"이 아니에요. 그래도 "금융 정보 · 구매 내역"을 기기에서 처리한다고 적고, 공유·전송은 "없음"
   - [ ] **Google Play 앱 설명**: "카드 결제 알림(카드사 앱·문자·카카오톡)을 사용자가 켰을 때만 기기 안에서 읽어 가계부 기록 후보로 보여줍니다. 서버로 보내지 않습니다" 한 문장
   - [ ] Play Console이 알림 접근(`NotificationListenerService`) 사용 이유를 물으면: "사용자가 직접 켠 경우에만, 카드 결제 알림을 가계부 기록 후보로 만들기 위해 기기 안에서 읽음. 결제가 아닌 알림은 읽자마자 버림"
   - [ ] 앱 안 안내(켜기 전에 무엇을 읽는지 알리는 창)는 이미 있어요 (`js/sms.js bindPayNotiSettings`의 confirm). 문구를 바꾸면 개인정보 안내 2-2(`js/legal.js`)와 같이 고쳐요
   - [ ] **App Store**: 단축어가 여는 `matuim://` 주소만 쓰고 다른 앱의 알림·문자는 읽지 않아요. 심사 메모에 "결제 문자는 사용자가 만든 단축어로만 받음"을 적어요
   - [ ] 개인정보 안내(`/privacy`)의 시행일이 배포한 날 이후인지 (`LEGAL_VERSION`, 지금 2026-11-06)

## 스토어에 올리기 전에 (2026-11 검토)

- 개인정보처리방침 주소: `https://<사이트>/privacy` · 이용약관: `https://<사이트>/terms` (배포하면 저절로 생겨요, `tools/build_site.js`)
- 스토어 설명에 **"국방부·병무청·카드사와 관계없는 개인이 만든 앱"**과 정보 출처를 꼭 적어요. 앱 이름·부제목에 카드사 이름과 "공식"은 쓰지 않아요
- 약관·개인정보 안내의 `[이름]`·`[이메일]`을 채워요 (`js/legal.js`, `js/contact.js CONTACT_EMAIL`)
- 안드로이드: 알림 접근(`NotificationListenerService`)을 쓰는 앱이라 Play Console 데이터 보안 양식·앱 설명에 "결제 알림을 기기 안에서만 읽음"을 적어요 (위 📲 결제 알림)
- iOS: 앱에서 🎤 음성 입력을 쓰려면 `ios/App/App/Info.plist`에 마이크·음성 인식 권한 문구(`NSMicrophoneUsageDescription`·`NSSpeechRecognitionUsageDescription`)가 필요해요. iOS 앱 화면(웹뷰)에서 음성 인식이 되는지 먼저 확인해요

## 🚀 스토어 출시·업데이트 방법 (2026-11)

### 무엇을 바꾸면 스토어 업데이트가 필요한가요

앱은 화면 파일(`dist/`)을 **앱 안에 통째로 넣어** 두고, 데이터만 서버(`js/boot.js APP_SERVER_URL`)에서 받아요. 그래서:

| 바꾼 것 | 앱에 반영되는 방법 |
|---|---|
| 카드 혜택 데이터 (`data/cards/`) | **main에 합치면 끝.** 앱이 켜질 때 서버 `/api/data`에서 새로 받아요 (GitHub Actions "D1 데이터 올리기") |
| 장병 할인업소 데이터 (`data/discounts/`) | **main에 합치면 끝.** 앱이 서버의 `js/discounts_data.js`를 먼저 받아요 (`js/discounts.js`) |
| 화면·기능 코드 (`js/`, `css/`, `index.html`, `fonts/`, `icons/`) | **스토어 업데이트 필요.** 웹사이트에는 바로 배포되지만 앱 안의 파일은 그대로예요 |
| 네이티브 코드 (`app/android`, `app/ios`: 위젯·결제 알림) | **스토어 업데이트 필요** |

인터넷이 안 되면 앱은 앱 안에 넣어 둔 예전 데이터(`js/data.js`)를 써요. 서버 주소(`APP_SERVER_URL`)를 바꾸면 이미 깔린 앱은 옛 주소를 계속 부르니, 주소는 되도록 바꾸지 않아요.

### 처음 올릴 때 준비

| | 애플 App Store | 구글 Play |
|---|---|---|
| 개발자 등록 | Apple Developer Program (연회비 있음) | Google Play Console (한 번 등록비) |
| 빌드 장비 | **Mac + Xcode가 꼭 필요해요.** Mac이 없으면 macOS를 빌려 주는 클라우드 빌드 서비스나 GitHub Actions macOS 러너를 써요 | Windows·Mac·Linux 다 돼요 (Android Studio) |
| 서명 | Xcode가 인증서·프로비저닝 프로필을 자동으로 관리하게 둬요 | 업로드 키(keystore)를 만들고 **잃어버리지 않게 따로 보관**해요 (레포에 올리지 않아요) |
| 처음 심사 전 | 앱 개인정보 라벨("수집 없음"), 개인정보처리방침 주소 `/privacy`, 심사 메모 (위 "✅ 사람이 직접 해야 할 일" 3번) | 데이터 보안 양식, 콘텐츠 등급, 대상 연령, 개인정보처리방침 주소 `/privacy` |
| 조심할 것 | 웹사이트를 그냥 감싼 앱은 거절될 수 있어요(가이드라인 4.2). 위젯·결제 알림처럼 앱만의 기능이 있다는 걸 심사 메모에 적어요 | 새 개인 개발자 계정은 정식 출시 전에 **비공개 테스트**(정해진 인원·기간)를 먼저 거쳐야 해요. 조건이 바뀌기도 해서 Play Console 안내를 확인해요 |

등록비·비공개 테스트 조건 같은 숫자는 자주 바뀌어서 여기 적지 않았어요. 올릴 때 각 스토어의 안내를 확인해요.

### 업데이트 내는 순서

1. **버전 올리기** (올릴 때마다 꼭)
   - 안드로이드: `app/android/app/build.gradle`의 `versionCode`는 **1씩 올리고**(1 → 2 → 3…, 같은 숫자는 다시 못 올려요), `versionName`은 사람이 보는 이름("1.0" → "1.1")
   - iOS: Xcode → App 타깃 → General의 **Version**(`MARKETING_VERSION`, "1.1")과 **Build**(`CURRENT_PROJECT_VERSION`, 1씩 올리기)
   - 두 앱의 `versionName`·Version은 같은 숫자로 맞춰요
2. **웹앱을 앱에 넣기**: `cd app && npm run sync` (= `dist/` 다시 만들기 + 앱 프로젝트에 복사)
3. **빌드·올리기**
   - 안드로이드: Android Studio → Build → Generate Signed App Bundle(`.aab`) → Play Console → 테스트 트랙(내부 테스트)에 먼저 올려 확인 → 프로덕션으로 승격
   - iOS: Xcode → Product → Archive → Distribute App → App Store Connect → TestFlight로 먼저 확인 → 심사 제출
4. **심사 기다리기**: 애플은 보통 하루~이틀, 구글은 몇 시간~며칠. 거절되면 사유를 Claude에게 그대로 보여 줘요
5. **업데이트 소식**(선택): 스토어의 "새로운 기능" 칸에 사용자가 보는 변경점만 짧게 (예: "나눠 결제 경우의 수를 보여줘요")

### 화면 수정을 심사 없이 내보내려면 (나중에, 선택)

"라이브 업데이트" 서비스(Capacitor용 Capgo 등)를 붙이면 JS·CSS·HTML 수정은 스토어 심사 없이 이미 깔린 앱에 바로 보낼 수 있어요. 애플도 앱의 주된 목적을 바꾸지 않는 스크립트 수정은 허용해요.
- 좋은 점: 화면 버그를 몇 분 안에 고쳐 보낼 수 있어요
- 생각할 점: 외부 서비스가 하나 늘어요(비용, 앱이 그 서버에 접속 → 개인정보 안내·스토어 라벨에 적어야 해요). 네이티브 코드(위젯·결제 알림)를 바꾼 건 여전히 스토어 업데이트가 필요해요
- 지금은 붙이지 않았어요. 업데이트가 잦아지면 그때 정해요
