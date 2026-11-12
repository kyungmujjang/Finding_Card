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

// "하나"·"기업"·"국민"은 평소 말에도 많이 나와서("하나만 사는데", "기업 면접") 카드 낱말이 붙었을 때만 카드사로 봐요.
//   예전엔 /하나/만 봐서 카톡 대화 "하나 사는데 3만원 결제했어"가 하나카드 결제 알림으로 받은 함에 들어갔어요 (2026-11 점검).
//   "하나로마트"도 이제 카드사로 안 봐요 (사용처로 남아요). 안드로이드 PayNotiService.CARD와 같게 고쳐요
const SMS_ISSUERS = [["신한카드", /신한/], ["하나카드", /하나\s?(?:카드|체크|신용|\(|\d|Pay|페이|머니)/i],
  ["KB국민카드", /KB|국민\s?(?:카드|체크|신용|\()/i], ["IBK기업은행", /IBK|기업\s?(?:은행|카드|체크|신용|\()/i]];
// IBK 나라사랑카드는 BC카드 망이라 결제 알림이 "BC카드"(페이북)로 올 수 있어요. 위 넷이 하나도 없을 때만 IBK로 봐요.
//   다른 BC카드를 쓰는 사람이면 미리 보기에서 IBK로 보이니 체크를 풀면 돼요
const SMS_BC = /BC카드|비씨카드|(^|[^A-Z])BC(?![A-Z])/i;
// 결제가 아닌 카드사 안내(청구·결제 예정·명세서·광고)는 받은 함에 안 넣어요. 안드로이드 PayNotiService.NOT_PAY와 같게
const SMS_NOT_PAY = /결제\s*예정|결제일|청구\s*(금액|예정|서)|명세서|이용대금|출금\s*예정|광고|이벤트|혜택\s*안내/;
// 한 문자가 시작하는 곳: [Web발신], 또는 "신한체크승인"·"KB국민체크(1234)"·"하나(1234)"·"IBK체크카드" 같은 머리
//   카드 끝 번호는 "(1234)"·"(1*2*)", 괄호 없이 붙은 "KB국민카드1234승인"도 지워요 (예전엔 사용처가 "1234 스타벅스"가 됐어요)
const SMS_HEAD = /(?:신한|하나|KB국민|KB|국민|IBK|기업|BC|비씨)(?:\s?(?:체크|카드|신용|은행|Pay|페이))*\s?(?:\([\d*]{3,4}\)|\d{4}(?=\s?(?:승인|취소)))?\s?(?:해외)?(?:승인|취소)?/i;

// 결제 문자처럼 보이는지 (카드사 이름 + 금액 + 날짜)
function smsLike(t){
  t=String(t||"");
  return smsHasDate(t) && /[\d,]{3,}\s*원/.test(t) && (SMS_ISSUERS.some(([,re])=>re.test(t)) || SMS_BC.test(t)) && /승인|사용|결제|일시불|체크/.test(t);
}
// 날짜 모양: "11/05", 시각이 바로 붙은 "11.05 13:22", "11월 5일" (카드사 앱 알림은 "/"를 안 쓰기도 해요)
//   "11.05"는 금액·할인율(1.5%)과 헷갈려서 뒤에 시각이 올 때만 날짜로 봐요
const SMS_DATE_RES = [/(\d{1,2})\/(\d{1,2})/, /(\d{1,2})\.(\d{1,2})(?=\.?\s*\d{1,2}:\d{2})/, /(\d{1,2})월\s*(\d{1,2})일/];
const smsHasDate = t => SMS_DATE_RES.some(re=>re.test(t));
// 여러 문자 나누기: [Web발신]·빈 줄, 그리고 "카드사 + (카드 번호 또는 승인)" 머리 앞에서 (줄바꿈이 지워진 채 붙여넣은 경우)
//   "하나로마트"처럼 사용처에 카드사 이름이 있어도, 뒤에 (1234)·승인이 바로 안 오면 안 나눠요
const SMS_SPLIT = /(?=(?:신한|하나|KB국민|IBK)(?:체크|카드|신용|\s)*(?:\(\d{3,4}\)|승인))/gi;
//   loose: 날짜가 없어도 남겨요 (결제 알림 받은 함: 알림이 온 날을 쓸 수 있어서)
function smsSplit(t, loose){
  return String(t||"").split(/\[?Web발신\]?/i).flatMap(p=>p.split(/\n\s*\n/)).flatMap(p=>p.split(SMS_SPLIT))
    .map(x=>x.trim()).filter(x=>(loose || smsHasDate(x)) && /원/.test(x));
}
// 문자 하나 읽기. base: 오늘 날짜(Date). 반환 {issuer, amount, date, place, cancel, raw} 또는 null(금액·날짜를 못 찾음)
//   loose: 날짜가 없으면 base 날짜로 넣고 noDate:true (카드사 앱 알림 "KB Pay 결제 12,000원 스타벅스"처럼 날짜 없는 것)
function smsParseOne(raw, base, loose){
  let t=" "+String(raw).replace(/\s+/g," ")+" ";
  const issuer=(SMS_ISSUERS.map(([n,re])=>({n, i:t.search(re)})).filter(x=>x.i>=0).sort((a,b)=>a.i-b.i)[0]||{}).n || (SMS_BC.test(t) ? "IBK기업은행" : null);
  const cancel=/취소/.test(t);
  const cut=re=>{ const m=t.match(re); if(m) t=t.replace(re," "); return m; };
  cut(SMS_HEAD);                                                       // 카드사 머리 (맨 앞 한 번만 — 사용처 "하나로마트"는 남겨요)
  t=t.replace(/(잔액|누적|한도|사용가능|이용가능)\s*:?\s*-?[\d,]+\s*원?/g," ");   // 금액처럼 보이지만 결제 금액이 아닌 것
  // 이름표가 붙은 모양(카톡 알림톡 "◆ 사용금액 : 7,980원 - 가맹점명 : 국군복지단(WA마트) - 거래시간 : 10/21 17:23")은
  //   이름표로 먼저 읽어요. 이름표 없이 읽으면 "사용금액 : - 손님명 : …" 같은 글자가 사용처가 됐어요 (2026-11-06 하나카드 알림톡)
  const lab=(names, val)=>t.match(new RegExp("(?:"+names+")\\s*[:：]\\s*"+val));
  const labPlace=lab("가맹점명|가맹점|이용가맹점|사용처|이용처|사용장소", "([^◆\\n]+?)(?=\\s+-\\s|\\s*◆|\\s*(?:거래|이용|승인|사용)\\S*\\s*[:：]|\\s*$)");
  const labAmt=lab("사용금액|승인금액|이용금액|결제금액|거래금액", "(-?[\\d,]{1,12})\\s*원");
  if(labAmt) t=t.replace(labAmt[0]," ");
  const am=labAmt || cut(/([\d,]{1,12})\s*원/); if(!am) return null;
  const amount=+am[1].replace(/,/g,""); if(!(amount>0)) return null;
  let dm=null; for(const re of SMS_DATE_RES){ dm=cut(re); if(dm) break; }
  if(dm && !(+dm[1]>=1 && +dm[1]<=12 && +dm[2]>=1 && +dm[2]<=31)) return null;   // 13/45 같은 건 날짜가 아니에요
  if(!dm && !loose) return null;
  const day0=new Date(base.getFullYear(), base.getMonth(), base.getDate(), 12);
  const date=dm ? new Date(base.getFullYear(), +dm[1]-1, +dm[2], 12) : day0;
  if(date-day0>31*864e5) date.setFullYear(date.getFullYear()-1);
  if(isNaN(date)) return null;
  const tm=cut(/(\d{1,2}):(\d{2})(:\d{2})?/);                               // 시각: 같은 결제 알림을 가를 때 써요 (smsTwice)
  const time=tm && +tm[1]<24 ? String(+tm[1]).padStart(2,"0")+":"+tm[2] : "";
  t=t.replace(/\(\d{3,4}\)/g," ")                                      // 카드 끝 번호
     .replace(/\S*\*\S*?님?(?=\s|$|\d)/g," ")                           // 이름 (김*수, 김*수님)
     .replace(/\(?(일시불|할부\s*\d*\s*개월|\d+개월)\)?/g," ")
     .replace(/(승인취소|승인|취소|체크카드|체크|신용|사용|결제완료|결제|완료|해외|국내)(?=\s|$)/g," ")
     .replace(/(^|\s)[|·•:-](?=\s|$)/g," ")                             // 앱 알림의 칸 나눔 기호 "12,000원 | 스타벅스"
     .replace(/[\[\]()]/g," ").replace(/\s+/g," ").trim();
  const place = labPlace ? labPlace[1].trim() : t;
  return {issuer, amount, date:iso(date), place:place||"사용처 모름", cancel, raw:String(raw).trim(), ...(time?{time}:{}), ...(dm?{}:{noDate:true})};
}
function smsParse(text, base, loose){ return smsSplit(text, loose).map(x=>smsParseOne(x, base||today(), loose)).filter(Boolean); }

// ---------- 화면: 미리 보기 → 고른 것만 기록 ----------
// el: 그릴 곳 (카드 추천 탭 #result 또는 가계부 탭 붙여넣기 칸 아래). 이미 같은 날·같은 카드·같은 금액 기록이 있으면 "이미 있음"으로 꺼 둬요
//   opts.raw    : 결제처럼 보였지만 못 읽은 알림 글 (펼치면 원문이 보여요. 문구가 바뀐 카드사를 알아채려고)
//   opts.title  : 머리줄 이름 (기본 "결제 문자")
//   opts.onSaved: 저장한 뒤 부를 함수 (결제 알림 받은 함을 비울 때)
//   같은 결제가 카드사 앱 알림과 문자 알림으로 두 번 오면(같은 날·카드·금액, 둘 다 시각이 있으면 시각까지 — smsTwice) 두 번째는 "같은 결제"로 꺼 둬요
// 같은 결제가 두 번 온 것(카드사 앱 알림 + 문자, 문자 앱 묶음 알림에 또 들어온 것) 고르기 (2026-11 점검)
//   같은 날·같은 카드·같은 금액이고, 둘 다 시각이 있으면 시각까지 같을 때만 "같은 결제"예요.
//   예전엔 사용처 이름까지 봐서 ① 앱 알림 "GS25 해군마트"·문자 "GS25해군마트"처럼 이름이 조금 다르면 둘 다 체크됐고(두 번 기록)
//   ② 같은 날 스타벅스 4,500원을 9시·3시에 두 번 산 진짜 두 결제는 두 번째를 "같은 결제"로 꺼 버렸어요.
//   반환: 앞에 나온 것과 같은 결제면 true (순수 함수, 테스트 있음)
function smsTwice(list, cardOf){
  const seen=[];
  return list.map(s=>{
    const card=s.issuer ? cardOf(s.issuer) : null;
    const same=seen.some(x=>x.date===s.date && x.card===card && x.amount===s.amount && x.cancel===!!s.cancel && (!x.time || !s.time || x.time===s.time));
    seen.push({date:s.date, card, amount:s.amount, time:s.time||"", cancel:!!s.cancel});
    return same;
  });
}
// 날짜 없는 글(카톡 대화일 수 있어요)은 사용처를 제대로 못 읽어서("신한으로 3만원 결제했어" → "으로 결제했어")
//   미리 보기에선 원문 앞부분을 따옴표로 보여줘요. 체크하고 저장하면 기록엔 읽은 사용처가 들어가요 (가계부에서 고칠 수 있어요)
const smsShort = t => { t=String(t||"").replace(/\s+/g," ").trim(); return t.length>24 ? t.slice(0,24)+"…" : t; };
function smsPreview(list, el, opts={}){
  if(!el) return;
  const raw=opts.raw||[], title=opts.title||"결제 문자";
  if(!list.length && !raw.length){ el.innerHTML=`<p class="hint err">결제 문자를 못 읽었어요. 카드사 이름·금액·날짜가 있는 문자인지 확인해 주세요.</p>`; return; }
  const twiceAt=smsTwice(list, cardOfIssuer);
  const rows=list.map((s,i)=>{
    const card=s.issuer ? cardOfIssuer(s.issuer) : null;
    const twice=twiceAt[i];
    // 이미 기록한 것: 문자·알림으로 기록한 건 시각(time)도 남겨서, 같은 날 같은 금액을 다른 시각에 또 산 건 "이미 있음"으로 안 꺼요
    const dup=card && S.usage.some(u=>u.date===s.date && u.card===card && u.amount===s.amount && (!u.time || !s.time || u.time===s.time));
    const why = s.cancel ? "취소 문자 — 지울 기록은 가계부에서 골라 주세요" : !card ? "내 카드에 없는 카드사" : dup ? "이미 있는 기록" : twice ? "같은 결제 알림" : s.untrusted ? "⚠ 카드사·문자 앱이 아닌 곳에서 온 알림" : s.guess ? "⚠ 날짜 없는 글 · 알림 온 날로" : "";
    const on = !why;
    return `<label class="smsrow${on?"":" off"}"><input type="checkbox" data-sms="${i}"${on?" checked":""}${s.cancel||!card?" disabled":""}>`+
      `<span><b>${esc(s.guess ? "“"+smsShort(s.raw)+"”" : s.place)}</b> · ${won(s.amount)}원<br><small>${md(s.date)} · ${esc(card?payName(card):(s.issuer||"카드사 모름"))}${why?` · ${esc(why)}`:""}</small></span></label>`;
  }).join("");
  const rawHtml = raw.length ? `<details class="fold"><summary>못 읽은 알림 ${raw.length}건</summary><ul class="notes">${raw.map(t=>`<li>${esc(t)}</li>`).join("")}</ul></details>` : "";
  el.innerHTML=`<div class="smsbox"><div class="ddh"><b>${esc(title)} ${list.length}건</b></div>${rows}${rawHtml}`+
    `<button type="button" class="pay" id="smsSave">${list.length?"고른 기록 저장":"확인"}</button></div>`;
  const pick=()=>[...el.querySelectorAll("[data-sms]")].filter(x=>x.checked && !x.disabled).map(x=>list[+x.dataset.sms]);
  const btn=el.querySelector("#smsSave");
  const sync=()=>{ btn.disabled=list.length>0 && !pick().length && !opts.onSaved; };
  el.querySelectorAll("[data-sms]").forEach(x=>x.onchange=sync); sync();
  btn.onclick=()=>{
    const ps=pick();
    if(!ps.length){ if(opts.onSaved) opts.onSaved([]); el.innerHTML=""; return; }   // 받은 함: 고른 게 없으면 확인만 하고 비워요
    const ids=[];
    for(const s of ps){ const id=newId(); ids.push(id);
      S.usage.push({id, date:s.date, card:cardOfIssuer(s.issuer), place:s.place, cat:inferCat(s.place), amount:s.amount, value:0, items:[], memo:opts.memo||"결제 문자", sms:true, ...(s.time?{time:s.time}:{})}); }
    if(S.baseMonth===null) S.baseMonth=ps.map(s=>s.date).sort()[0].slice(0,7);
    recalcAll(); save(); renderAll();
    if(opts.onSaved) opts.onSaved(ids);
    const got=S.usage.filter(u=>ids.includes(u.id)).reduce((t,u)=>t+(u.value||0),0);
    el.innerHTML=`<div class="alert ok recdone"><span aria-hidden="true">✓</span> <span>${esc(title)} ${ps.length}건을 기록했어요${got?`. 혜택 ${won(got)}원`:""}.</span><button type="button" class="ddlink" id="smsUndo">되돌리기</button></div>`;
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

// ---------- 📲 결제 알림 받은 함 (2026-11) ----------
// 결제 알림을 자동으로 받아서, 사용자가 확인하고 저장하게 모아 둬요. 몰래 기록하지 않아요.
//   - 안드로이드 앱: 알림 접근 권한을 켜면 PayNotiService(app/android)가 결제처럼 보이는 알림만 폰 안에 모아 두고,
//     앱을 열 때·다시 볼 때 PayNoti.drain()으로 가져와요. 카드사 앱 알림과 문자 앱 알림(카드사 문자 내용) 둘 다.
//     문자 읽기 권한(READ_SMS)은 Google Play가 가계부 앱에 허락하지 않아서 안 써요.
//   - 아이폰 앱: 앱이 다른 앱의 알림·문자를 읽을 수 없어요. 단축어 "자동화"가 카드사 문자를 받으면
//     matuim://sms?text=문자내용 을 열게 해 두면, 앱(SceneDelegate.swift)이 받아서 똑같이 PayNoti.drain()으로 넘겨요.
//   - 웹: 주소 끝에 ?sms=문자내용 을 붙여 열어도 같아요 (smsFromUrl).
// 받은 글은 S.notiInbox에 원문 그대로 잠깐 두고(이 기기에만), 미리 보기에서 "저장"이나 "확인"을 누르면 지워요.
const NOTI_MAX = 200;   // 받은 함에 쌓아 둘 최대 개수 (오래 안 열면 오래된 것부터 버려요)
const payNotiPlugin = () => (typeof isNativeApp==="function" && isNativeApp() && window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.PayNoti) || null;
// 알림을 보낸 앱이 카드사·은행·문자·카카오톡 앱인지 (2026-11 보안 점검).
// 안드로이드 알림 읽기는 "카드사 + 승인 + ○원" 모양이면 어느 앱 알림이든 받아요. 그래서 다른 앱(광고·악성 앱)이
// 가짜 결제 알림을 띄우면 받은 함에 들어올 수 있어요. 버리진 않고(목록에 없는 진짜 카드사 앱일 수도 있어서)
// 미리 보기에서 체크를 빼 두고 "카드사·문자 앱이 아닌 곳"이라고 알려요. 사용자가 보고 직접 체크해야 기록돼요.
// 앱 이름(pkg)을 모르면(아이폰 단축어·웹 ?sms=) 그대로 둬요 — 그때는 사용자가 직접 붙여넣거나 연 거라서예요.
// 목록은 앞부분만 맞으면 돼요(같은 회사의 여러 앱). 진짜 앱이 빠져 있으면 여기에 더해요
const NOTI_TRUSTED_PKG = [
  "com.shcard", "com.shinhan", "com.shinhancard",          // 신한카드·신한 SOL
  "com.hanaskcard", "com.hanacard", "com.hanabank", "com.kebhana", "com.hanafn",   // 하나카드·하나은행
  "com.kbcard", "com.kbstar", "com.kbankwith",             // KB국민카드·KB스타뱅킹
  "com.ibk", "com.bccard", "kr.co.bccard",                // IBK기업은행·BC카드(IBK 나라사랑은 BC 망)
  "com.kakao.talk",                                        // 카카오톡 알림톡
  "com.samsung.android.messaging", "com.google.android.apps.messaging", "com.android.mms",
  "com.lge.message", "com.android.messaging", "com.skt.prod.tmessage", "com.ktcs.whowho",   // 문자 앱
];
// 문자·카톡 앱 (사람끼리 주고받는 말도 오는 곳). 날짜 없는 "결제" 글이 여기서 오면 대화일 수 있어서 체크를 빼 둬요
const NOTI_CHAT_PKG = ["com.kakao.talk", "com.samsung.android.messaging", "com.google.android.apps.messaging", "com.android.mms",
  "com.lge.message", "com.android.messaging", "com.skt.prod.tmessage", "com.ktcs.whowho"];
const pkgIn = (pkg, list) => list.some(p=>pkg===p || pkg.startsWith(p+"."));
function notiTrusted(pkg){
  if(!pkg) return true;
  return pkgIn(pkg, NOTI_TRUSTED_PKG);
}
// 받은 글을 받은 함에 넣기. items: [{text, at(ms), pkg(안드로이드만: 알림을 보낸 앱)}]
function notiInboxAdd(items){
  if(!items || !items.length) return 0;
  const box=S.notiInbox=Array.isArray(S.notiInbox)?S.notiInbox:[];
  let n=0;
  for(const it of items){
    const text=String(it && it.text || "").trim().slice(0, 2000);   // 결제 알림은 길어야 수백 글자. 주소(?sms=)로 아주 긴 글이 와도 잘라요
    // 카드사 이름이 없는 글(카톡 대화 등)은 받은 함에 아예 안 넣어요 (못 읽은 알림 목록에 남의 대화가 보이지 않게)
    if(!text || SMS_NOT_PAY.test(text) || !(SMS_ISSUERS.some(([,re])=>re.test(text)) || SMS_BC.test(text)) || box.some(x=>x.text===text)) continue;
    const pkg = typeof it.pkg==="string" ? it.pkg.slice(0,120) : "";
    box.push({id:newId(), text, at:+it.at||Date.now(), ...(pkg?{pkg}:{})}); n++;
  }
  while(box.length>NOTI_MAX) box.shift();
  if(n) save();
  return n;
}
// 받은 함 → 미리 보기 목록. 알림이 온 날을 기준으로 날짜를 읽어요(12월 알림을 1월에 열어도 작년으로)
function notiInboxParsed(){
  const list=[], raw=[];
  for(const x of (S.notiInbox||[])){
    const ps=smsParse(x.text, new Date(x.at), true);   // 날짜 없는 카드사 앱 알림은 알림 온 날로
    if(!notiTrusted(x.pkg)) ps.forEach(s=>{ s.untrusted=true; });
    // 날짜 없는 글이 문자·카톡(또는 앱 이름 모름: 아이폰 단축어·웹 주소)에서 왔으면 대화일 수 있어요 → 체크 빼고 보여줘요
    ps.forEach(s=>{ if(s.noDate && (!x.pkg || pkgIn(x.pkg, NOTI_CHAT_PKG))) s.guess=true; });
    if(ps.length) list.push(...ps); else raw.push(x.text);
  }
  return {list, raw};
}
// 카드 추천 탭 맨 위 한 줄 "📲 결제 알림 3건 · 확인" (index.html #notiInbox). 없으면 숨겨요
function renderNotiInbox(){
  const el=$("notiInbox"); if(!el) return;
  const n=(S.notiInbox||[]).length;
  el.hidden=!n; if(!n){ el.innerHTML=""; return; }
  el.innerHTML=`<button type="button" class="notibar" id="notiOpen"><span>결제 알림 <b>${n}건</b></span><span class="nbgo">확인 ›</span></button>`;
  $("notiOpen").onclick=notiInboxOpen;
}
function notiInboxOpen(){
  if(typeof showTab==="function") showTab("reco");
  const ids=(S.notiInbox||[]).map(x=>x.id), {list, raw}=notiInboxParsed();
  smsPreview(list, $("result"), {raw, title:"결제 알림", memo:"결제 알림", onSaved:()=>{
    S.notiInbox=(S.notiInbox||[]).filter(x=>!ids.includes(x.id)); save(); renderNotiInbox(); }});
  const r=$("result"); if(r && r.scrollIntoView) r.scrollIntoView({block:"start", behavior:"smooth"});
}
// 앱(안드로이드·아이폰)에서 모아 둔 알림 가져오기. 앱을 열 때·다시 볼 때·새 알림이 왔을 때 불러요
async function payNotiPull(){
  const P=payNotiPlugin(); if(!P) return;
  try{ const r=await P.drain(); notiInboxAdd((r && r.items) || []); }catch(e){}
  renderNotiInbox();
}
// 웹·단축어: 주소의 ?sms=… 또는 #sms=… 를 받은 함에 넣고 바로 열어요. 넣은 뒤엔 주소에서 지워요(새로고침해도 또 안 들어가게)
function smsFromUrl(){
  try{
    const u=new URL(location.href), v=u.searchParams.get("sms") || (u.hash.startsWith("#sms=") ? decodeURIComponent(u.hash.slice(5)) : "");
    if(!v) return false;
    u.searchParams.delete("sms"); if(u.hash.startsWith("#sms=")) u.hash="";
    history.replaceState(null, "", u.pathname+u.search+u.hash);
    notiInboxAdd([{text:v, at:Date.now()}]); renderNotiInbox(); notiInboxOpen();
    return true;
  }catch(e){ return false; }
}
// 앱 시작 때 한 번 (main.js): 주소로 온 문자, 앱이 모아 둔 알림, 다시 볼 때마다 가져오기
function payNotiInit(){
  renderNotiInbox();
  smsFromUrl();
  const P=payNotiPlugin(); if(!P) return;
  payNotiPull();
  document.addEventListener("visibilitychange", ()=>{ if(document.visibilityState==="visible") payNotiPull(); });
  try{ P.addListener("payNoti", ()=>payNotiPull()); }catch(e){}   // 앱을 보는 중에 새 알림이 오면 (네이티브가 알려줘요)
}
// 설정 탭 💳 내 카드의 "📲 결제 알림 자동 기록" 줄 (앱에서만). 안드로이드는 켜짐/꺼짐 + 켜러 가기, 아이폰은 단축어 안내
function payNotiSettingsHtml(){
  if(!payNotiPlugin()) return "";
  return `<div class="full apay" id="pnSet"><b>결제 알림 자동 기록</b><span class="muted" id="pnState">확인 중…</span></div>`;
}
async function bindPayNotiSettings(){
  const P=payNotiPlugin(), box=$("pnSet"); if(!P || !box) return;
  let st={}; try{ st=await P.status(); }catch(e){}
  const el=$("pnState"); if(!el) return;
  if(st.platform==="android"){
    el.innerHTML = st.enabled ? `켜짐 · 카드사 앱·문자·카톡 알림 중 결제만 읽어요 (이 폰 안에서만)` : `꺼짐 <button type="button" class="ddok" id="pnOn">알림 접근 켜기</button>`;
    // 알림 접근을 켜기 전에 무엇을 읽는지 먼저 알려요 (Google Play: 민감한 정보에 접근하기 전 앱 안 안내가 필요해요)
    const b=$("pnOn"); if(b) b.onclick=()=>{
      if(!confirm(typeof toneText==="function" ? toneText("카드사 앱·문자·카카오톡으로 온 결제 알림(카드사 이름과 금액이 있는 알림)만 이 폰 안에서 읽어서 기록 후보로 모아요. 다른 알림은 읽자마자 버리고, 서버로 보내지 않아요.\n\n다음 화면에서 맞후임을 켜 주세요.", toneMode()) : "카드사 앱·문자·카카오톡으로 온 결제 알림(카드사 이름과 금액이 있는 알림)만 이 폰 안에서 읽어서 기록 후보로 모아요. 다른 알림은 읽자마자 버리고, 서버로 보내지 않아요.\n\n다음 화면에서 맞후임을 켜 주세요.")) return;   // 폰 기본 확인 창은 말투 바꾸기가 안 닿아서 미리 앱 말투로 (2026-11 말투 점검)
      try{ P.openSettings(); }catch(e){} };
  } else {
    el.innerHTML=`<details class="fold"><summary>아이폰: 단축어로 연결 (문자만, 카톡은 복사해서 붙여넣기)</summary><ol class="notes">
      <li>단축어 앱 → 자동화 → 새로운 자동화 → 메시지</li>
      <li>메시지에 포함: "승인" · 즉시 실행</li>
      <li>동작 "URL 인코딩"(입력: 메시지) → "URL 열기": matuim://sms?text=(URL 인코딩 결과)</li>
    </ol></details>`;
  }
}
