package kr.matuim.app;

import android.content.Context;
import android.content.Intent;
import android.provider.Settings;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;
import org.json.JSONException;

// 웹앱(js/sms.js) ↔ 결제 알림 받기 (2026-11)
//   status()       : {platform:"android", enabled: 알림 접근이 켜져 있는지}
//   openSettings() : 안드로이드 설정의 "알림 접근" 화면 열기 (켜는 건 사용자가 직접)
//   drain()        : PayNotiService가 모아 둔 결제 알림 [{text, at, pkg}]을 꺼내고 비우기
//   "payNoti" 이벤트: 앱이 열려 있는 동안 새 결제 알림이 오면 웹에 알려요 (웹은 drain()을 다시 불러요)
// 아이폰은 같은 이름(PayNoti)의 플러그인이 SceneDelegate.swift에 있어요 (단축어가 연 matuim://sms 주소를 받아요)
@CapacitorPlugin(name = "PayNoti")
public class PayNotiPlugin extends Plugin {
    private static PayNotiPlugin instance;

    @Override
    public void load() {
        instance = this;
    }

    static void ping() {
        PayNotiPlugin p = instance;
        if (p != null) p.notifyListeners("payNoti", new JSObject());
    }

    @PluginMethod
    public void status(PluginCall call) {
        JSObject r = new JSObject();
        r.put("platform", "android");
        r.put("enabled", isEnabled(getContext()));
        call.resolve(r);
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        Intent i = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
        call.resolve();
    }

    @PluginMethod
    public void drain(PluginCall call) {
        JSONArray arr = PayNotiService.drain(getContext());
        JSObject r = new JSObject();
        try {
            r.put("items", new JSArray(arr.toString()));
        } catch (JSONException e) {
            r.put("items", new JSArray());
        }
        call.resolve(r);
    }

    static boolean isEnabled(Context ctx) {
        return NotificationManagerCompat.getEnabledListenerPackages(ctx).contains(ctx.getPackageName());
    }
}
