# 맞후임 앱 (iOS · 안드로이드)

웹앱(레포 맨 위 `index.html`·`js/`·`css/`…)을 [Capacitor](https://capacitorjs.com) 8로 감싼 앱이에요.
화면은 웹앱과 똑같고, 앱에만 있는 건 **바탕화면 D-day 위젯**이에요.

```
app/
├─ package.json · capacitor.config.json   앱 이름 "맞후임", 앱 id "kr.matuim.app", 화면 = ../dist (tools/build_site.js가 만들어요)
├─ android/                                안드로이드 프로젝트 (Android Studio로 열어요)
│   └─ app/src/main/java/kr/matuim/app/
│       ├─ MainActivity.java               WidgetBridge 플러그인 등록
│       ├─ WidgetBridgePlugin.java         웹 → 위젯으로 날짜 넘기기 (SharedPreferences)
│       └─ DdayWidget.java                 바탕화면 위젯 (res/layout/widget_dday.xml, res/xml/widget_dday_info.xml)
├─ ios/                                    iOS 프로젝트 (Mac의 Xcode로 열어요)
│   └─ App/App/SceneDelegate.swift         WidgetBridge 플러그인 (App Group 저장소) — 맨 아래에 있어요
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

## 안드로이드 출시 (플레이스토어, 2026-11 — iOS보다 먼저)

등록 글·그림·Play Console 답변은 **`app/store/android/listing.md`** 에 정리했어요.

### 1) 업로드 키 만들기 (처음 한 번)
플레이스토어에 올리는 파일은 "업로드 키"로 서명해요. Android Studio에서 해도 되고, 터미널이면:
```bash
cd app/android
keytool -genkeypair -v -keystore matuim-upload.jks -alias matuim -keyalg RSA -keysize 2048 -validity 10000
```
그다음 `app/android/keystore.properties` 파일을 만들어요 (git에 안 올라가요, `.gitignore`):
```
storeFile=../matuim-upload.jks
storePassword=정한 비밀번호
keyAlias=matuim
keyPassword=정한 비밀번호
```
⚠ `matuim-upload.jks`와 비밀번호는 **클라우드·USB 두 곳 이상에 따로 보관**해요. git·메일·카톡엔 올리지 마세요.
Play Console에서 "Play 앱 서명"을 켜 두면(기본값), 업로드 키를 잃어버려도 Google에 요청해서 새 키로 바꿀 수 있어요.

### 2) 출시용 파일(.aab) 만들기
```bash
cd app
npm run sync                      # 최신 웹 화면을 앱에 넣기
cd android && ./gradlew bundleRelease
# → app/android/app/build/outputs/bundle/release/app-release.aab
```
Android Studio라면: Build → Generate Signed App Bundle → Android App Bundle.

### 3) 올릴 때마다
- `app/android/app/build.gradle`의 `versionCode`를 1씩 올려요 (같은 번호는 다시 못 올려요). `versionName`은 "1.0.1"처럼 사람이 보는 번호
- 웹을 고쳤으면 `npm run sync`부터

### 앱만의 동작 (웹과 다른 점)
- 기록은 화면 저장소 + **앱 전용 저장소(Capacitor Preferences)** 두 곳에 저장해요. 운영체제가 화면 저장소를 정리해도 남아요 (`boot.js restoreFromNative`, `state.js save`)
- 오프라인 저장(sw.js)은 안 써요 — 화면 파일이 앱 안에 있어서 원래 오프라인으로 열려요
- 🎤 음성 입력 버튼은 숨겨져요 (안드로이드 WebView에서 지원 안 함)
- 폰 분실·기기 변경엔 여전히 **💾 백업 파일**이 필요해요. 안드로이드는 `allowBackup`이 켜져 있어서, 같은 구글 계정으로 새 안드로이드 폰에 다시 설치하면 구글 자동 백업으로 돌아올 수도 있어요(보장은 안 돼요)

## iOS (Mac + Xcode가 필요해요) — 안드로이드 다음에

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

## 스토어에 올리기 전에 (2026-11 검토)

- 개인정보처리방침 주소: `https://<사이트>/privacy` · 이용약관: `https://<사이트>/terms` (배포하면 저절로 생겨요, `tools/build_site.js`)
- 스토어 설명에 **"국방부·병무청·카드사와 관계없는 개인이 만든 앱"**과 정보 출처를 꼭 적어요. 앱 이름·부제목에 카드사 이름과 "공식"은 쓰지 않아요
- 약관·개인정보 안내의 `[이름]`·`[이메일]`을 채워요 (`js/legal.js`, `js/contact.js CONTACT_EMAIL`)
- iOS: 앱에서 🎤 음성 입력을 쓰려면 `ios/App/App/Info.plist`에 마이크·음성 인식 권한 문구(`NSMicrophoneUsageDescription`·`NSSpeechRecognitionUsageDescription`)가 필요해요. iOS 앱 화면(웹뷰)에서 음성 인식이 되는지 먼저 확인해요
