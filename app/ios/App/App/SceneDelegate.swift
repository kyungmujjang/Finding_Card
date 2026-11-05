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

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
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
