package kr.matuim.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;
import java.util.Calendar;
import org.json.JSONArray;
import org.json.JSONObject;

/*
 * 맞후임 D-day 위젯 (안드로이드 바탕화면, 2×2)
 *
 *   ┌──────────────┐
 *   │ 민수 · 상병    │  ← 이름 · 지금 계급 (입대 전이면 "입대까지")
 *   │ D-123         │  ← 전역까지 남은 날
 *   │ 67.2% · 28.5.10 │  ← 복무율 · 전역일
 *   │ 🏖️ 휴가 D-7     │  ← 앞으로 나갈 휴가가 있으면
 *   └──────────────┘
 *
 * 데이터는 앱(js/widget.js)이 WidgetBridgePlugin으로 넘긴 날짜뿐이에요. D-day는 여기서 오늘 날짜로 직접 세요.
 * 그래서 앱을 며칠 안 열어도 숫자가 맞아요. 자정이 지나면 바뀌게 매일 0시 1분쯤 다시 그려요 (AlarmManager, 정확하지 않아도 되는 알람).
 * 계산 규칙은 앱(service.js svcInfoOf)과 같아요: 남은 날 = 전역일 − 오늘, 복무율 = (오늘 − 입대일 + 1) / (전역일 − 입대일 + 1)
 * 위젯을 누르면 앱이 열려요.
 */
public class DdayWidget extends AppWidgetProvider {
    static final String PREFS = "matuim_widget";
    static final String KEY = "data";
    private static final long DAY = 24L * 60 * 60 * 1000;

    @Override
    public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
        for (int id : ids) mgr.updateAppWidget(id, views(ctx));
        scheduleMidnight(ctx);
    }

    // 앱이 데이터를 넘겼을 때: 놓여 있는 위젯을 모두 다시 그려요
    static void refreshAll(Context ctx) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
        int[] ids = mgr.getAppWidgetIds(new ComponentName(ctx, DdayWidget.class));
        for (int id : ids) mgr.updateAppWidget(id, views(ctx));
        if (ids.length > 0) scheduleMidnight(ctx);
    }

    // "2027-02-01" → 그날 낮 12시 (앱과 같이 낮으로 잡아서 시간대·서머타임 때문에 하루 밀리지 않게)
    static long day(String s) {
        Calendar c = Calendar.getInstance();
        c.clear();
        c.set(Integer.parseInt(s.substring(0, 4)), Integer.parseInt(s.substring(5, 7)) - 1, Integer.parseInt(s.substring(8, 10)), 12, 0, 0);
        return c.getTimeInMillis();
    }
    private static long today() {
        Calendar c = Calendar.getInstance();
        c.set(Calendar.HOUR_OF_DAY, 12); c.set(Calendar.MINUTE, 0); c.set(Calendar.SECOND, 0); c.set(Calendar.MILLISECOND, 0);
        return c.getTimeInMillis();
    }
    private static long days(long a, long b) { return Math.round((b - a) / (double) DAY); }
    private static String dd(long n) { return n == 0 ? "D-DAY" : n > 0 ? "D-" + n : "D+" + (-n); }
    private static String ymd(String s) {   // "2028-05-10" → "28.5.10"
        return s.substring(2, 4) + "." + Integer.parseInt(s.substring(5, 7)) + "." + Integer.parseInt(s.substring(8, 10));
    }

    // 위젯에 쓸 글 4줄 {이름·계급, D-day, 복무율·전역일, 휴가} 만들기. 화면 없이 계산만 해요 (그래서 따로 시험해 볼 수 있어요)
    //   raw: 앱이 넘긴 JSON 글, t: 오늘 낮 12시(ms)
    static String[] texts(String raw, long t) {
        String title = "맞후임", big = "–", sub = "앱에서 입대일을 넣어 주십시오", leave = "";
        try {
            if (raw != null && !raw.equals("null")) {
                JSONObject o = new JSONObject(raw);
                String start = o.getString("start"), end = o.getString("end"), endWord = o.optString("endWord", "전역");
                String nick = o.optString("nick", "");
                long s = day(start), e = day(end);
                if (t < s) {                       // 입대 전
                    title = (nick.isEmpty() ? "" : nick + " · ") + "입대까지";
                    big = dd(days(t, s));
                    sub = endWord + " " + ymd(end);
                } else if (t > e) {                // 전역 뒤
                    title = (nick.isEmpty() ? "" : nick + " · ") + endWord;
                    big = dd(days(t, e));
                    sub = "고생 많으셨습니다";
                } else {
                    String rank = o.optString("base", "이병");
                    JSONArray ps = o.optJSONArray("promos");
                    if (ps != null) for (int i = 0; i < ps.length(); i++) {
                        JSONArray p = ps.getJSONArray(i);
                        if (day(p.getString(1)) <= t) rank = p.getString(0);
                    }
                    double pct = Math.min(100, (days(s, t) + 1) * 100.0 / (days(s, e) + 1));
                    title = (nick.isEmpty() ? "" : nick + " · ") + rank;
                    big = dd(days(t, e));
                    sub = String.format(java.util.Locale.KOREA, "%.1f%% · %s %s", pct, ymd(end), endWord);
                }
                // 앞으로 나갈 휴가 중 가장 가까운 것 (오늘이 휴가 첫날이면 "휴가 D-DAY")
                JSONArray ls = o.optJSONArray("leaves");
                if (ls != null) for (int i = 0; i < ls.length(); i++) {
                    long l = day(ls.getString(i));
                    if (l >= t) { leave = "🏖️ 휴가 " + dd(days(t, l)); break; }
                }
            }
        } catch (Exception ignored) {
            // 데이터가 깨졌으면 처음 상태로 보여줘요 (앱을 열면 다시 넘어와요)
            title = "맞후임"; big = "–"; sub = "앱에서 입대일을 넣어 주십시오"; leave = "";
        }
        return new String[]{title, big, sub, leave};
    }

    static RemoteViews views(Context ctx) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_dday);
        String[] w = texts(ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, "null"), today());
        v.setTextViewText(R.id.w_title, w[0]);
        v.setTextViewText(R.id.w_big, w[1]);
        v.setTextViewText(R.id.w_sub, w[2]);
        v.setTextViewText(R.id.w_leave, w[3]);
        // 누르면 앱 열기
        Intent open = new Intent(ctx, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        v.setOnClickPendingIntent(R.id.w_root, PendingIntent.getActivity(ctx, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        return v;
    }

    // 다음 자정(0시 1분)에 위젯 다시 그리기. 정확한 알람 권한이 필요 없는 보통 알람이라 몇 분 늦을 수 있어요
    static void scheduleMidnight(Context ctx) {
        Calendar c = Calendar.getInstance();
        c.add(Calendar.DAY_OF_YEAR, 1);
        c.set(Calendar.HOUR_OF_DAY, 0); c.set(Calendar.MINUTE, 1); c.set(Calendar.SECOND, 0); c.set(Calendar.MILLISECOND, 0);
        Intent i = new Intent(ctx, DdayWidget.class);
        i.setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE);
        i.putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, AppWidgetManager.getInstance(ctx).getAppWidgetIds(new ComponentName(ctx, DdayWidget.class)));
        PendingIntent pi = PendingIntent.getBroadcast(ctx, 1, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am != null) am.set(AlarmManager.RTC, c.getTimeInMillis(), pi);
    }
}
