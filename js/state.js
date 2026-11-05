// 맞후임 — 설정과 결제 기록 저장
// S 안에 설정과 기록(S.usage)이 들어 있어요. Claude 계정 저장이 없으면 이 기기(localStorage)에 저장해요.

// ---------- 상태 (기본값은 가상의 프로필) ----------
const DEFAULT = {
  // 군 급여 은행: 처음엔 비워 둬요. 예전엔 "KB"가 기본값이라 고르지 않은 사람도 KB 급여이체 혜택(실적 면제 등)으로
  //   계산되고 설정·처음 화면에 "KB국민은행"이 골라져 있었어요 (2026-11 한 달 써 보기 테스트에서 발견)
  salary:"",
  last:{"신한 나라사랑":0,"하나 나라사랑":0,"KB국민 나라사랑":0,"IBK 나라사랑":0},
  base:{"신한 나라사랑":0,"하나 나라사랑":0,"KB국민 나라사랑":0,"IBK 나라사랑":0},
  myCards:null,   // 가진 카드 (null이면 전부)
  ibkSoldier:true, // 예전 "IBK 현역병 인정" 체크칸 값. 2026-11부터 안 써요 (calc.js soldierAt) — 백업 파일 모양이 안 바뀌게 남겨 둬요
  // 지난달 실적 값이 어디서 왔는지 카드별로 기록 (rollover.js의 lastSrc 참고)
  //   "user"   : 사용자가 직접 입력함 (가장 정확)
  //   "accepted": 새 달 확인 상자에서 기록 합계를 그대로 두고 "확인했어요"만 누름 (화면에선 "확인됨", 기록 믿음 판단엔 안 씀)
  //   "rough"  : 처음 화면에서 "10~20만원"처럼 구간으로 고름 (구간 아래 끝 금액, 화면에선 "대략", 기록 믿음 판단엔 안 씀)
  //   "record" : 앱 가계부 기록으로 추정 (기록을 다 안 넣었으면 실제보다 작을 수 있음)
  //   "kept"   : 지난달 기록이 없어 그 전 값을 그대로 둠
  lastSrc:{},
  scoreMode:"value", // 추천 기준: value(체감 가치) / amount(금액만)
  useModel:true,     // 내 기록으로 추천 살짝 조정 (model.js, 기기 안에서만 계산)
  noPoints:false, // IBK 현역병 인정 (장병내일준비적금 보유 또는 서류 제출)
  baseMonth:null, testDate:"", speak:true, budget:0, shinhanPay:"next20",
  service:{},   // 군 복무: 입대일·군 종류·직접 고친 전역일/진급일 (service.js). 기기에만 저장
  savings:{},   // 장병내일준비적금: 첫 납입 달·계좌별 한 달 납입액·금리 (savings.js). 기기에만 저장
  pay:{},       // 월급: 사용자가 고친 계급별 봉급 (pay.js)
  goal:{},      // 전역 때 목돈: 지금 모아 둔 돈·한 달에 쓰는 돈 (goal.js)
  leave:{},     // 휴가: 받은 휴가·휴가 계획 (leave.js)
  checklist:{}, // 전역 준비: 체크한 할 일 (checklist.js)
  quests:{},    // 퀘스트: 단계 체크·완료·숨김 (quests.js)
  // nick: 부를 이름(처음 화면·설정), toneMode: 말투 "rank"(계급 따라, 기본)|"plain"(해요체) — tone.js
  discount:{},  // 장병 할인업소: 고른 지역·분류 (discounts.js)
  mapApp:"naver", // 할인업소 🗺️ 지도 버튼으로 열 지도 앱: naver(네이버 지도) | kakao(카카오맵)
  // salaryAccts: 군 급여 받는 계좌 [{bank, amount}] 최대 2개 (state.js salaryAcctsOf). 처음엔 없어서 예전 salary 하나로 봐요
  usage:[]
};
let S = loadLocal();
function loadLocal(){ try{ const s=JSON.parse(localStorage.getItem("card-reco")||"null"); if(s) return {...DEFAULT,...s}; }catch(e){} return structuredClone(DEFAULT); }
const newId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
function fixIds(){ S.usage.forEach(u=>{ if(!u.id) u.id=newId(); }); if(!S.shinhanPay || S.shinhanPay==="unknown") S.shinhanPay="next20";
  const same=(o,a)=>o && o["신한 나라사랑"]===a[0] && o["하나 나라사랑"]===a[1] && o["KB국민 나라사랑"]===a[2];
  if(same(S.last,[300000,200000,150000])) S.last={...DEFAULT.last};
  if(same(S.base,[120000,195000,120000])) S.base={...DEFAULT.base}; }
let dbDoc=null, saving=Promise.resolve(), saveTimer=null;
function save(){
  S._saved=Date.now();   // 언제 저장했는지 — 앱에선 앱 저장소와 비교해서 더 최근 것을 써요 (boot.js restoreFromNative)
  const json=JSON.stringify(S);
  try{ localStorage.setItem("card-reco", json); }catch(e){}
  // 앱(iOS·안드로이드)일 때만 앱 전용 저장소에도 (boot.js nativePrefs). 기다리지 않고 보내요
  try{ const P=typeof nativePrefs==="function" ? nativePrefs() : null; if(P) P.set({key:"card-reco", value:json}).catch(()=>{}); }catch(e){}
  if(!dbDoc) return;
  clearTimeout(saveTimer);
  saveTimer=setTimeout(()=>{ saving = saving.then(()=>dbDoc.set(JSON.parse(JSON.stringify(S)))).catch(()=>{}); },400);
}
async function connectDb(){
  try{
    if(!window.claude || !window.claude.use) return;
    const [db,user] = await Promise.all([window.claude.use("db"), window.claude.use("user")]);
    if(!db || !user) return;
    const id = await user.id(); if(!id) return;
    dbDoc = db.doc("data/users/"+id+"/state");
    const snap = await dbDoc.get();
    if(snap.exists){ S = {...DEFAULT, ...snap.data()}; fixIds(); checkRollover(); recalcAll(); save(); renderAll(); }
    else save();
  }catch(e){ dbDoc=null; }
}

function today(){
  if(S.testDate) return new Date(S.testDate+"T12:00:00");
  return new Date();
}

// 내가 가진 카드만 (설정에서 고르기)
// S.myCards가 비어 있으면(예전 사용자) 나라사랑카드 4장을 가진 것으로 봐요.
// (가진 카드만 비교해야 해서, 고른 게 없을 때만 4장 전부로 봐요)
const DEFAULT_MINE = CARDS.filter(c=>c.group==="나라사랑").map(c=>c.name);
function myCards(){ const o=S.myCards || DEFAULT_MINE; const l=CARDS.filter(c=>o.includes(c.name)); return l.length?l:CARDS.filter(c=>DEFAULT_MINE.includes(c.name)); }

// ---------- 카드사 아이콘 (처음 화면의 카드 고르기·내 카드에서 써요) ----------
// 카드사 아이콘: 공식 로고(logo)가 있으면 이미지, 없으면 약자 원형 배지
function issuerIcon(name){
  const i=ISSUER_INFO.find(x=>x.name===name) || {badge:name.slice(0,2), color:"var(--line)", ink:"var(--ink)"};
  if(i.logo) return `<img class="iicon" src="${esc(i.logo)}" alt="" width="32" height="32">`;
  const small = i.badge.length>=3 ? " s" : "";
  return `<span class="iicon${small}" style="background:${i.color};color:${i.ink}" aria-hidden="true">${esc(i.badge)}</span>`;
}
// ---------- 군 급여 받는 은행 ----------
// 2026-11 바뀐 구조 (사용자 확인): 군 급여는 **그달 계급의 봉급에서 장병내일준비적금을 뺀 나머지**가 고른 은행 한 곳으로 들어와요.
//   그래서 금액을 묻지 않고 은행만 골라요. 들어오는 돈은 pay.js payInfo가 계산해요 (봉급표 − 적금).
//   S.salaryAccts = [{bank:"신한", amount:0}]   amount 0 = "나머지 전부" (예전에 두 계좌·금액을 넣어 둔 사람은 저장할 때까지 그대로 읽어요)
//   bank 값은 CARDS의 bank(KB·하나·신한·IBK)와 같아요. "기타"는 나라사랑카드가 없는 다른 은행이에요.
// 예전 설정(S.salary 하나)만 있는 사람은 그 은행 하나로 봐요 (salaryAcctsOf).
// 급여이체 조건 혜택은 "그 카드의 은행으로 급여를 받는지"만 봐요.
const SALARY_BANKS = [["KB","KB국민은행"],["하나","하나은행"],["신한","신한은행"],["IBK","IBK기업은행"],["기타","다른 은행"]];
const SALARY_MAX = 2;   // 예전 데이터(두 계좌)를 읽을 때만 써요. 화면에선 한 곳만 골라요
function salaryAcctsOf(){
  if(Array.isArray(S.salaryAccts)) return S.salaryAccts.filter(a=>a && a.bank).slice(0,SALARY_MAX);
  return S.salary ? [{bank:S.salary, amount:0}] : [];
}
function salaryBanks(){ return salaryAcctsOf().map(a=>a.bank); }
function salaryBankLabel(b){ return (SALARY_BANKS.find(x=>x[0]===b)||[b,b])[1]; }
// 저장: 예전 코드가 S.salary를 읽어도 되게 첫 번째 은행을 같이 적어 둬요
function setSalaryAccts(list){
  S.salaryAccts=list.filter(a=>a.bank).slice(0,SALARY_MAX);
  S.salary=(S.salaryAccts[0]||{}).bank||"";
}
// 입력 칸 (처음 화면·설정에서 같이 써요). p: id 앞에 붙일 글자
//   opt.savings: 장병내일준비적금 한 달 납입액도 같이 물어봐요 (처음 화면). 설정에선 적금을 가계부 💰 칸에서 고쳐요
function salaryFormHtml(p, opt={}){
  const bank=(salaryAcctsOf()[0]||{}).bank||"";
  const sv=S.savings||{}, sum=(+sv.a1||0)+(+sv.a2||0);
  // 고르는 칸(option)은 말투가 안 바뀌어서(tone.js TONE_SKIP) "모르겠어요"로 두면 옆 버튼("안 넣습니다")과 말투가 섞여요 → 말투 없는 "잘 모름"
  return `<div class="salrow one"><label>급여 받는 은행<select id="${p}Bank0"><option value="">잘 모름</option>${SALARY_BANKS.map(([v,l])=>`<option value="${v}" ${bank===v?"selected":""}>${l}</option>`).join("")}</select></label></div>
    ${opt.savings?`<div class="salsv"><b>장병내일준비적금 한 달에</b>
      <div class="chips salsvc">${[[0,"안 넣어요"],[550000,"55만원 (최대)"]].map(([v,l])=>`<button type="button" data-salsv="${v}" class="${sum===v&&(v||sv.a1!=null)?"on":""}">${l}</button>`).join("")}</div>
      <label class="ppki">직접 넣기 (원)<input type="number" inputmode="numeric" min="0" max="550000" step="50000" id="${p}Sv" value="${sum||""}" placeholder="5만원 단위"></label></div>`:""}`;
}
function bindSalaryForm(p){
  document.querySelectorAll("[data-salsv]").forEach(b=>b.onclick=()=>{
    const i=$(p+"Sv"); if(i) i.value=+b.dataset.salsv||"";
    document.querySelectorAll("[data-salsv]").forEach(x=>x.classList.toggle("on", x===b));
  });
}
function readSalaryForm(p){
  const b=$(p+"Bank0");
  return b && b.value ? [{bank:b.value, amount:0}] : [];
}
// 처음 화면의 적금 납입액 저장: 합계를 계좌 2개로 나눠요 (2025년부터 계좌당 30만원까지 → 앞 계좌 30만 + 나머지)
function readSalarySavings(p){
  const i=$(p+"Sv"); if(!i) return;
  const on=document.querySelector("[data-salsv].on");
  if(i.value==="" && !on) return;                                   // 안 고르면 그대로 (가계부 적금 칸에서 넣어요)
  const total=Math.max(0, Math.min(550000, Math.round((+i.value||0)/50000)*50000));
  const per = typeof savingsLimitAt==="function" ? (savingsLimitAt(iso(today()).slice(0,7))||{perAcct:300000}).perAcct : 300000;
  S.savings={...(S.savings||{}), a1:Math.min(total, per), a2:Math.max(0, total-per)};
}

