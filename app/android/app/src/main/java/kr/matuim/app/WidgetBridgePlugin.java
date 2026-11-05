package kr.matuim.app;

import android.content.Context;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

// 웹앱(js/widget.js widgetSync) → 위젯으로 날짜 넘기기
//   웹에서 WidgetBridge.update({data:"{...}"})를 부르면, 받은 글(JSON)을 SharedPreferences에 저장하고 위젯을 다시 그려요.
//   저장하는 건 입대일·전역일·진급일·휴가 첫날·부를 이름뿐이고, 폰 밖으로 안 나가요.
@CapacitorPlugin(name = "WidgetBridge")
public class WidgetBridgePlugin extends Plugin {
    @PluginMethod
    public void update(PluginCall call) {
        String data = call.getString("data", "null");
        Context ctx = getContext();
        ctx.getSharedPreferences(DdayWidget.PREFS, Context.MODE_PRIVATE).edit().putString(DdayWidget.KEY, data).apply();
        DdayWidget.refreshAll(ctx);
        call.resolve();
    }
}
