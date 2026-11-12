// 정답 테스트 — tests/cases.json의 문장을 앱 계산 코드로 돌려서, 1위 카드와 받는 금액이 기대와 같은지 확인해요.
// 실행: node tests/run_cases.js   (GitHub Actions가 PR마다 실행해요)
// 브라우저 없이 돌리려고 화면(DOM)·저장소(localStorage)는 빈 흉내만 내요. 계산 파일만 읽어요.
const fs = require("fs"), path = require("path"), vm = require("vm");
const ROOT = path.join(__dirname, "..");
const store = {};
const fakeEl = new Proxy(function(){}, {get:(t,k)=> k===Symbol.toPrimitive ? ()=>"" : fakeEl, apply:()=>fakeEl, set:()=>true});
const ctx = {
  console, Date, Math, JSON, Intl, structuredClone, setTimeout:()=>0, clearTimeout:()=>{},
  localStorage:{getItem:k=>store[k]??null, setItem:(k,v)=>{store[k]=String(v)}, removeItem:k=>{delete store[k]}},
  document:fakeEl, window:{}, navigator:{userAgent:"node"}, location:{search:"",hash:""},
};
ctx.window = ctx; vm.createContext(ctx);
// 계산에 필요한 파일만, index.html과 같은 순서로
for (const f of ["data","util","state","parse","calc","score","model","legal","recommend","alerts","rollover","sms","service"]) {
  // const/let은 vm 전역에 안 남아서 var로 바꿔 읽어요 (테스트에서만)
  const src = fs.readFileSync(path.join(ROOT,"js",f+".js"),"utf8").replace(/^(const|let) /gm,"var ");
  try { vm.runInContext(src, ctx, {filename:f+".js"}); }
  catch(e){ console.error(`✗ js/${f}.js를 읽다가 오류:`, e.message); process.exit(1); }
}
const cases = JSON.parse(fs.readFileSync(path.join(__dirname,"cases.json"),"utf8"));
const byId = Object.fromEntries(ctx.CARDS.map(c=>[c.name,c]));
// 카드 id(data/cards 파일 이름) → 카드 이름
const ids = {};
(function walk(d){ for (const f of fs.readdirSync(d,{withFileTypes:true})) {
  const p=path.join(d,f.name); if (f.isDirectory()) walk(p);
  else if (f.name.endsWith(".json")) { const c=JSON.parse(fs.readFileSync(p,"utf8")); ids[c.id]=c.name; } } })(path.join(ROOT,"data","cards"));
let fail=0, skip=0;
for (const t of cases) {
  // 카드는 data/cards의 카드 id로 적어요 → 카드 이름으로 바꿔서 상태에 넣어요
  const names = t.cards.map(id=>ids[id]);
  if (names.some(n=>!n)) { console.log(`✗ ${t.say}: 모르는 카드 id ${t.cards}`); fail++; continue; }
  // 앱에 안 들어가는 카드(초안·검수 중)는 앱 데이터(js/data.js)에 없어서 건너뛰어요. 공개로 바꾸면 자동으로 검사돼요.
  if (names.some(n=>!byId[n])) { console.log(`· ${t.say}: 공개 전 카드가 있어서 건너뜀 (${t.cards.filter(id=>!byId[ids[id]]).join(", ")})`); skip++; continue; }
  // date: "2026-10-23"처럼 날짜를 고정해야 하는 경우(요일·10일 혜택)
  vm.runInContext(`S.myCards=${JSON.stringify(names)}; S.usage=[]; S.testDate=${JSON.stringify(t.date||"")};
    S.last={}; S.lastSrc={}; ${JSON.stringify(names)}.forEach(n=>{S.last[n]=${t.last ?? 600000}; S.lastSrc[n]="user";});`, ctx);
  ctx.__q = t.say;
  const r = vm.runInContext(`(()=>{ const res=recommend(__q); const w=res.rank&&res.rank[0];
    return {card:w?w.card.name:null, value:w?w.total:0, top:res.top||0}; })()`, ctx);
  const want = t.best ? ids[t.best] : undefined;
  const okCard = t.best===undefined || r.card===want || (t.best===null && !r.top);
  const okVal = t.value===undefined || r.top===t.value;
  if (okCard && okVal) console.log(`✓ ${t.say} → ${r.card} ${r.top}원`);
  else { fail++; console.log(`✗ ${t.say}: 기대 ${want??"-"} ${t.value??""}원 → 실제 ${r.card} ${r.top}원${t.why?`  (${t.why})`:""}`); }
}
// ---------- 입력 해석 (사용처 이름·금액·어떤 카드로 냈는지) ----------
// 예전 버그: 카드 별명 목록이 비어서 "종로 김밥"의 "로"까지 지웠어요 (2026-11). 카드사 이름 + 로/으로만 지워야 해요.
const PARSE_CASES = [
  ["종로 김밥 5천원", "종로 김밥", 5000, null],
  ["세종로 스벅 1만원", "세종로 스벅", 10000, null],
  ["아웃백 5만원", "아웃백", 50000, null],          // "백"을 숫자로 읽으면 안 돼요
  ["스벅 만오천원", "스벅", 15000, null],
  ["신한으로 편의점 5천원 썼어", "편의점", 5000, "신한 나라사랑"],
  ["하나로 편의점 5천원 썼어", "편의점", 5000, "하나 나라사랑"],
  ["IBK로 PX 2만원 냈어", "PX", 20000, "IBK 나라사랑"],
  ["KB로 택시 1만원", "택시", 10000, "KB국민 나라사랑"],
];
vm.runInContext(`S.myCards=${JSON.stringify(Object.keys(byId))}`, ctx);
let pfail=0;
for (const [say, place, amount, card] of PARSE_CASES) {
  ctx.__q = say;
  const r = vm.runInContext(`({...parseQuery(__q), card:intentOf(__q).card})`, ctx);
  const ok = r.place===place && r.amount===amount && r.card===card;
  if (!ok) { pfail++; fail++; }
  console.log(`${ok?"✓":"✗"} 입력 해석 "${say}" → 사용처 "${r.place}" · ${r.amount}원 · ${r.card||"카드 모름"}${ok?"":`  (기대: "${place}" · ${amount}원 · ${card||"카드 모름"})`}`);
}
// 가진 적 없는 카드사로 냈다고 하면 card는 모르고, 어느 카드사였는지(missing)만 남아요 (book.js가 "내 카드에 없어요" 안내)
vm.runInContext(`S.myCards=["신한 나라사랑"]`, ctx);
{ ctx.__q = "하나로 편의점 5천원 썼어";
  const r = vm.runInContext(`intentOf(__q)`, ctx), ok = r.card===null && r.missing==="하나";
  if (!ok) { pfail++; fail++; }
  console.log(`${ok?"✓":"✗"} 없는 카드사로 냈다고 하면 → 카드 모름 · "${r.missing}" 없음 안내`); }
// "pc방"만 알고 "피시방"은 몰라서 "혜택 목록에 없는 곳"으로 나왔어요 (2026-11 사용자 테스트)
for (const w of ["pc방", "피시방", "피씨방"]) {
  ctx.__q = w; const cat = vm.runInContext(`inferCat(__q)`, ctx), ok = cat==="여행·레저";
  if (!ok) { pfail++; fail++; }
  console.log(`${ok?"✓":"✗"} 분류 낱말 "${w}" → ${cat}`); }

// ---------- 실적 구간별 혜택 (rollover.js perfTiers) ----------
// 신한 나라사랑: 실적 없이 PX(슈퍼쏠저) → 10만원 이상 Life(편의점·커피 등)·통합한도 5천원 → 20만원 2만원 → 30만원 놀이공원
// (2026-11 신한 상품설명서 PDF와 대조한 숫자)
vm.runInContext(`S.myCards=["신한 나라사랑"]; S.testDate="2026-11-12"; S.salaryAccts=[]; S.salary="";`, ctx);
const tiers = vm.runInContext(`perfTiers("신한 나라사랑").map(t=>[t.from, t.pool, t.added.map(b=>b.id).sort().join(",")])`, ctx);
const tierWant = [[0,0,"SH-01,SH-02,SH-03,SH-04,SH-19,SH-20,SH-22"], [100000,5000,"SH-05,SH-06,SH-07,SH-08,SH-09,SH-10,SH-11,SH-12,SH-13,SH-14,SH-15,SH-16"],
  [200000,20000,""], [300000,20000,"SH-17,SH-18"], [500000,30000,""], [700000,40000,""], [1000000,50000,""]];
const tok = JSON.stringify(tiers)===JSON.stringify(tierWant);
if(!tok) fail++;
console.log(`${tok?"✓":"✗"} 신한 실적 구간별 혜택: ${tiers.map(t=>`${t[0]/10000}만(${t[2].split(",").filter(Boolean).length}개, 한도 ${t[1]})`).join(" → ")}${tok?"":`  (기대 ${JSON.stringify(tierWant)})`}`);
const ib = vm.runInContext(`perfTiers("IBK 나라사랑").find(t=>t.from===250000).removed.map(b=>b.id).sort().join(",")`, ctx);
const ibok = ib==="IB-10,IB-17"; if(!ibok) fail++;
console.log(`${ibok?"✓":"✗"} IBK 25만원 이상이면 8만·20만 구간 편의점·대중교통이 All in One으로 바뀜 (빠지는 줄: ${ib})`);

// 통신사를 말하지 않은 "통신비"엔 KT 전용 혜택(KB-05)을 안 써요. "KT"라고 말하면 써요 (2026-11)
const tel = vm.runInContext(`(()=>{ const ids=q=>{ const f=findBenefits(q); return (f.list||[]).map(b=>b.id); };
  return [ids("통신비").includes("KB-05"), ids("KT").includes("KB-05")]; })()`, ctx);
const telok = JSON.stringify(tel)==="[false,true]"; if(!telok) fail++;
console.log(`${telok?"✓":"✗"} "통신비"엔 KT 전용 혜택 빼기, "KT"엔 넣기 (${JSON.stringify(tel)})`);
// 쓰는 통신사를 골라 두면(S.carrier) "통신비"에도 그 통신사 혜택만: KT → KB-05 있음, 알뜰폰 → KB-14(SKT·KT·LG U+) 없음
const tel2 = vm.runInContext(`(()=>{ const ids=()=>(findBenefits("통신비").list||[]).map(b=>b.id);
  S.myCards=CARDS.map(c=>c.name); S.carrier="KT"; const kt=ids(); S.carrier="알뜰폰"; const mv=ids(); S.carrier="";
  return [kt.includes("KB-05"), mv.includes("KB-14"), mv.includes("SH-11")]; })()`, ctx);
const tel2ok = JSON.stringify(tel2)==="[true,false,true]"; if(!tel2ok) fail++;
console.log(`${tel2ok?"✓":"✗"} 통신사 KT → KT 전용 혜택 넣기, 알뜰폰 → 3대 통신사 혜택 빼기 (${JSON.stringify(tel2)})`);
// 💡 통신비 안내 팁: 카드 데이터에서 만들어요 (신한 SH-11 5% · 자동납부 · 지난달 10만원 이상) (2026-11)
const tt = vm.runInContext(`(()=>{ S.carrier=""; S.autopay=null; const t=telecomTips(CARDS.filter(c=>c.name==="신한 나라사랑")); return t.map(x=>x.t+" | "+x.why).join(" || "); })()`, ctx);
const ttok = /신한 나라사랑 통신비: .*5%/.test(tt) && /자동납부/.test(tt) && /지난달 10만원 이상/.test(tt);
if(!ttok) fail++;
console.log(`${ttok?"✓":"✗"} 통신비 안내 팁: ${tt.slice(0,90)}…`);
// 이미 받고 있는 통신 혜택은 안내 팁에서 저절로 빠져요 (최근 두 달 안에 그 혜택을 받은 통신 기록) (2026-11)
const tu = vm.runInContext(`(()=>{ const keep=S.usage, kt=S.testDate; S.testDate="2026-11-16";
  const sh=CARDS.filter(c=>c.name==="신한 나라사랑"), before=telecomTips(sh).length;
  S.usage=[{date:"2026-11-12", cat:"통신", card:"신한 나라사랑", amount:30000, value:1500, items:[{id:"SH-11", value:1500}]}];
  const after=telecomTips(sh); S.usage=keep; S.testDate=kt; return [before, after.length, after.some(x=>x.k==="tel:SH-11")]; })()`, ctx);
// 신한 통신 혜택을 이미 받고 있으면 그 안내가 빠지고, 남은 통신 안내가 없으니 "자동납부일 넣기" 안내도 같이 빠져요
const tuok = tu[0]>0 && tu[1]<tu[0] && tu[2]===false; if(!tuok) fail++;
console.log(`${tuok?"✓":"✗"} 이미 받는 통신 혜택은 팁에서 빠짐 (${tu[0]}개 → ${tu[1]}개)`);
// 💡 군 생활 일정 팁: 내일만 있는 카드 혜택 (11/9 → 내일 매월 10일 신한 PX) (2026-11)
const lt = vm.runInContext(`(()=>{ const kt=S.testDate, km=S.myCards; S.testDate="2026-11-09"; S.myCards=["신한 나라사랑"];
  const r=lifeTips(today(), myCards()).map(x=>x.t); S.testDate=kt; S.myCards=km; return r.join(" || "); })()`, ctx);
const ltok = /내일은 매월 10일 · 신한 나라사랑/.test(lt); if(!ltok) fail++;
console.log(`${ltok?"✓":"✗"} 내일만 있는 혜택 팁: ${lt.slice(0,80)}`);
// 안내 문장 첫 문장: "1.1%"의 점에서 자르지 않아요 (2026-11, 하나 해외 수수료 안내가 "수수료 1"로 잘렸어요)
const fs1 = vm.runInContext(`[firstSentence("국제브랜드 수수료 1.1% + 건당 US$0.5 면제. 체크결제 설정 시엔 수수료 부과"), calc(BMAP["HN-24"], 100000, D("2026-11-12"), false).why]`, ctx);
const fsok = fs1[0]==="국제브랜드 수수료 1.1% + 건당 US$0.5 면제" && fs1[1].includes("1.1%"); if(!fsok) fail++;
console.log(`${fsok?"✓":"✗"} 안내 첫 문장이 소수점에서 안 잘림 (${fs1[1]})`);
// 가게 이름 뒤 숫자: "이마트24"는 다른 가게, "CGV 2D 관람권"은 같은 가게 (2026-11)
const mh = vm.runInContext(`[merchHas("이마트24","이마트"), merchHas("CGV 2D 관람권","cgv"), merchHas("GS25","gs")]`, ctx);
const mhok = JSON.stringify(mh)==="[false,true,false]"; if(!mhok) fail++;
console.log(`${mhok?"✓":"✗"} 가게 이름 뒤 숫자 구분: 이마트≠이마트24, CGV=CGV 2D 관람권 (${JSON.stringify(mh)})`);
// 분류로만 찾은 곳은 사용자가 말한 이름을 그대로 (동네 세탁소 → "생활"이 아니라 "동네 세탁소") (2026-11)
const lb = vm.runInContext(`(()=>{ S.myCards=CARDS.map(c=>c.name); S.testDate=""; return [recommend("동네 세탁소 3만원").label, recommend("스벅 1만원").label]; })()`, ctx);
const lbok = JSON.stringify(lb)===JSON.stringify(["동네 세탁소","스타벅스"]); if(!lbok) fail++;
console.log(`${lbok?"✓":"✗"} 기록 이름: 분류로 찾으면 말한 이름, 가맹점이면 가맹점 이름 (${JSON.stringify(lb)})`);
// 혜택 없는 결제의 실적 쌓기: 혜택 줄마다 붙은 실적 조건(IBK 8만원)까지 봐요. 예전엔 통합한도 구간만 봐서 늘 카드 목록 첫 번째(신한)였어요 (2026-11)
const pg = vm.runInContext(`[perfGapOf("IBK 나라사랑", 5000).level, perfGapOf("신한 나라사랑", 5000).level]`, ctx);
const pgok = JSON.stringify(pg)==="[80000,100000]"; if(!pgok) fail++;
console.log(`${pgok?"✓":"✗"} 다음 실적 조건: IBK 8만원 · 신한 10만원 (${JSON.stringify(pg)})`);
// 결제 문자 읽기 (sms.js, 2026-11): 카드사마다 모양이 달라도 카드사·금액·날짜·사용처를 찾아요. 잔액·누적 금액은 결제 금액이 아니에요
ctx.__sms = ["[Web발신]\n신한체크승인 김*수 12,000원 11/05 13:22 GS25해군마트 잔액1,234,567원",
  "[Web발신]\nKB국민체크(1234)\n김*수님\n11/04 19:02\n4,500원\n스타벅스 사용",
  "[Web발신]\n하나(5678)김*수님 11/03 08:10 일시불 8,000원 하나로마트 승인",
  "신한체크승인 김*수 3,000원 11/05 13:22 CU 누적55,000원신한체크승인취소 김*수 4,000원 11/05 15:22 메가커피",
  "신한카드(1234)승인 김*수 30,000원(일시불)12/28 10:00 쿠팡 누적123,456원"].join("\n\n");
const sms = vm.runInContext(`smsParse(__sms, new Date("2026-11-05T12:00:00")).map(x=>[x.issuer,x.amount,x.date,x.place,x.cancel])`, ctx);
const smsWant = [["신한카드",12000,"2026-11-05","GS25해군마트",false],["KB국민카드",4500,"2026-11-04","스타벅스",false],["하나카드",8000,"2026-11-03","하나로마트",false],
  ["신한카드",3000,"2026-11-05","CU",false],["신한카드",4000,"2026-11-05","메가커피",true],["신한카드",30000,"2025-12-28","쿠팡",false]];
const smsok = JSON.stringify(sms)===JSON.stringify(smsWant); if(!smsok) fail++;
console.log(`${smsok?"✓":"✗"} 결제 문자 ${sms.length}건 읽기 (취소·작년 12월·붙은 문자 포함)${smsok?"":"  → "+JSON.stringify(sms)}`);
const smsNo = vm.runInContext(`[smsLike("오늘 점심 맛있었다"), smsLike("PX 2만원"), smsLike("[Web발신] 신한체크승인 김*수 3,000원 11/05 CU")]`, ctx);
const smsNoOk = JSON.stringify(smsNo)==="[false,false,true]"; if(!smsNoOk) fail++;
console.log(`${smsNoOk?"✓":"✗"} 결제 문자가 아닌 입력은 그대로 추천으로 (${JSON.stringify(smsNo)})`);
// 나눠 결제 (recommend.js splitPlan): 카드 묶음마다 가장 좋게 나누는 방법을 모두 보여줘요 (2026-11)
//   PX 3만원: 신한 한 장 6,000원 < 하나 1.7만 + IBK 1.3만 6,950원 (두 장 묶음 중 1위)
//   하나 PX 3만원 미만 30%(월 1만원·일 5천원, 2026-06-15 상품설명서)를 이번 달 다 받았으면
//   "PX 2만원"에서 하나는 0원이고, 하나가 들어간 나눠 결제 묶음도 없어야 해요 (한도 끝난 혜택은 추천 안 해요)
const sp = vm.runInContext(`(()=>{ S.myCards=CARDS.map(c=>c.name); S.usage=[]; S.testDate="2026-11-12"; CARDS.forEach(c=>{S.last[c.name]=600000;});
  const r=recommend("PX 3만원"), o=r.split.options, two=o.find(x=>x.parts.length===2);
  S.usage=[{id:"h1", date:"2026-11-10", card:"하나 나라사랑", place:"PX", cat:"PX", amount:20000},
           {id:"h2", date:"2026-11-11", card:"하나 나라사랑", place:"PX", cat:"PX", amount:20000}]; recalcAll();
  const got=S.usage.map(u=>u.value);
  const r2=recommend("PX 2만원"); const hana=(r2.split?r2.split.options:[]).some(x=>x.parts.some(p=>p.card.name==="하나 나라사랑"));
  S.usage=[]; recalcAll();
  return [r.top, o.length, two.total, two.parts.map(p=>p.card.name+" "+p.amount).join("+"), hana, r2.rank.find(x=>x.card.name==="하나 나라사랑").total, got]; })()`, ctx);
const spok = sp[0]===6000 && sp[2]===6950 && sp[3]==="하나 나라사랑 17000+IBK 나라사랑 13000" && sp[4]===false && sp[5]===0 && JSON.stringify(sp[6])==="[5000,5000]"; if(!spok) fail++;
console.log(`${spok?"✓":"✗"} 나눠 결제 ${sp[1]}가지: 두 장 1위 ${sp[3]} = ${sp[2]}원 (한 장 ${sp[0]}원) · 하나 PX 2만원 두 번(하루 5천원씩) 받으면 월 1만원 끝 → 하나 ${sp[5]}원, 하나 묶음 없음 (${JSON.stringify(sp)})`);
// 하나 PX 하루 5천원: 같은 날 두 번째 결제는 0원, 3만원 이상은 20%(따로 계산) (2026-06-15 상품설명서)
const hd = vm.runInContext(`(()=>{ S.usage=[{id:"h1", date:"2026-11-12", card:"하나 나라사랑", place:"PX", cat:"PX", amount:20000}]; recalcAll();
  const t=n=>recommend(n).rank.find(x=>x.card.name==="하나 나라사랑").total; const r=[t("PX 1만원"), t("PX 3만원"), t("PX 2만9천원")]; S.usage=[]; recalcAll(); return r; })()`, ctx);
const hdok = JSON.stringify(hd)==="[0,6000,0]"; if(!hdok) fail++;
console.log(`${hdok?"✓":"✗"} 하나 PX 하루 5천원 다 받은 날: 1만원 0원 · 3만원 20% 6,000원 · 2.9만원 0원 (${JSON.stringify(hd)})`);
// KB 군 혜택(PX·KT)은 현역 복무 중에만 (2026-04-06 KB 상품설명서 "상기 서비스는 현역 복무 중인 경우에만 제공") (2026-11)
const kbx = vm.runInContext(`(()=>{ const keep=S.service, kt=S.testDate; S.myCards=["KB국민 나라사랑"]; S.usage=[]; S.testDate="2026-11-12";
  const t=()=>recommend("PX 2만원").top;
  S.service={}; const unknown=t(); S.service={start:"2026-01-05", branch:"army"}; const serving=t();
  S.service={start:"2027-03-02", branch:"army"}; const before=t(); S.service=keep; S.testDate=kt; S.myCards=CARDS.map(c=>c.name);
  return [unknown, serving, before]; })()`, ctx);
const kbxok = JSON.stringify(kbx)==="[1000,1000,0]"; if(!kbxok) fail++;
console.log(`${kbxok?"✓":"✗"} KB PX: 입대일 모름·복무 중 1,000원, 입대 전 0원 (${JSON.stringify(kbx)})`);
// 신한 슈퍼쏠저 앱 화면의 예시 그대로 (2026-11-06 사용자 제공): GS25 해군마트는 PX 하루 1회(1천원)를 쓰면 Life 편의점 20%로 넘어가요
//   예시1) 해군마트 1만원 → PX 20% 1천원, 같은 날 6천원 → Life 편의점 20% 1천원
//   예시2) 10일 해군마트 2천원 → PX 50% 1천원, 같은 날 6천원 → Life 편의점 20% 1천원
const shx = vm.runInContext(`(()=>{ const kt=S.testDate; S.myCards=["신한 나라사랑"]; S.last["신한 나라사랑"]=150000; const out=[];
  for(const [d,a] of [["2026-11-12","1만원"],["2026-09-10","2천원"]]){ S.testDate=d; S.usage=[];
    const r1=recommend("GS25 해군마트 "+a); S.usage=[{id:"x", date:d, card:"신한 나라사랑", place:r1.label, cat:r1.cat, amount:r1.amount}]; recalcAll();
    const r2=recommend("GS25 해군마트 6천원"); out.push([S.usage[0].value, S.usage[0].items.map(i=>i.id).join(), r2.top, r2.rank[0].combo.map(x=>x.b.id).join()]); }
  S.usage=[]; recalcAll(); S.testDate=kt; S.myCards=CARDS.map(c=>c.name); return out; })()`, ctx);
const shxok = JSON.stringify(shx)===JSON.stringify([[1000,"SH-01",1000,"SH-08"],[1000,"SH-02",1000,"SH-08"]]); if(!shxok) fail++;
console.log(`${shxok?"✓":"✗"} 신한 슈퍼쏠저 예시: PX 1천원 받은 날 해군마트 6천원은 Life 편의점 20% 1천원 (${JSON.stringify(shx)})`);
// 카톡 알림톡 (하나카드, 2026-11-06 사용자 제공 화면): 이름표("사용금액 :", "가맹점명 :")로 읽고, 국군복지단(WA마트)는 PX
ctx.__kakao = "[하나카드] 체크카드 승인  안내\n\n◆ 사용금액 : 7,980원\n - 손님명 : 유*무님\n◆ 이용현황\n - 이용카드 : 하나 5*3*\n - 거래종류 : 체크\n - 가맹점명 : 국군복지단(WA마트)\n - 거래시간 : 10/21 17:23";
const kk = vm.runInContext(`(()=>{ const a=smsParse(__kakao, new Date("2026-11-06T12:00:00"))[0], b=smsParse(__kakao.replace(/\\n/g,""), new Date("2026-11-06T12:00:00"))[0];
  return [a.issuer, a.amount, a.date, a.place, b.place, inferCat(a.place)]; })()`, ctx);
const kkok = JSON.stringify(kk)===JSON.stringify(["하나카드",7980,"2026-10-21","국군복지단(WA마트)","국군복지단(WA마트)","PX"]); if(!kkok) fail++;
console.log(`${kkok?"✓":"✗"} 하나카드 카톡 알림톡: 7,980원 · 10/21 · 국군복지단(WA마트) → PX (${JSON.stringify(kk)})`);
// 📲 결제 알림 받은 함 (sms.js, 2026-11): 같은 글은 한 번만, 못 읽은 알림은 따로, BC카드 알림은 IBK로
const nb = vm.runInContext(`(()=>{ const keep=S.notiInbox; S.notiInbox=[];
  const at=new Date("2026-11-05T12:00:00").getTime();
  const a=notiInboxAdd([{text:"[Web발신] 신한체크승인 김*수 3,000원 11/05 13:22 CU", at}, {text:"[Web발신] 신한체크승인 김*수 3,000원 11/05 13:22 CU", at},
    {text:"BC카드 승인 김*수 12,000원 11/04 19:02 군마트(PX)", at}, {text:"KB국민카드 결제 안내: 이번 달 결제 예정 금액을 확인하세요", at}, {text:"하나카드 오늘 승인 문자 안내: 김*수 ..", at}]);
  const p=notiInboxParsed(); S.notiInbox=keep;
  return [a, p.list.map(x=>x.issuer+" "+x.amount), p.raw.length]; })()`, ctx);
const nbok = JSON.stringify(nb)===JSON.stringify([3,["신한카드 3000","IBK기업은행 12000"],1]);   // 결제 예정 안내는 아예 안 넣어요(3건), 못 읽은 건 '승인 문자 안내' 1건
if(!nbok) fail++;   // (예전엔 이 줄이 위 주석 끝에 붙어 있어서 실패해도 안 셌어요)
console.log(`${nbok?"✓":"✗"} 결제 알림 받은 함: 같은 알림 한 번만, 결제 예정 안내는 빼고, BC카드 → IBK, 못 읽은 알림 따로 (${JSON.stringify(nb)})`);
// 알림을 보낸 앱 확인 (2026-11 보안 점검): 카드사·문자 앱이 아닌 앱이 띄운 "결제 알림"은 미리 보기에서 체크를 빼 둬요.
// 앱 이름을 모르면(아이폰·웹) 그대로. 비슷한 이름("com.ibkfake")은 믿지 않아요
const nt = vm.runInContext(`(()=>{ const keep=S.notiInbox; S.notiInbox=[];
  const at=new Date("2026-11-05T12:00:00").getTime();
  notiInboxAdd([{text:"[Web발신] 신한체크승인 김*수 3,000원 11/05 13:22 CU", at, pkg:"com.samsung.android.messaging"},
    {text:"신한카드 승인 김*수 50,000원 11/05 13:30 상품권", at, pkg:"com.free.flashlight"},
    {text:"BC카드 승인 김*수 12,000원 11/04 19:02 군마트(PX)", at}]);
  const p=notiInboxParsed(); S.notiInbox=keep;
  return [p.list.map(x=>!!x.untrusted), notiTrusted("com.ibk.android.ionebank"), notiTrusted("com.ibkfake")]; })()`, ctx);
const ntok = JSON.stringify(nt)===JSON.stringify([[false,true,false],true,false]);
if(!ntok) fail++;
console.log(`${ntok?"✓":"✗"} 결제 알림 보낸 앱: 문자 앱은 믿고, 손전등 앱의 '승인' 알림은 체크 빼기, 앱 이름 모르면 그대로 (${JSON.stringify(nt)})`);
// 결제 알림 여러 모양 (2026-11 점검): 붙은 카드 번호·"11.05 13:22"·"11월 5일"·날짜 없는 앱 알림·카톡 대화 거르기
ctx.__fm = [
  ["KB국민카드1234승인 김*수님 12,000원 일시불 11/05 13:22 스타벅스 누적1,234,567원", "KB국민카드|12000|2026-11-05|스타벅스|"],
  ["[신한카드] 12,000원 승인 | 스타벅스 | 11.05 13:22", "신한카드|12000|2026-11-05|스타벅스|"],
  ["하나카드 승인 12,000원 11월 5일 13:22 스타벅스", "하나카드|12000|2026-11-05|스타벅스|"],
  ["하나(7*8*)김*수님 9,000원 일시불 승인 11/04 13:22 CU", "하나카드|9000|2026-11-04|CU|"],
  ["신한카드 승인 김*수 8,000원 11/05 10:10 하나로마트", "신한카드|8000|2026-11-05|하나로마트|"],
  ["KB Pay 결제완료 12,000원 스타벅스", "KB국민카드|12000|2026-11-05|스타벅스|nodate"],
];
const fm = vm.runInContext(`__fm.map(([t])=>{ const r=smsParse(t, new Date("2026-11-05T15:00:00"), true)[0]; return r ? [r.issuer,r.amount,r.date,r.place,r.noDate?"nodate":""].join("|") : "(못 읽음)"; })`, ctx);
const fmBad = ctx.__fm.map(([t,want],i)=>fm[i]===want ? "" : `${t} → ${fm[i]} (기대 ${want})`).filter(Boolean);
// 받은 함: 카드사 낱말 없는 카톡 대화는 안 넣고, 날짜 없는 글이 카톡에서 오면 체크 빼기, 카드사 앱이면 체크
const nd = vm.runInContext(`(()=>{ const keep=S.notiInbox; S.notiInbox=[];
  const at=new Date("2026-11-05T12:00:00").getTime();
  const n=notiInboxAdd([{text:"그거 하나 사는데 30,000원 결제했어", at, pkg:"com.kakao.talk"},
    {text:"신한으로 30,000원 결제했어", at, pkg:"com.kakao.talk"}, {text:"KB Pay 결제완료 12,000원 스타벅스", at, pkg:"com.kbcard.cxh.appcard"}]);
  const p=notiInboxParsed(); S.notiInbox=keep; return [n, p.list.map(x=>!!x.guess)]; })()`, ctx);
const fmok = !fmBad.length && JSON.stringify(nd)===JSON.stringify([2,[true,false]]);
if(!fmok) fail++;
console.log(`${fmok?"✓":"✗"} 결제 알림 여러 모양 ${ctx.__fm.length}개 + 카톡 대화 거르기 ${fmBad.length?"\n   "+fmBad.join("\n   "):""} (${JSON.stringify(nd)})`);
// 같은 결제 두 번 고르기 (smsTwice, 2026-11 점검): 앱 알림·문자의 사용처 이름이 조금 달라도 같은 결제,
//   같은 가게 같은 금액이라도 시각이 다르면 다른 결제, 문자 앱 묶음 알림에 또 들어온 문자는 같은 결제
ctx.__tw = [
  "[Web발신] 신한체크승인 김*수 3,000원 11/05 13:22 GS25해군마트",
  "신한카드 결제\n승인 3,000원 | GS25 해군마트 | 11/05 13:22",
  "[Web발신] 신한체크승인 김*수 4,500원 11/05 09:10 스타벅스",
  "[Web발신] 신한체크승인 김*수 4,500원 11/05 15:40 스타벅스",
  "15447200\n[Web발신]\n신한체크승인 김*수 4,500원 11/05 09:10 스타벅스",
];
const tw = vm.runInContext(`(()=>{ const l=__tw.flatMap(t=>smsParse(t, new Date("2026-11-05T15:00:00"), true)); return [l.map(x=>x.time), smsTwice(l, cardOfIssuer)]; })()`, ctx);
const twok = JSON.stringify(tw)===JSON.stringify([["13:22","13:22","09:10","15:40","09:10"],[false,true,false,false,true]]);
if(!twok) fail++;
console.log(`${twok?"✓":"✗"} 같은 결제 두 번 고르기: 이름이 조금 달라도 같은 결제, 시각이 다르면 다른 결제 (${JSON.stringify(tw)})`);
// 화면에 넣는 글 바꾸기(esc): 작은따옴표도 바꿔요 (2026-11 보안 점검)
ctx.__esc = `<img src=x onerror='a'>"&`;
// ui.js는 이 테스트에 안 불러서 esc 한 줄만 꺼내 돌려요
const escSrc = fs.readFileSync(path.join(__dirname, "..", "js", "ui.js"), "utf8").match(/^function esc\(s\)\{.*\}$/m)[0];
const es = vm.runInContext(`(()=>{ ${escSrc}; return esc(__esc); })()`, ctx);
const esok = es==="&lt;img src=x onerror=&#39;a&#39;&gt;&quot;&amp;";
if(!esok) fail++;
console.log(`${esok?"✓":"✗"} esc(): < > " ' & 를 모두 바꿔요 (${es})`);
// 기록 분류는 사전이 먼저: 다이소 → 생활 (예전엔 IBK 쿠폰 혜택 때문에 "쿠폰") (2026-11)
const dcat = vm.runInContext(`inferCat("다이소")`, ctx);
if(dcat!=="생활") fail++;
console.log(`${dcat==="생활"?"✓":"✗"} 다이소 기록 분류 → ${dcat}`);
// 새 달 넘어갈 때: 한 번도 넣은 적 없는 카드(입력 전)는 기록이 없어도 "입력 전" 그대로 (2026-11 1년 써 보기 테스트)
//   예전엔 "지난 값 유지"로 바뀌어서 👋 시작하기 "지난달 카드 사용액 넣기"가 저절로 ✓가 됐어요
const ro = vm.runInContext(`(()=>{ const keep={u:S.usage,l:S.last,s:S.lastSrc,p:S.perfMonth,t:S.testDate,r:S.rollover};
  S.usage=[]; S.last={"신한 나라사랑":0,"KB국민 나라사랑":120000}; S.lastSrc={"KB국민 나라사랑":"rough"}; S.perfMonth="2026-11"; S.testDate="2026-12-19";
  checkRollover(); const r=[lastBadge("신한 나라사랑"), lastBadge("KB국민 나라사랑"), S.last["KB국민 나라사랑"]];
  S.usage=keep.u; S.last=keep.l; S.lastSrc=keep.s; S.perfMonth=keep.p; S.testDate=keep.t; S.rollover=keep.r; return r; })()`, ctx);
const rook = JSON.stringify(ro)===JSON.stringify(["입력 전","지난 값 유지",120000]); if(!rook) fail++;
console.log(`${rook?"✓":"✗"} 새 달: 입력 전 카드는 입력 전 그대로, 넣은 카드는 지난 값 유지 (${JSON.stringify(ro)})`);

// 하나 나라사랑 PX 3만원 미만 30%: 하루 5천원·한 달 1만원 (HN-01, 2026-06-15 상품설명서, 2026-11 사용자 질문으로 확인).
//   하나로 PX 2만원씩 날마다 결제해서 기록하면: 11/2 5천원(하루 한도) → 같은 날 또 0원 → 11/3 5천원 → 11/4 0원(이번 달 1만원 끝) → 12/1 다시 5천원
const hpx = vm.runInContext(`(()=>{ const keep={u:S.usage,m:S.myCards,t:S.testDate}; S.myCards=["하나 나라사랑"]; S.usage=[];
  const got=[["2026-11-02",20000],["2026-11-02",10000],["2026-11-03",20000],["2026-11-04",20000],["2026-12-01",20000]].map(([d,a])=>{
    S.testDate=d; const w=recommend("PX "+a+"원").rank[0];
    S.usage.push({id:"h"+S.usage.length,date:d,card:w.card.name,place:"PX",cat:"PX",amount:a,value:w.total,items:w.combo.map(x=>({id:x.b.id,pool:x.b.pool||null,value:x.value})),counts:w.counts});
    recalcAll(); return w.total; });
  S.usage=keep.u; S.myCards=keep.m; S.testDate=keep.t; recalcAll(); return got; })()`, ctx);
const hpxok = JSON.stringify(hpx)==="[5000,0,5000,0,5000]"; if(!hpxok) fail++;
console.log(`${hpxok?"✓":"✗"} 하나 PX 30%: 하루 5천원·한 달 1만원 한도 (${JSON.stringify(hpx)})`);

console.log(`\n정답 테스트 ${cases.length}개 + 입력 해석 ${PARSE_CASES.length+1}개 중 실패 ${fail}개${skip?` · 공개 전 카드라 건너뜀 ${skip}개`:""}`);
process.exit(fail?1:0);
