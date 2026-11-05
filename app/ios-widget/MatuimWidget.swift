// 맞후임 D-day 위젯 (iOS 바탕화면·잠금화면, WidgetKit + SwiftUI)
//
// Xcode에서 "Widget Extension" 타깃(이름: MatuimWidget)을 만든 뒤, 만들어진 Swift 파일 내용을 이 파일로 바꿔요 (app/README.md).
//
// 데이터: 앱(js/widget.js → SceneDelegate.swift WidgetBridgePlugin)이 App Group 저장소에 넣어 둔 날짜뿐이에요.
//   {"start":"2026-11-11","end":"2028-05-10","endWord":"전역","base":"이병","nick":"민수",
//    "promos":[["일병","2027-02-01"],…],"leaves":["2027-02-15",…]}
// D-day는 여기서 오늘 날짜로 직접 세요(앱과 같은 규칙: 남은 날 = 전역일 − 오늘, 복무율 = (오늘 − 입대일 + 1) / (전역일 − 입대일 + 1)).
// 그래서 앱을 며칠 안 열어도 맞고, 자정마다 다음 날 숫자로 바뀌게 타임라인을 미리 만들어 둬요.

import WidgetKit
import SwiftUI

private let APP_GROUP = "group.kr.matuim.app"   // SceneDelegate.swift의 WIDGET_APP_GROUP과 같아야 해요

struct DdayData: Decodable {
    let start: String
    let end: String
    let endWord: String?
    let base: String?
    let nick: String?
    let promos: [[String]]?
    let leaves: [String]?
}

struct DdayEntry: TimelineEntry {
    let date: Date
    let title: String
    let big: String
    let sub: String
    let leave: String
    let pct: Double
}

// "2027-02-01" → 그날 낮 12시 (앱과 같이 낮으로 잡아서 하루 밀리지 않게)
private func day(_ s: String) -> Date? {
    let p = s.split(separator: "-").compactMap { Int($0) }
    guard p.count == 3 else { return nil }
    return Calendar.current.date(from: DateComponents(year: p[0], month: p[1], day: p[2], hour: 12))
}
private func noon(_ d: Date) -> Date { Calendar.current.date(bySettingHour: 12, minute: 0, second: 0, of: d) ?? d }
private func days(_ a: Date, _ b: Date) -> Int { Int(((b.timeIntervalSince(a)) / 86400).rounded()) }
private func dd(_ n: Int) -> String { n == 0 ? "D-DAY" : n > 0 ? "D-\(n)" : "D+\(-n)" }
private func ymd(_ s: String) -> String {
    let p = s.split(separator: "-")
    guard p.count == 3 else { return s }
    return "\(p[0].suffix(2)).\(Int(p[1]) ?? 0).\(Int(p[2]) ?? 0)"
}

func makeEntry(_ date: Date) -> DdayEntry {
    let empty = DdayEntry(date: date, title: "맞후임", big: "–", sub: "앱에서 입대일을 넣어 주십시오", leave: "", pct: 0)
    guard let raw = UserDefaults(suiteName: APP_GROUP)?.string(forKey: "data"), raw != "null",
          let json = raw.data(using: .utf8),
          let o = try? JSONDecoder().decode(DdayData.self, from: json),
          let s = day(o.start), let e = day(o.end) else { return empty }
    let t = noon(date), endWord = o.endWord ?? "전역"
    let who = (o.nick ?? "").isEmpty ? "" : "\(o.nick!) · "
    var leave = ""
    if let next = (o.leaves ?? []).compactMap({ day($0) }).filter({ $0 >= t }).min() { leave = "🏖️ 휴가 \(dd(days(t, next)))" }
    if t < s {
        return DdayEntry(date: date, title: who + "입대까지", big: dd(days(t, s)), sub: "\(endWord) \(ymd(o.end))", leave: leave, pct: 0)
    }
    if t > e {
        return DdayEntry(date: date, title: who + endWord, big: dd(days(t, e)), sub: "고생 많으셨습니다", leave: "", pct: 100)
    }
    var rank = o.base ?? "이병"
    for p in o.promos ?? [] where p.count == 2 { if let pd = day(p[1]), pd <= t { rank = p[0] } }
    let pct = min(100, Double(days(s, t) + 1) * 100 / Double(days(s, e) + 1))
    return DdayEntry(date: date, title: who + rank, big: dd(days(t, e)),
                     sub: String(format: "%.1f%% · %@ %@", pct, ymd(o.end), endWord), leave: leave, pct: pct)
}

struct Provider: TimelineProvider {
    func placeholder(in context: Context) -> DdayEntry {
        DdayEntry(date: Date(), title: "민수 · 상병", big: "D-123", sub: "67.2% · 28.5.10 전역", leave: "🏖️ 휴가 D-7", pct: 67.2)
    }
    func getSnapshot(in context: Context, completion: @escaping (DdayEntry) -> Void) {
        completion(context.isPreview ? placeholder(in: context) : makeEntry(Date()))
    }
    // 오늘 + 앞으로 7일의 자정마다 한 칸씩 만들어 두고, 다 쓰면 다시 만들어요
    func getTimeline(in context: Context, completion: @escaping (Timeline<DdayEntry>) -> Void) {
        let cal = Calendar.current
        var entries = [makeEntry(Date())]
        var mid = cal.startOfDay(for: Date())
        for _ in 0..<7 {
            mid = cal.date(byAdding: .day, value: 1, to: mid)!
            entries.append(makeEntry(mid.addingTimeInterval(60)))
        }
        completion(Timeline(entries: entries, policy: .atEnd))
    }
}

// 색은 웹앱과 같아요: 국방색 #34411F, 모래색 #E9DFC0
private let mil2 = Color(red: 0x34/255, green: 0x41/255, blue: 0x1F/255)
private let sand = Color(red: 0xE9/255, green: 0xDF/255, blue: 0xC0/255)

struct MatuimWidgetView: View {
    var entry: DdayEntry
    @Environment(\.widgetFamily) var family

    var body: some View {
        Group {
            if family == .accessoryRectangular {        // 잠금화면 (작은 흑백)
                VStack(alignment: .leading, spacing: 1) {
                    Text(entry.title).font(.caption2).lineLimit(1)
                    Text(entry.big).font(.headline).bold()
                    if !entry.leave.isEmpty { Text(entry.leave).font(.caption2).lineLimit(1) }
                }
            } else {
                VStack(alignment: .leading, spacing: 4) {
                    Text(entry.title).font(.caption).foregroundColor(sand).lineLimit(1)
                    Text(entry.big).font(.system(size: 34, weight: .heavy)).foregroundColor(.white).minimumScaleFactor(0.6).lineLimit(1)
                    ProgressView(value: entry.pct, total: 100).tint(sand)
                    Text(entry.sub).font(.caption2).foregroundColor(sand).lineLimit(2)
                    if !entry.leave.isEmpty { Text(entry.leave).font(.caption2).foregroundColor(.white).lineLimit(1) }
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
            }
        }
        .containerBackground(for: .widget) { family == .accessoryRectangular ? Color.clear : mil2 }
    }
}

@main
struct MatuimWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "MatuimWidget", provider: Provider()) { entry in
            MatuimWidgetView(entry: entry)
        }
        .configurationDisplayName("맞후임 D-day")
        .description("전역까지 남은 날·계급·다음 휴가")
        .supportedFamilies([.systemSmall, .accessoryRectangular])
    }
}
