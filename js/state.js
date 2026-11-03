// 어떤 카드 낼까 — 설정과 결제 기록 저장
// S 안에 설정과 기록(S.usage)이 들어 있어요. Claude 계정 저장이 없으면 이 기기(localStorage)에 저장해요.

// ---------- 상태 (기본값은 가상의 프로필) ----------
const DEFAULT = {
  salary:"KB",
  last:{"신한 나라사랑":0,"하나 나라사랑":0,"KB국민 나라사랑":0,"IBK 나라사랑":0},
  base:{"신한 나라사랑":0,"하나 나라사랑":0,"KB국민 나라사랑":0,"IBK 나라사랑":0},
  myCards:null,   // 가진 카드 (null이면 전부)
  ibkSoldier:true,
  // 지난달 실적 값이 어디서 왔는지 카드별로 기록 (rollover.js의 lastSrc 참고)
  //   "user"   : 사용자가 직접 입력함 (가장 정확)
  //   "accepted": 새 달 확인 상자에서 기록 합계를 그대로 두고 "확인했어요"만 누름 (화면에선 "확인됨", 기록 믿음 판단엔 안 씀)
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
  try{ localStorage.setItem("card-reco", JSON.stringify(S)); }catch(e){}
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
// ---------- 군 급여 받는 계좌 (최대 2개) ----------
// 군 급여는 두 계좌로 나눠 받을 수 있어서, 은행과 금액을 2개까지 적어요.
//   S.salaryAccts = [{bank:"KB", amount:900000}, {bank:"신한", amount:0}]   amount 0(비움) = "나머지 전부"
//   bank 값은 CARDS의 bank(KB·하나·신한·IBK)와 같아요. "기타"는 나라사랑카드가 없는 다른 은행이에요.
// 예전 설정(S.salary 하나)만 있는 사람은 그 은행 하나로 봐요 (salaryAcctsOf).
// 급여이체 조건 혜택은 "그 카드의 은행으로 급여를 받는지"만 봐요. 금액 조건이 있는 혜택은 지금 데이터에 없어요.
const SALARY_BANKS = [["KB","KB국민은행"],["하나","하나은행"],["신한","신한은행"],["IBK","IBK기업은행"],["기타","다른 은행"]];
const SALARY_MAX = 2;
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
// 처음엔 1개만 보이고, "+ 계좌 추가"를 누르면 2번째 칸이 나와요 (이미 2개를 넣어 둔 사람은 처음부터 2개).
// 2번째 칸은 숨겨 두기만 하고 그려 두어요 → bindSalaryForm이 화면을 다시 그리지 않고 보였다 숨겼다 해요
function salaryFormHtml(p){
  const a=salaryAcctsOf(), two=a.length>1;
  const row=i=>{ const x=a[i]||{bank:"",amount:0};
    return `<div class="salrow" id="${p}Row${i}"${i&&!two?" hidden":""}><label>${SALARY_MAX>1?`${i+1}번째 `:""}계좌 은행<select id="${p}Bank${i}"><option value="">${i?"없음":"모르겠어요·안 넣기"}</option>${SALARY_BANKS.map(([v,l])=>`<option value="${v}" ${x.bank===v?"selected":""}>${l}</option>`).join("")}</select></label>
      <label>한 달에 들어오는 돈 <small>비우면 ${i?"나머지 전부":"전부"}</small><input type="number" inputmode="numeric" min="0" step="10000" id="${p}Amt${i}" value="${+x.amount||""}" placeholder="예: 600000"></label>
      ${i?`<button type="button" class="ddx salx" id="${p}Del${i}">✕ 이 계좌 빼기</button>`:""}</div>`; };
  return [...Array(SALARY_MAX).keys()].map(row).join("")
    + `<button type="button" class="ddlink" id="${p}AddAcct"${two?" hidden":""}>+ 급여 계좌 추가 (두 계좌로 나눠 받을 때)</button>`;
}
function bindSalaryForm(p){
  const add=$(p+"AddAcct"), row=$(p+"Row1"), del=$(p+"Del1");
  if(add && row) add.onclick=()=>{ row.hidden=false; add.hidden=true; $(p+"Bank1").focus(); };
  // 빼기: 칸을 비우고 숨겨요. 실제 저장은 "저장"·"다음"을 누를 때 (readSalaryForm이 빈 칸은 건너뛰어요)
  if(del && row) del.onclick=()=>{ $(p+"Bank1").value=""; $(p+"Amt1").value=""; row.hidden=true; if(add) add.hidden=false; };
}
function readSalaryForm(p){
  const out=[];
  for(let i=0;i<SALARY_MAX;i++){ const b=$(p+"Bank"+i); if(b && b.value) out.push({bank:b.value, amount:Math.max(0,+$(p+"Amt"+i).value||0)}); }
  // 같은 은행을 두 번 고르면 하나로 합쳐요
  const m={}; out.forEach(x=>{ m[x.bank]=m[x.bank] ? {bank:x.bank, amount:(m[x.bank].amount||0)+(x.amount||0)} : x; });
  return Object.values(m);
}

