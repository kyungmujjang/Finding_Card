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
  payApps:{},   // 혜택 조건이 되는 결제 앱을 쓰는지 (예: {kbpay:true}). 안 쓰면 그 앱 전용 혜택은 0원으로 계산
  service:{},   // 군 복무: 입대일·군 종류·직접 고친 전역일/진급일 (service.js). 기기에만 저장
  savings:{},   // 장병내일준비적금: 첫 납입 달·계좌별 한 달 납입액·금리 (savings.js). 기기에만 저장
  pay:{},       // 월급: 사용자가 고친 계급별 봉급 (pay.js)
  leave:{},     // 휴가: 받은 휴가·휴가 계획 (leave.js)
  selfdev:{},   // 자기개발비: 연 한도·지원 비율 (selfdev.js). 대상 표시는 기록마다 u.selfdev
  checklist:{}, // 전역 준비: 체크한 할 일 (checklist.js)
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
    document.getElementById("sync").textContent="내 계정에 저장 중";
  }catch(e){ dbDoc=null; }
}

function today(){
  if(S.testDate) return new Date(S.testDate+"T12:00:00");
  return new Date();
}

// 내가 가진 카드만 (설정에서 고르기)
// S.myCards가 비어 있으면(예전 사용자) 나라사랑카드 4장을 가진 것으로 봐요.
// 카드가 22장으로 늘어서 "전부"를 기본값으로 두면 안 가진 카드까지 비교하게 되거든요.
const DEFAULT_MINE = CARDS.filter(c=>c.group==="나라사랑").map(c=>c.name);
function myCards(){ const o=S.myCards || DEFAULT_MINE; const l=CARDS.filter(c=>o.includes(c.name)); return l.length?l:CARDS.filter(c=>DEFAULT_MINE.includes(c.name)); }

// ---------- 카드사 · 카드 종류 (처음 화면의 카드 고르기에서 써요) ----------
// 카드사 목록 (가나다 순). ready: 카드 데이터가 있어서 고를 수 있는지
function issuers(){ return ISSUER_INFO.map(i=>({...i, ready: CARDS.some(c=>c.issuer===i.name)})); }
// 카드사 아이콘: 공식 로고(logo)가 있으면 이미지, 없으면 약자 원형 배지
function issuerIcon(name){
  const i=ISSUER_INFO.find(x=>x.name===name) || {badge:name.slice(0,2), color:"var(--line)", ink:"var(--ink)"};
  if(i.logo) return `<img class="iicon" src="${esc(i.logo)}" alt="" width="32" height="32">`;
  const small = i.badge.length>=3 ? " s" : "";
  return `<span class="iicon${small}" style="background:${i.color};color:${i.ink}" aria-hidden="true">${esc(i.badge)}</span>`;
}
// 카드사·종류(체크/신용)에 해당하는 카드 목록
function cardsOf(issuer, kind){ return CARDS.filter(c=>c.issuer===issuer && (!kind || c.kind===kind)); }
// 카드 목록에 보여줄 이름: 나라사랑카드는 "나라사랑카드", 나머지는 짧은 이름
function pickLabel(c){ return c.group==="나라사랑" ? "나라사랑카드" : c.short; }
// 팩 선택 저장
function bindPackSelects(root){
  root.querySelectorAll("[data-pack]").forEach(sel=>sel.onchange=()=>{ S.packs=S.packs||{}; S.packs[sel.dataset.pack]=sel.value; changed(); });
}
