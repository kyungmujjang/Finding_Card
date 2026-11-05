import UIKit
import Capacitor
import WidgetKit

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = MainViewController()   // 우리 플러그인(WidgetBridge)을 등록하는 화면 (아래)
        window?.makeKeyAndVisible()

        // 앱이 꺼져 있을 때 단축어가 matuim://sms 주소로 앱을 열면 여기로 와요 (아래 PayNotiPlugin)
        for ctx in connectionOptions.urlContexts { PayNotiPlugin.receive(ctx.url) }

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        for ctx in URLContexts { PayNotiPlugin.receive(ctx.url) }   // 앱이 켜져 있을 때 matuim://sms 주소
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}

// MARK: - 맞후임: 바탕화면 위젯에 날짜 넘기기 (2026-11)
// 이 파일에 같이 둔 이유: 이미 Xcode 프로젝트에 들어 있는 파일이라, 프로젝트 설정(project.pbxproj)을 손으로 고치지 않아도 돼요.
//
// 웹앱(js/widget.js widgetSync)이 WidgetBridge.update({data:"{...}"})를 부르면
//   → App Group 저장소(WIDGET_APP_GROUP)에 그 글(JSON)을 저장하고 → 위젯(MatuimWidget, app/ios-widget/)을 다시 그려요.
// 저장하는 건 입대일·전역일·진급일·휴가 첫날·부를 이름뿐이고, 폰 밖으로 안 나가요.
// ⚠️ Xcode에서 App 타깃과 위젯 타깃 둘 다 "App Groups"에 이 이름을 켜야 위젯이 읽을 수 있어요 (app/README.md)

let WIDGET_APP_GROUP = "group.kr.matuim.app"

class MainViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(WidgetBridgePlugin())
        bridge?.registerPluginInstance(PayNotiPlugin.shared)   // 📲 결제 알림 (단축어가 넘긴 문자)
    }
}

@objc(WidgetBridgePlugin)
public class WidgetBridgePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "WidgetBridgePlugin"
    public let jsName = "WidgetBridge"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "update", returnType: CAPPluginReturnPromise)
    ]

    @objc func update(_ call: CAPPluginCall) {
        let data = call.getString("data") ?? "null"
        UserDefaults(suiteName: WIDGET_APP_GROUP)?.set(data, forKey: "data")
        WidgetCenter.shared.reloadAllTimelines()
        call.resolve()
    }
}

// MARK: - 맞후임: 📲 결제 알림 받기 (2026-11)
// iOS는 다른 앱의 알림·문자를 앱이 읽을 수 없어요. 그래서 사용자가 단축어 앱에 "자동화"를 만들어 둬요:
//   메시지에 "승인"이 들어 있으면 → URL 인코딩 → matuim://sms?text=(문자 내용) 열기
// 그 주소로 앱이 열리면 receive()가 문자 글을 이 폰 안(UserDefaults)에 잠깐 모아 두고, 웹앱(js/sms.js)에 "payNoti"로 알려요.
// 웹앱은 drain()으로 꺼내서 "📲 결제 알림" 받은 함에 넣고, 사용자가 확인한 것만 기록해요. 서버로 보내는 것은 없어요.
// 안드로이드의 같은 이름 플러그인(PayNotiPlugin.java)과 status·openSettings·drain 모양이 같아요.
@objc(PayNotiPlugin)
public class PayNotiPlugin: CAPPlugin, CAPBridgedPlugin {
    static let shared = PayNotiPlugin()
    static let KEY = "matuim_paynoti"
    static let MAX = 200
    public let identifier = "PayNotiPlugin"
    public let jsName = "PayNoti"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openSettings", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "drain", returnType: CAPPluginReturnPromise)
    ]

    // matuim://sms?text=... 만 받아요. 다른 주소는 그냥 둬요
    static func receive(_ url: URL) {
        guard url.scheme == "matuim", url.host == "sms",
              let comps = URLComponents(url: url, resolvingAgainstBaseURL: false),
              let text = comps.queryItems?.first(where: { $0.name == "text" })?.value,
              !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return }
        var list = UserDefaults.standard.array(forKey: KEY) as? [[String: Any]] ?? []
        if list.contains(where: { ($0["text"] as? String) == text }) { return }
        list.append(["text": text, "at": Date().timeIntervalSince1970 * 1000])
        if list.count > MAX { list.removeFirst(list.count - MAX) }
        UserDefaults.standard.set(list, forKey: KEY)
        shared.notifyListeners("payNoti", data: [:])   // 앱이 이미 열려 있으면 바로 가져가게
    }

    @objc func status(_ call: CAPPluginCall) {
        call.resolve(["platform": "ios", "enabled": true])
    }

    @objc func openSettings(_ call: CAPPluginCall) {
        call.resolve()   // iOS는 단축어 앱에서 직접 만들어요 (설정 탭 안내)
    }

    @objc func drain(_ call: CAPPluginCall) {
        let list = UserDefaults.standard.array(forKey: PayNotiPlugin.KEY) as? [[String: Any]] ?? []
        UserDefaults.standard.removeObject(forKey: PayNotiPlugin.KEY)
        call.resolve(["items": list])
    }
}
