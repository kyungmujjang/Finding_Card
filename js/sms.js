// 맞후임 — 결제 문자 붙여넣기 (2026-11)
// 카드사가 보내는 승인 문자("신한체크승인 김*수 12,000원 11/05 13:22 GS25해군마트")를 붙여넣으면 가계부 기록으로 바꿔요.
//
// 왜 만들었나요
//   "이번 달 실적"·실적 채우기·기회비용은 모두 기록한 결제로만 알아요. 기록을 빠뜨리는 게 추천이 틀리는 가장 큰 원인이었어요.
//   카드사 데이터를 자동으로 가져오는 건 마이데이터 허가 사업이라 안 해요(CLAUDE.md "하지 않을 것").
//   대신 사용자가 직접 복사한 문자를 이 기기 안에서만 읽어요. 서버로 보내지 않아요.
//
// 어떻게 읽나요
//   카드사마다 문자 모양이 조금씩 달라서, 줄·띄어쓰기에 기대지 않고 조각을 하나씩 찾아서 지워 가요.
//     1. 카드사: 신한·하나·KB국민·IBK 중 맨 앞에 나온 것 (가진 카드만, parse.js cardOfIssuer)
//     2. 금액: "잔액·누적·한도" 뒤 금액은 먼저 지우고, 남은 것 중 첫 "○○원"
//     3. 날짜: "11/05" (오늘보다 한 달 넘게 뒤면 작년), 시각 "13:22"는 지우기만
//     4. 사용처: 위 조각과 "승인·일시불·체크·사용·이름(김*수)·카드 번호(1234)"를 지우고 남은 글자
//   취소 문자("승인취소")는 기록하지 않고 알려만 줘요 (어떤 기록을 지울지는 사용자가 골라요).
//   문자 모양이 바뀌어 사용처를 못 찾으면 "사용처 모름"으로 남겨요 — 기록 화면에서 고칠 수 있어요.
//   여러 문자를 한 번에 붙여넣어도 돼요. 입력창(<input>)은 줄바꿈을 지워서, 카드사 이름 + 승인/체크/카드 앞에서 나눠요.

const SMS_ISSUERS = [["신한카드", /신한/], ["하나카드", /하나/], ["KB국민카드", /KB|국민/i], ["IBK기업은행", /IBK|기업/i]];
// 한 문자가 시작하는 곳: [Web발신], 또는 "신한체크승인"·"KB국민체크(1234)"·"하나(1234)"·"IBK체크카드" 같은 머리
const SMS_HEAD = /(?:신한|하나|KB국민|KB|국민|IBK|기업)(?:\s?(?:체크|카드|신용))*\s?(?:\(\d{3,4}\))?\s?(?:승인|취소)?/i;

// 결제 문자처럼 보이는지 (카드사 이름 + 금액 + 날짜)
function smsLike(t){
  t=String(t||"");
  return /\d{1,2}\/\d{1,2}/.test(t) && /[\d,]{3,}\s*원/.test(t) && SMS_ISSUERS.some(([,re])=>re.test(t)) && /승인|사용|결제|일시불|체크/.test(t);
}
// 여러 문자 나누기: [Web발신]·빈 줄, 그리고 "카드사 + (카드 번호 또는 승인)" 머리 앞에서 (줄바꿈이 지워진 채 붙여넣은 경우)
//   "하나로마트"처럼 사용처에 카드사 이름이 있어도, 뒤에 (1234)·승인이 바로 안 오면 안 나눠요
const SMS_SPLIT = /(?=(?:신한|하나|KB국민|IBK)(?:체크|카드|신용|\s)*(?:\(\d{3,4}\)|승인))/gi;
function smsSplit(t){
  return String(t||"").split(/\[?Web발신\]?/i).flatMap(p=>p.split(/\n\s*\n/)).flatMap(p=>p.split(SMS_SPLIT))
    .map(x=>x.trim()).filter(x=>/\d{1,2}\/\d{1,2}/.test(x) && /원/.test(x));
}
// 문자 하나 읽기. base: 오늘 날짜(Date). 반환 {issuer, amount, date, place, cancel, raw} 또는 null(금액·날짜를 못 찾음)
function smsParseOne(raw, base){
  let t=" "+String(raw).replace(/\s+/g," ")+" ";
  const issuer=(SMS_ISSUERS.map(([n,re])=>({n, i:t.search(re)})).filter(x=>x.i>=0).sort((a,b)=>a.i-b.i)[0]||{}).n||null;
  const cancel=/취소/.test(t);
  const cut=re=>{ const m=t.match(re); if(m) t=t.replace(re," "); return m; };
  cut(SMS_HEAD);                                                       // 카드사 머리 (맨 앞 한 번만 — 사용처 "하나로마트"는 남겨요)
  t=t.replace(/(잔액|누적|한도|사용가능|이용가능)\s*:?\s*-?[\d,]+\s*원?/g," ");   // 금액처럼 보이지만 결제 금액이 아닌 것
  const am=cut(/([\d,]{1,12})\s*원/); if(!am) return null;
  const amount=+am[1].replace(/,/g,""); if(!(amount>0)) return null;
  const dm=cut(/(\d{1,2})\/(\d{1,2})/); if(!dm) return null;
  const day0=new Date(base.getFullYear(), base.getMonth(), base.getDate(), 12);
  const date=new Date(base.getFullYear(), +dm[1]-1, +dm[2], 12);
  if(date-day0>31*864e5) date.setFullYear(date.getFullYear()-1);
  if(isNaN(date)) return null;
  cut(/\d{1,2}:\d{2}(:\d{2})?/);
  t=t.replace(/\(\d{3,4}\)/g," ")                                      // 카드 끝 번호
     .replace(/\S*\*\S*?님?(?=\s|$|\d)/g," ")                           // 이름 (김*수, 김*수님)
     .replace(/\(?(일시불|할부\s*\d*\s*개월|\d+개월)\)?/g," ")
     .replace(/(승인취소|승인|취소|체크카드|체크|신용|사용|결제|해외|국내)(?=\s|$)/g," ")
     .replace(/[\[\]()]/g," ").replace(/\s+/g," ").trim();
  return {issuer, amount, date:iso(date), place:t||"사용처 모름", cancel, raw:String(raw).trim()};
}
function smsParse(text, base){ return smsSplit(text).map(x=>smsParseOne(x, base||today())).filter(Boolean); }

// ---------- 화면: 미리 보기 → 고른 것만 기록 ----------
// el: 그릴 곳 (카드 추천 탭 #result 또는 가계부 탭 붙여넣기 칸 아래). 이미 같은 날·같은 카드·같은 금액 기록이 있으면 "이미 있음"으로 꺼 둬요
function smsPreview(list, el){
  if(!el) return;
  if(!list.length){ el.innerHTML=`<p class="hint err">결제 문자를 못 읽었어요. 카드사 이름·금액·날짜가 있는 문자인지 확인해 주세요.</p>`; return; }
  const rows=list.map((s,i)=>{
    const card=s.issuer ? cardOfIssuer(s.issuer) : null;
    const dup=card && S.usage.some(u=>u.date===s.date && u.card===card && u.amount===s.amount);
    const why = s.cancel ? "취소 문자 — 지울 기록은 가계부에서 골라 주세요" : !card ? "내 카드에 없는 카드사" : dup ? "이미 있는 기록" : "";
    const on = !why;
    return `<label class="smsrow${on?"":" off"}"><input type="checkbox" data-sms="${i}"${on?" checked":""}${s.cancel||!card?" disabled":""}>`+
      `<span><b>${esc(s.place)}</b> · ${won(s.amount)}원<br><small>${md(s.date)} · ${esc(card?payName(card):(s.issuer||"카드사 모름"))}${why?` · ${esc(why)}`:""}</small></span></label>`;
  }).join("");
  el.innerHTML=`<div class="smsbox"><div class="ddh"><b>📋 결제 문자 ${list.length}건</b></div>${rows}<button type="button" class="pay" id="smsSave">고른 기록 저장</button></div>`;
  const pick=()=>[...el.querySelectorAll("[data-sms]")].filter(x=>x.checked && !x.disabled).map(x=>list[+x.dataset.sms]);
  const btn=el.querySelector("#smsSave");
  const sync=()=>{ btn.disabled=!pick().length; };
  el.querySelectorAll("[data-sms]").forEach(x=>x.onchange=sync); sync();
  btn.onclick=()=>{
    const ps=pick(); if(!ps.length) return;
    const ids=[];
    for(const s of ps){ const id=newId(); ids.push(id);
      S.usage.push({id, date:s.date, card:cardOfIssuer(s.issuer), place:s.place, cat:inferCat(s.place), amount:s.amount, value:0, items:[], memo:"결제 문자", sms:true}); }
    if(S.baseMonth===null) S.baseMonth=ps.map(s=>s.date).sort()[0].slice(0,7);
    recalcAll(); save(); renderAll();
    const got=S.usage.filter(u=>ids.includes(u.id)).reduce((t,u)=>t+(u.value||0),0);
    el.innerHTML=`<div class="alert ok recdone"><span aria-hidden="true">✓</span> <span>결제 문자 ${ps.length}건을 기록했어요${got?`. 혜택 ${won(got)}원`:""}.</span><button type="button" class="ddlink" id="smsUndo">되돌리기</button></div>`;
    el.querySelector("#smsUndo").onclick=()=>{ S.usage=S.usage.filter(u=>!ids.includes(u.id)); recalcAll(); save(); renderAll(); el.innerHTML=""; };
    const q=$("q"); if(q && smsLike(q.value)){ q.value=""; if(typeof syncClr==="function") syncClr(); }
    const ta=$("sms-text"); if(ta) ta.value="";
  };
}
// 가계부 탭 "📋 결제 문자로 기록" 칸 (index.html #sms-text): 붙여넣으면 바로 미리 보기
function bindSmsBox(){
  const ta=$("sms-text"), out=$("sms-out"); if(!ta || !out || ta._bound) return; ta._bound=true;
  const go=()=>{ const v=ta.value.trim(); if(!v){ out.innerHTML=""; return; } smsPreview(smsParse(v), out); };
  ta.addEventListener("input", ()=>{ clearTimeout(ta._t); ta._t=setTimeout(go, 250); });
}
