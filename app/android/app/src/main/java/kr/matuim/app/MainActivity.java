package kr.matuim.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

// 맞후임 앱 화면 (웹앱 dist/를 그대로 띄워요)
// 우리 앱 안에 만든 플러그인(WidgetBridge: 위젯에 날짜 넘기기, PayNoti: 결제 알림 받기)은 super.onCreate 전에 등록해야 웹 쪽에서 보여요
public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(WidgetBridgePlugin.class);
        registerPlugin(PayNotiPlugin.class);   // 📲 결제 알림 받기 (PayNotiService가 모아 둔 걸 웹으로)
        super.onCreate(savedInstanceState);
    }
}
