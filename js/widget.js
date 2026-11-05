/* =====================================================================
 * 맞후임 — 바탕화면 위젯에 보낼 데이터 (widget.js, 2026-11)
 * ---------------------------------------------------------------------
 * 위젯(앱으로 감쌌을 때만, app/ 폴더)은 앱 화면과 따로 돌아서 localStorage를 못 읽어요.
 * 그래서 앱을 열 때·값이 바뀔 때 필요한 것만 묶어서 네이티브 쪽(WidgetBridge 플러그인)에 넘겨요.
 *   안드로이드: SharedPreferences "matuim_widget" → DdayWidget (app/android/.../DdayWidget.java)
 *   iOS: App Group UserDefaults → MatuimWidget (app/ios-widget/MatuimWidget.swift)
 *
 * 넘기는 건 "날짜"만이에요 (D-day 숫자가 아니라). 위젯이 매일 오늘 날짜로 직접 계산해서,
 * 앱을 며칠 안 열어도 D-day·계급·휴가 D-day가 맞게 바뀌어요.
 *   {v:1, nick, start, end, endWord:"전역"|"소집해제", base:"이병"|"사회복무요원", promos:[["일병","2027-02-01"],…], leaves:["2027-02-15",…]}
 *   - leaves: 앞으로 나갈 휴가의 첫날(최대 10개, 외출 빼고). 위젯은 오늘 이후 가장 가까운 것만 써요
 * 입대일이 없으면 null을 넘겨요 (위젯은 "앱에서 입대일을 넣어 주세요"를 보여줘요).
 * 이 정보도 폰 안에서만 오가요 (서버로 안 보내요).
 * 웹(브라우저)에서는 아무것도 안 해요.
 * ===================================================================== */

let widgetLast = null;   // 마지막으로 넘긴 내용 (같으면 다시 안 보내요)

// 순수 함수 (tests/check_service.js가 확인해요): 오늘 d 기준으로 위젯 데이터 만들기
function widgetPayload(sv, nick, trips, d){
  const info=svcInfoOf(sv, d); if(!info) return null;
  const today_=iso(d);
  return {
    v:1, nick:String(nick||"").trim(), start:iso(info.start), end:iso(info.end), endWord:info.br.end,
    base: info.br.ranks ? "이병" : info.br.label,
    promos: info.promos.map(p=>[p.rank, iso(p.date)]),
    leaves: (trips||[]).map(t=>t.from).filter(f=>f>=today_).sort().slice(0,10),
  };
}

function widgetSync(){
  if(typeof isNativeApp!=="function" || !isNativeApp()) return;
  const P=window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.WidgetBridge;
  if(!P || typeof P.update!=="function") return;   // 위젯을 아직 안 붙인 앱 버전
  let data=null;
  try{ data=widgetPayload(svcState(), S.nick, typeof leaveTrips==="function" ? leaveTrips() : [], today()); }catch(e){ return; }
  const json=JSON.stringify(data);
  if(json===widgetLast) return;
  widgetLast=json;
  P.update({data:json}).catch(()=>{ widgetLast=null; });   // 실패하면 다음에 다시 보내요
}
