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
  //   "user"   : 사용자가 직접 입력하거나 확인함 (가장 정확)
  //   "record" : 앱 가계부 기록으로 추정 (기록을 다 안 넣었으면 실제보다 작을 수 있음)
  //   "kept"   : 지난달 기록이 없어 그 전 값을 그대로 둠
  lastSrc:{},
  scoreMode:"value", // 추천 기준: value(체감 가치) / amount(금액만)
  noPoints:false, // IBK 현역병 인정 (장병내일준비적금 보유 또는 서류 제출)
  baseMonth:null, testDate:"", speak:true, budget:0, shinhanPay:"next20", usage:[]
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
function myCards(){ const o=S.myCards; const l=CARDS.filter(c=>!o || o.includes(c.name)); return l.length?l:CARDS; }
