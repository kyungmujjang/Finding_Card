package kr.matuim.app;

import android.app.Notification;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.os.Parcelable;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

// 📲 결제 알림 읽기 (2026-11)
//   사용자가 안드로이드 설정에서 "알림 접근"을 켜 주면, 폰에 뜨는 알림을 시스템이 이 서비스에 알려줘요.
//   여기서는 "카드사 이름 + 승인/결제/사용 + ○○원"이 함께 들어 있는 알림만 골라 이 폰 안(SharedPreferences)에 잠깐 모아 둬요.
//   나머지 알림(카톡·뉴스 등)은 읽자마자 버리고 어디에도 남기지 않아요. 서버로 보내는 것도 없어요.
//
//   카드사 앱 알림뿐 아니라 문자 앱 알림, 카카오톡 알림톡(예: [하나카드] 체크카드 승인 안내)도 똑같이 받아요.
//   단, 카카오톡 설정에서 "알림에 메시지 미리보기"를 끄면 알림에 내용이 없어서 못 읽어요.
//
//   왜 카드사 앱 패키지 이름이 아니라 글자로 거르나요?
//     - 카드사 앱(SOL페이·하나Pay·KB Pay·페이북 등)은 이름·패키지가 자주 바뀌고, 사람마다 쓰는 앱이 달라요.
//     - 카드사 "문자"도 문자 앱의 알림에 내용이 그대로 들어 있어서, 문자 읽기 권한(READ_SMS) 없이 받을 수 있어요.
//       (READ_SMS는 Google Play가 기본 문자 앱 등에만 허락해요)
//   정확히 읽는 건 웹앱 js/sms.js smsParse가 해요. 여기는 "결제 알림 같다"만 판단해요.
//
//   모아 둔 것은 앱을 열 때 PayNotiPlugin.drain()이 꺼내 가고 지워요. 앱을 오래 안 열면 오래된 것부터 버려요(MAX).
public class PayNotiService extends NotificationListenerService {
    static final String PREFS = "matuim_paynoti";
    static final String KEY = "queue";
    static final int MAX = 200;

    // 카드사 이름 (IBK 나라사랑은 BC카드 망이라 "BC"로 올 수도 있어요). js/sms.js SMS_ISSUERS·SMS_BC와 같게.
    //   "하나"·"기업"·"국민"은 평소 말에도 많이 나와서("하나 사는데 3만원 결제했어") 카드 낱말이 붙었을 때만 봐요 (2026-11 점검).
    //   예전엔 "하나"만 봐서 카톡 대화가 결제 알림으로 모였어요. "BC"도 다른 영어 낱말 속(ABC)은 빼요
    static final Pattern CARD = Pattern.compile(
        "신한|하나\\s?(카드|체크|신용|\\(|\\d|Pay|페이|머니)|KB|국민\\s?(카드|체크|신용|\\()|IBK|기업\\s?(은행|카드|체크|신용|\\()|(?<![A-Za-z])BC(?![A-Za-z])|비씨",
        Pattern.CASE_INSENSITIVE);
    static final Pattern PAY = Pattern.compile("승인|결제|사용|일시불");
    static final Pattern WON = Pattern.compile("[0-9][0-9,]*\\s*원");
    // 결제가 아닌 안내 (청구·결제 예정·명세서·광고) — js/sms.js SMS_NOT_PAY와 같게
    static final Pattern NOT_PAY = Pattern.compile("결제\\s*예정|결제일|청구\\s*(금액|예정|서)|명세서|이용대금|출금\\s*예정|광고|이벤트|혜택\\s*안내");

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        try {
            if (sbn == null || getPackageName().equals(sbn.getPackageName())) return;
            Notification n = sbn.getNotification();
            if (n == null || n.extras == null) return;
            String text = textOf(n.extras);
            if (text.isEmpty()) return;
            if (!(CARD.matcher(text).find() && PAY.matcher(text).find() && WON.matcher(text).find())) return;
            if (NOT_PAY.matcher(text).find()) return;
            add(this, sbn.getPackageName(), text, sbn.getPostTime());
            PayNotiPlugin.ping();   // 앱이 열려 있으면 바로 가져가게 알려요
        } catch (Exception e) {
            // 알림 하나를 못 읽어도 앱이 멈추면 안 돼요
        }
    }

    // 알림의 제목·본문·긴 본문·여러 줄(문자 앱 묶음 알림)을 한 글로 이어요. 같은 글은 한 번만
    static String textOf(Bundle ex) {
        StringBuilder sb = new StringBuilder();
        String[] keys = {Notification.EXTRA_TITLE, Notification.EXTRA_BIG_TEXT, Notification.EXTRA_TEXT};
        for (String k : keys) {
            CharSequence cs = ex.getCharSequence(k);
            appendOnce(sb, cs);
        }
        CharSequence[] lines = ex.getCharSequenceArray(Notification.EXTRA_TEXT_LINES);
        if (lines != null) for (CharSequence cs : lines) appendOnce(sb, cs);
        // 카카오톡 알림톡처럼 "대화 모양"(MessagingStyle) 알림은 본문이 메시지 목록에 따로 들어 있어요
        //   (하나카드 체크카드 승인 알림톡, 2026-11-06). 메시지마다 "text"를 꺼내 이어요
        Parcelable[] msgs = ex.getParcelableArray(Notification.EXTRA_MESSAGES);
        if (msgs != null) for (Parcelable m : msgs) {
            if (m instanceof Bundle) appendOnce(sb, ((Bundle) m).getCharSequence("text"));
        }
        return sb.toString().trim();
    }

    static void appendOnce(StringBuilder sb, CharSequence cs) {
        if (cs == null) return;
        String s = cs.toString().trim();
        if (s.isEmpty() || sb.indexOf(s) >= 0) return;
        if (sb.length() > 0) sb.append('\n');
        sb.append(s);
    }

    // 같은 알림이 고쳐져서 다시 오면(진행 표시 등) 같은 글이라 한 번만 넣어요
    static synchronized void add(Context ctx, String pkg, String text, long at) {
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        JSONArray arr = read(p);
        for (int i = 0; i < arr.length(); i++) {
            JSONObject o = arr.optJSONObject(i);
            if (o != null && text.equals(o.optString("text"))) return;
        }
        try {
            JSONObject o = new JSONObject();
            o.put("text", text);
            o.put("at", at);
            o.put("pkg", pkg);
            arr.put(o);
        } catch (JSONException e) {
            return;
        }
        JSONArray out = new JSONArray();
        for (int i = Math.max(0, arr.length() - MAX); i < arr.length(); i++) out.put(arr.opt(i));
        p.edit().putString(KEY, out.toString()).apply();
    }

    // 모아 둔 것을 꺼내고 비워요 (PayNotiPlugin.drain)
    static synchronized JSONArray drain(Context ctx) {
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        JSONArray arr = read(p);
        p.edit().remove(KEY).apply();
        return arr;
    }

    static JSONArray read(SharedPreferences p) {
        try {
            return new JSONArray(p.getString(KEY, "[]"));
        } catch (JSONException e) {
            return new JSONArray();
        }
    }
}
