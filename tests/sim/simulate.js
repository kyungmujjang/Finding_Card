// 가상 사용자 시뮬레이터 — 회귀모형을 넣기 전에 "넣으면 나아질 여지가 얼마나 있는지"를 먼저 재 봐요.
// 실행: node tests/sim/simulate.js [--users 5] [--months 4] [--seed 1] [--persona soldier] [--dump]
//        [--record 1] [--confirm 1]  ← 모든 유형의 기록 비율·지난달 실적 확인 비율을 이 값으로 바꿔서 실험
//        [--obey]  ← 사용자가 항상 1위 추천을 따라요. "추천 자체가 맞았는지"(따랐을 때 실제로 더 받는지)를 볼 때 써요
//
// 무엇을 하나요
//   1. 가상 사용자(tests/sim/personas.json)가 몇 달 동안 결제해요. 언제·어디서·얼마 쓸지는 정해 둔 확률로 뽑아요.
//   2. 결제마다 앱 추천(recommend)을 그대로 돌리고, 사용자는 "진짜 선호(prefs)"대로 카드를 골라요 (조건부 로짓).
//      → 진짜 선호는 회귀모형이 나중에 기록에서 찾아내야 하는 값이에요.
//   3. 사용자는 결제를 다 기록하지 않아요 (record_rate). 앱은 기록된 것만 알아요.
//      실제로 받은 혜택은 "기록 안 한 결제까지 모두" 넣고 날짜 순서로 다시 계산해서 구해요 (recalcAll).
//   4. 같은 결제·같은 무작위 값으로 추천 기준만 바꿔서 비교해요:
//      체감 가치 + 내 기록 조정(model.js, 지금 앱 기본값) / 체감 가치만(조정 끔) / 금액만
//   5. 지금 손으로 만든 근사가 얼마나 맞는지 진단해요 (회귀모형이 고칠 곳):
//      ③ 다음 달 가치: "이 결제로 실적 구간을 넘는다"는 예측이 월말에 실제로 맞았는지
//      ② 기회비용 수요: 월 중간에 예상한 "남은 기간 그 혜택 결제 건수"가 실제와 얼마나 다른지
//   --dump 를 붙이면 기록(선택지 전체 rec.alts 포함)과 진짜 선호를 build/sim/에 저장해요 → 회귀모형 개발·검증용
//
// 숫자는 실제 통계가 아니라 시뮬레이션용 가정이에요. "지금 방식 대비 얼마나 나아질 수 있나"를 보는 도구예요.
// 브라우저 없이 돌리려고 화면(DOM)·저장소는 빈 흉내만 내요 (tests/run_cases.js와 같은 방식).

const fs = require("fs"), path = require("path"), vm = require("vm");
const ROOT = path.join(__dirname, "..", "..");

// ---------- 실행 옵션 ----------
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i < 0 ? d : (process.argv[i + 1] && !process.argv[i + 1].startsWith("--") ? process.argv[i + 1] : true); };
const OPT = { users: +arg("users", 5), months: +arg("months", 4), seed: +arg("seed", 1), persona: arg("persona", ""), dump: !!arg("dump", false),
              start: arg("start", "2026-03-01"), record: arg("record", null), confirm: arg("confirm", null), obey: !!arg("obey", false) };

// ---------- 앱 계산 코드 불러오기 ----------
function loadApp() {
  const store = {};
  const fakeEl = new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => "" : fakeEl, apply: () => fakeEl, set: () => true });
  const ctx = { console, Date, Math, JSON, Intl, structuredClone, setTimeout: () => 0, clearTimeout: () => {},
    localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
    document: fakeEl, window: {}, navigator: { userAgent: "node" }, location: { search: "", hash: "" } };
  ctx.window = ctx; vm.createContext(ctx);
  for (const f of ["data", "util", "state", "parse", "calc", "score", "model", "legal", "survey", "recommend", "alerts"]) {
    const src = fs.readFileSync(path.join(ROOT, "js", f + ".js"), "utf8").replace(/^(const|let) /gm, "var ");
    vm.runInContext(src, ctx, { filename: f + ".js" });
  }
  return ctx;
}
const app = loadApp();

// 카드 id(data/cards 파일 이름) → 카드 이름
const ID2NAME = {};
(function walk(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) {
  const p = path.join(d, f.name); if (f.isDirectory()) walk(p);
  else if (f.name.endsWith(".json")) { const c = JSON.parse(fs.readFileSync(p, "utf8")); ID2NAME[c.id] = c.name; } } })(path.join(ROOT, "data", "cards"));

// ---------- 무작위 수 (시드를 정하면 매번 같은 결과) ----------
function rngOf(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// 문자열 → 시드 (결제 번호·카드 이름마다 따로, 그래서 추천 기준을 바꿔도 같은 무작위 값을 써요)
function hashSeed(...xs) { let h = 2166136261; for (const ch of xs.join("|")) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
const normal = r => Math.sqrt(-2 * Math.log(r() || 1e-12)) * Math.cos(2 * Math.PI * r());
const poisson = (r, lam) => { const L = Math.exp(-lam); let k = 0, p = 1; do { k++; p *= r(); } while (p > L); return k - 1; };
const gumbel = r => -Math.log(-Math.log(r() || 1e-12));

// ---------- 날짜 ----------
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const D = s => new Date(s + "T12:00:00");
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const monthOf = s => s.slice(0, 7);

// ---------- 1. 결제 흐름 만들기 ----------
// 하루마다 분류별로 포아송 횟수, 금액은 로그정규. 고정 지출(monthly)은 매달 같은 날.
function genStream(persona, seed) {
  const r = rngOf(seed), start = D(OPT.start), end = new Date(start.getFullYear(), start.getMonth() + OPT.months, 1);
  const out = [];
  for (let d = new Date(start); d < end; d = addDays(d, 1)) {
    for (const s of persona.spend) {
      if (s.monthly) { if (d.getDate() === s.monthly.day) out.push({ date: iso(d), place: s.places[0], amount: s.monthly.amount }); continue; }
      let lam = s.per_week / 7 * (s.wk ? s.wk[d.getDay()] : 1);
      // 급여일(군 급여 10일, 그 밖 25일로 가정) 다음 3일은 더 많이 써요
      const pay = persona.salary ? 10 : 25, dd = d.getDate();
      if (s.payday && dd >= pay && dd < pay + 3) lam *= s.payday;
      for (let k = poisson(r, lam); k > 0; k--) {
        const amt = Math.max(1000, Math.round(s.amt[0] * Math.exp(s.amt[1] * normal(r)) / 100) * 100);
        out.push({ date: iso(d), place: s.places[Math.floor(r() * s.places.length)], amount: amt });
      }
    }
  }
  return out;
}

// ---------- 2. 사용자의 진짜 선호로 계산한 체감 가치 ----------
// 혜택 하나 = 금액 × 받는 형태 가치 × (확인 필요면 check) × 수고 배수
function trueEff(prefs, b, value) {
  return value * (prefs.form[app.formOf(b)] ?? 1) * (b.check ? prefs.check : 1) * (prefs.effort[app.prepOf(b)] ?? 1);
}

// 앱 상태 새로 만들기 (가상 사용자 한 명의 기기)
// trial: 예측으로 1위를 바꿀 수 있게 켠 경우 (앱 기본은 관찰 모드라 1위를 안 바꿔요, model.js MODEL.canChangeTop)
const POLICIES = { trial: { scoreMode: "value", useModel: true, canChangeTop: true, label: "예측으로 1위 변경  " },
                   model: { scoreMode: "value", useModel: true, label: "체감+예측 관찰(지금)" },
                   nofill: { scoreMode: "value", useModel: true, perfFill: false, label: "실적 채우기 끔     " },
                   value: { scoreMode: "value", useModel: false, label: "체감 가치만     " },
                   amount: { scoreMode: "amount", useModel: false, label: "금액만          " } };
function freshState(persona, mode) {
  const names = persona.cards.map(id => ID2NAME[id]);
  const last = {}, lastSrc = {}; names.forEach(n => { last[n] = persona.start_last; lastSrc[n] = "user"; });
  return { ...structuredClone(app.DEFAULT), myCards: names, salary: persona.salary || "", ibkSoldier: true, payApps: {}, packs: {},
    usage: [], last, lastSrc, base: {}, baseMonth: monthOf(OPT.start), scoreMode: POLICIES[mode].scoreMode, useModel: POLICIES[mode].useModel,
    testDate: OPT.start, lastByMonth: {} };
}

// 카드별 그 달 실적 (실적 제외 분류는 빼요). 진짜 기록(모든 결제)으로 계산.
function spendOf(ledger, card, month) {
  return ledger.filter(u => u.card === card && u.date.startsWith(month) && !app.perfExcluded(card, u.cat, u.place)).reduce((t, u) => t + u.amount, 0);
}

// ---------- 3. 한 사용자 × 한 추천 기준 ----------
function runUser(persona, stream, mode, userSeed, diag) {
  const names = persona.cards.map(id => ID2NAME[id]);
  const st = freshState(persona, mode); app.S = st; app.MODEL.canChangeTop = !!POLICIES[mode].canChangeTop;
  app.SCORE.perfFill = POLICIES[mode].perfFill !== false;   // 혜택별 실적 조건 채우기 (score.js perfFill)
  const ledger = [];      // 진짜 결제 전부 (앱은 모름)
  let follow = 0, n = 0, curMonth = null, idx = 0;
  // 잘못된 추천 지표: lessNow = 1위가 "지금 받는 금액"이 가장 큰 카드가 아님, lessNowWon = 그때 덜 받는 금액 합
  //                  changed = 내 기록 조정이 1위를 바꿈, changedWon = 그때 원래 1위보다 지금 덜 받는 금액 합, guarded = 안전장치가 막음
  let lessNow = 0, lessNowWon = 0, changed = 0, changedWon = 0, guarded = 0;
  // fillTop = 1위가 "실적 채우기" 가치를 받은 결제, fillLess = 그중 지금 덜 받는 카드가 1위가 된 결제(그때 덜 받은 금액 fillLessWon)
  let fillTop = 0, fillLess = 0, fillLessWon = 0;
  const pivotal = [];     // 진단 ③용: 결제마다 카드별 "구간을 넘긴다" 예측
  const demand = [];      // 진단 ②용: 월 중간 예측 vs 실제
  let demandDone = {};
  for (const t of stream) {
    idx++;
    // 달이 바뀌면 앱의 "지난달 실적"을 정해요: confirm_last 확률로 카드사 앱 보고 정확히, 아니면 기록 합계(덜 잡혀요)
    if (monthOf(t.date) !== curMonth) {
      const prev = curMonth; curMonth = monthOf(t.date);
      if (prev) {
        const r = rngOf(hashSeed(userSeed, "last", curMonth));
        for (const c of names) {
          const exact = r() < persona.behavior.confirm_last;
          st.last[c] = exact ? spendOf(ledger, c, prev) : st.usage.filter(u => u.card === c && u.date.startsWith(prev) && u.counts !== false).reduce((s, u) => s + u.amount, 0);
          st.lastSrc[c] = exact ? "user" : "record";
          st.lastByMonth[curMonth] = { ...(st.lastByMonth[curMonth] || {}), [c]: st.last[c] };
        }
      }
    }
    st.testDate = t.date;
    const res = app.recommend(`${t.place} ${t.amount}원`);
    if (!res.rank || !res.rank.length) continue;
    n++;
    const maxNow = Math.max(...res.rank.map(r => r.total));
    if (res.rank[0].total < maxNow) { lessNow++; lessNowWon += maxNow - res.rank[0].total; }
    if (res.modelChanged) { changed++; changedWon += Math.max(0, res.modelChanged.fromTotal - res.rank[0].total); }
    if (res.modelGuard) guarded++;
    if (res.rank[0].sc && res.rank[0].sc.fill) { fillTop++; if (res.rank[0].total < maxNow) { fillLess++; fillLessWon += maxNow - res.rank[0].total; } }
    // 진단 ②: 그 달 15일 이후 첫 결제 때, 횟수 제한(월) 혜택마다 "남은 기간 예상 건수"를 적어 둬요
    if (diag && D(t.date).getDate() >= 15 && !demandDone[curMonth]) {
      demandDone[curMonth] = true;
      for (const b of app.DATA.benefits.filter(b => names.includes(b.card) && b.mon_cnt && b.mon_cnt < 9999 && app.packOK(b))) {
        const dm = app.demandOf(b, D(t.date));
        const left = app.periodLeft("month", D(t.date));
        demand.push({ b, from: t.date, month: curMonth, est: dm.perMonth * left, estNow: dm.n / 2 * left, n: dm.n });
      }
    }
    // 사용자의 선택: 진짜 체감 가치 / noise + follow(1위면) + 굼벨 오차 → 가장 큰 카드
    const U = res.rank.map((r, j) => {
      const eff = r.combo.reduce((s, x) => s + trueEff(persona.prefs, x.b, x.value), 0);
      const g = gumbel(rngOf(hashSeed(userSeed, idx, r.card.name)));
      return { r, eff, u: eff / persona.prefs.noise + (j === 0 ? persona.prefs.follow : 0) + g };
    });
    const pick = U.reduce((a, b) => b.u > a.u ? b : a);
    if (pick.r === res.rank[0]) follow++;
    const cat = res.cat;
    ledger.push({ date: t.date, place: res.label, cat, card: pick.r.card.name, amount: t.amount });
    // 진단 ③: 카드마다 "이 결제로 실적 구간을 넘긴다"(지금 방식) 예측을 적어 둬요. 정답은 월말에 확인.
    if (diag) for (const r of res.rank) {
      const tiers = (app.DATA.pools[r.card.pool] || []).map(x => x[0]).filter(x => x > 0);
      if (!tiers.length || !r.counts) continue;
      const mp = app.modelNextGain(r.card.name, t.amount, D(t.date), r.counts).p, w = app.modelWeight(D(t.date));
      pivotal.push({ card: r.card.name, month: curMonth, date: t.date, amount: t.amount, chosen: r === pick.r, pred: r.nm.gain > 0, mp, w, tiers, li: ledger.length - 1 });
    }
    // 기록할지 (record_rate). 기록하면 ui.js pay()와 같은 모양으로 앱 기록에 넣어요 (선택지 전체 rec.alts 포함)
    if (rngOf(hashSeed(userSeed, idx, "rec"))() < persona.behavior.record_rate) {
      const r = pick.r, top = res.rank[0];
      st.usage.push({ id: "u" + idx, date: t.date, card: r.card.name, place: res.label, cat, amount: t.amount, value: r.total,
        items: r.combo.map(x => ({ id: x.b.id, pool: x.b.pool || null, value: x.value })), counts: r.counts, memo: "",
        rec: { card: top.card.name, total: top.total, form: top.combo[0] ? app.formOf(top.combo[0].b) : null, mode, alts: app.choiceSet(res.rank) } });
    }
  }
  // ---------- 실제로 받은 혜택: 모든 결제를 날짜 순서로 다시 계산 ----------
  const truth = freshState(persona, mode);
  truth.usage = ledger.map((u, i) => ({ id: "t" + i, ...u, items: [], value: 0, memo: "" }));
  const endMonth = new Date(D(OPT.start).getFullYear(), D(OPT.start).getMonth() + OPT.months, 1);
  truth.testDate = iso(endMonth);   // 모든 달이 "지난 달"이 되게 → 실적은 기록(=진짜 결제) 합계로 계산돼요
  app.S = truth; app.recalcAll();
  let nominal = 0, util = 0;
  for (const u of truth.usage) { nominal += u.value; for (const it of u.items) { const b = app.BMAP[it.id]; if (b) util += trueEff(persona.prefs, b, it.value); } }
  // 진단 ③ 정답: 그 카드의 월말 실적(이 결제 빼고)에서 이 결제를 더하면 구간을 넘는지
  const piv = pivotal.map(p => {
    const endSpend = spendOf(ledger, p.card, p.month) - (p.chosen ? p.amount : 0);
    return { ...p, actual: p.tiers.some(T => endSpend < T && endSpend + p.amount >= T) };
  });
  // 진단 ② 정답: 예측한 날 다음 날부터 월말까지, 그 혜택이 적용될 실제 결제 건수
  const dem = demand.map(x => {
    const actual = ledger.filter(u => u.date > x.from && u.date.startsWith(x.month)).filter(u => {
      const f = app.findBenefits(u.place); if (!f.list || !f.list.some(b => b.id === x.b.id)) return false;
      return !(x.b.min && u.amount < x.b.min) && !(x.b.under && u.amount >= x.b.under);
    }).length;
    return { id: x.b.id, est: x.est, estNow: x.estNow, n: x.n, actual };
  });
  return { n, follow, recorded: st.usage.length, nominal, util, lessNow, lessNowWon, changed, changedWon, guarded, fillTop, fillLess, fillLessWon, records: st.usage, ledger, piv, dem };
}

// ---------- 4. 실행 ----------
const P = JSON.parse(fs.readFileSync(path.join(__dirname, "personas.json"), "utf8")).personas.filter(p => !OPT.persona || p.id === OPT.persona);
for (const p of P) {
  if (OPT.record != null) p.behavior.record_rate = +OPT.record;
  if (OPT.confirm != null) p.behavior.confirm_last = +OPT.confirm;
  if (OPT.obey) p.prefs.follow = 1e9;   // 1위를 고르는 경향을 아주 크게 → 항상 1위
}
if (!P.length) { console.error("그런 persona가 없어요:", OPT.persona); process.exit(1); }
const won = n => Math.round(n).toLocaleString("ko-KR");
const pct = x => (x * 100).toFixed(0) + "%";
console.log(`가상 사용자 시뮬레이션 · 유형마다 ${OPT.users}명 × ${OPT.months}달 (${OPT.start}부터) · 시드 ${OPT.seed}\n`);
const t0 = Date.now();
for (const persona of P) {
  const miss = persona.cards.filter(id => !app.CARDS.some(c => c.name === ID2NAME[id]));
  if (miss.length) { console.log(`· ${persona.name}: 앱에 없는 카드 ${miss.join(", ")} → 건너뜀\n`); continue; }
  // 앱이 못 알아듣는 가게 이름이 있으면 알려줘요 (모든 가맹점 혜택만 받게 돼요)
  const unknown = [...new Set(persona.spend.flatMap(s => s.places))].filter(pl => { app.S = freshState(persona, "value"); const f = app.findBenefits(pl); return !f.list && !f.known; });
  const agg = {};
  const diagPiv = [], diagDem = [], dumps = [];
  for (let k = 0; k < OPT.users; k++) {
    const userSeed = hashSeed(OPT.seed, persona.id, k);
    const stream = genStream(persona, userSeed);
    for (const mode of Object.keys(POLICIES)) {
      const r = runUser(persona, stream, mode, userSeed, mode === "model");
      const a = agg[mode] = agg[mode] || { n: 0, follow: 0, recorded: 0, nominal: 0, util: 0, lessNow: 0, lessNowWon: 0, changed: 0, changedWon: 0, guarded: 0, fillTop: 0, fillLess: 0, fillLessWon: 0 };
      for (const key of Object.keys(a)) a[key] += r[key];
      if (mode === "model") { diagPiv.push(...r.piv); diagDem.push(...r.dem);
        if (OPT.dump) dumps.push({ user: k, records: r.records, ledger: r.ledger }); }
    }
  }
  const um = OPT.users * OPT.months;
  console.log(`■ ${persona.name}  [${persona.id}]  카드: ${persona.cards.map(id => ID2NAME[id]).join(", ")}`);
  if (unknown.length) console.log(`  (앱이 모르는 가게라 모든 가맹점 혜택만 계산: ${unknown.join(", ")})`);
  console.log(`  한 달 평균 결제 ${(agg.model.n / um).toFixed(0)}건, 그중 기록 ${pct(agg.model.recorded / agg.model.n)}`);
  console.log(`  추천 기준             | 1위 따름 | 실제 받은 혜택/월 | 진짜 체감 가치/월 | 지금 덜 받는 카드를 1위로 (덜 받은 금액/월)`);
  for (const mode of Object.keys(POLICIES)) {
    const a = agg[mode];
    console.log(`  ${POLICIES[mode].label} | ${pct(a.follow / a.n).padStart(6)}   | ${won(a.nominal / um).padStart(9)}원      | ${won(a.util / um).padStart(9)}원      | ${pct(a.lessNow / a.n).padStart(4)} (${won(a.lessNowWon / um)}원)`);
  }
  const f = agg.model, nf = agg.nofill;
  console.log(`  실적 채우기: 1위가 실적 채우기 가치를 받은 결제 ${f.fillTop}건, 그중 지금 덜 받는 카드를 1위로 ${f.fillLess}건 (그때 덜 받은 금액 월 ${won(f.fillLessWon / um)}원)` +
    ` → 실제 받은 혜택 끔 대비 월 ${(f.nominal - nf.nominal >= 0 ? "+" : "") + won((f.nominal - nf.nominal) / um)}원`);
  const m = agg.trial;
  console.log(`  예측으로 1위 변경을 켰다면: 1위를 바꾼 결제 ${m.changed}건 / ${m.n}건 (${(m.changed / m.n * 100).toFixed(1)}%), 그때 원래 1위보다 지금 덜 받은 금액 월 ${won(m.changedWon / um)}원 · 안전장치가 막은 결제 ${m.guarded}건`);
  // 진단 ③: 다음 달 가치 (지금 방식 = "지금까지 기록된 실적 + 이번 금액"이 구간을 넘으면 넘는다고 봄)
  if (diagPiv.length) {
    const tp = diagPiv.filter(p => p.pred && p.actual).length, fp = diagPiv.filter(p => p.pred && !p.actual).length, fn = diagPiv.filter(p => !p.pred && p.actual).length;
    console.log(`  ③ 다음 달 가치 진단 (결제×카드 ${diagPiv.length}쌍): "이 결제로 구간을 넘긴다" 예측 ${tp + fp}번 중 실제로 맞음 ${tp}번` +
      (tp + fp ? ` (${pct(tp / (tp + fp))})` : "") + `, 실제로 구간을 넘긴 결제 ${tp + fn}번 중 예측함 ${tp}번` + (tp + fn ? ` (${pct(tp / (tp + fn))})` : ""));
    // 확률 예측의 정확도: 브라이어 점수 (예측 확률 − 실제(0/1))² 평균. 작을수록 좋아요.
    const brier = f => diagPiv.reduce((s, p) => s + (f(p) - (p.actual ? 1 : 0)) ** 2, 0) / diagPiv.length;
    const avgW = diagPiv.reduce((s, p) => s + p.w, 0) / diagPiv.length;
    console.log(`     브라이어 점수(작을수록 정확): 지금 방식 ${brier(p => p.pred ? 1 : 0).toFixed(4)} · 모형만 ${brier(p => p.mp).toFixed(4)} · 섞은 값(앱이 쓰는 값, 평균 반영도 ${pct(avgW)}) ${brier(p => (1 - p.w) * (p.pred ? 1 : 0) + p.w * p.mp).toFixed(4)}`);
  } else console.log(`  ③ 다음 달 가치 진단: 실적 구간이 있는 통합한도 카드가 없어요`);
  // 진단 ②: 기회비용 수요 (지금 방식 = 최근 60일 기록 건수 ÷ 2 × 남은 기간 비율, 기록 3건 미만이면 안 씀)
  if (diagDem.length) {
    const used = diagDem.filter(x => x.n >= 3);
    const mae = used.length ? used.reduce((s, x) => s + Math.abs(x.est - x.actual), 0) / used.length : NaN;
    const bias = used.length ? used.reduce((s, x) => s + (x.est - x.actual), 0) / used.length : NaN;
    const avgAct = diagDem.reduce((s, x) => s + x.actual, 0) / diagDem.length;
    const maeNow = used.length ? used.reduce((s, x) => s + Math.abs(x.estNow - x.actual), 0) / used.length : NaN;
    const biasNow = used.length ? used.reduce((s, x) => s + (x.estNow - x.actual), 0) / used.length : NaN;
    const sg = v => (v >= 0 ? "+" : "") + v.toFixed(1);
    console.log(`  ② 기회비용 수요 진단 (월 횟수 제한 혜택 × 달 ${diagDem.length}개): 기록이 적어 계산 안 한 경우 ${pct(1 - used.length / diagDem.length)}, 실제 평균 ${avgAct.toFixed(1)}건` +
      (used.length ? `\n     남은 건수 예측 오차: 지금 방식 평균 ${maeNow.toFixed(2)}건 (치우침 ${sg(biasNow)}) → 섞은 값 ${mae.toFixed(2)}건 (치우침 ${sg(bias)})` : ""));
  } else console.log(`  ② 기회비용 수요 진단: 월 횟수 제한 혜택이 없어요`);
  console.log("");
  if (OPT.dump) {
    const dir = path.join(ROOT, "build", "sim"); fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `${persona.id}-seed${OPT.seed}.json`);
    fs.writeFileSync(file, JSON.stringify({ persona: persona.id, prefs: persona.prefs, behavior: persona.behavior, cards: persona.cards.map(id => ID2NAME[id]),
      start: OPT.start, months: OPT.months, users: dumps }, null, 0));
    console.log(`  → 기록 저장: ${path.relative(ROOT, file)}\n`);
  }
}
console.log(`(${((Date.now() - t0) / 1000).toFixed(1)}초)`);
