// 맞후임 — 입력 해석
// "어제 스벅 만오천원 썼어" → 날짜, 가맹점, 금액, 기록할지 여부로 나눠요.

// ---------- 입력 해석 ----------
const HDIG = {"일":1,"이":2,"삼":3,"사":4,"오":5,"육":6,"칠":7,"팔":8,"구":9};
// 음성 인식이 자주 틀리는 말 바로잡기
function fixSpeech(t){
  t=String(t||"");
  // PX를 PS·피에스 등으로 알아듣는 경우
  t=t.replace(/(^|[^a-z가-힣])(p\s*\.?\s*s|p\s+x|피\s*에스|피\s+엑스)(?![a-z])/gi,"$1PX");
  // GS25 + 금액이 붙어서 251000원이 되는 경우 → GS25 1000원
  t=t.replace(/(gs|지에스|g\s+s)\s*(25|이십오)(?![,.]\d)/gi,"GS25 ");
  return t.replace(/\s+/g," ").trim();
}
function korToNum(run){
  let s = run.replace(/[,\s원]/g,"");
  s = s.replace(/([일이삼사오육칠팔구])(?=[십백천만])/g, m=>HDIG[m]);
  let total=0, cur=0, num="";
  for(const ch of s){
    if(/[0-9.]/.test(ch)) num+=ch;
    else if(ch==="십"||ch==="백"||ch==="천"){ cur += (num?parseFloat(num):1)*({십:10,백:100,천:1000}[ch]); num=""; }
    else if(ch==="만"){ cur += num?parseFloat(num):0; total += (cur||1)*10000; cur=0; num=""; }
  }
  cur += num?parseFloat(num):0;
  return Math.round(total+cur);
}
// 이름에 숫자가 들어간 가게 (금액으로 오인 방지)
const NUM_BRANDS=[[/gs\s*25(?!,\d)/gi,"GS25"],[/(이마트|emart)\s*24(?!,\d)/gi,"이마트24"],[/29\s*cm/gi,"29CM"],[/11\s*번가/g,"11번가"],[/(yes|예스)\s*24/gi,"YES24"]];
function parseQuery(text){
  const keep=[];
  NUM_BRANDS.forEach(([rx,name])=>{ text=text.replace(rx,()=>{ keep.push(name); return " §"+"ABCDEFGHIJ"[keep.length-1]+"§ "; }); });
  const re = /[0-9일이삼사오육칠팔구십백천만.,\s]+원?/g;
  let best=null, m;
  while((m=re.exec(text))){
    let run=m[0], start=m.index; const end=start+run.length, next=text[end];
    // 가게 이름 끝 글자가 숫자 말로 읽히는 경우: "아웃백 5만원"의 "백", "파리바게뜨 삼천원"… → 이름 쪽 글자는 떼어 내요
    const glued=run.match(/^([일이삼사오육칠팔구십백천만]+)\s/);
    if(glued && /[가-힣]/.test(text[start-1]||"")){ run=run.slice(glued[1].length); start+=glued[1].length; }
    const core=run.replace(/원$/,"").trim();
    if(!core) continue;
    const hasUnit=/[0-9]/.test(core) || /[만천백]/.test(core);
    const boundary = run.endsWith("원") || next===undefined || /\s/.test(next) || /[에으로]/.test(next||"");
    if(hasUnit && boundary && !/^[일이삼사오육칠팔구]+$/.test(core)) best={start,run};
  }
  let amount=null, place=text;
  if(best){ amount=korToNum(best.run); place=text.slice(0,best.start)+" "+text.slice(best.start+best.run.length); }
  // 카드사(은행) 이름 + 로/으로 = 어떤 카드로 냈는지 (나라사랑카드 4곳: 신한·하나·KB국민·IBK). 사용처에서는 지워요
  place = place.replace(/(신한카드|하나카드|국민카드|kb카드|ibk카드|신한|국민|케이비|kb|ibk|아이비케이|현금)(으로|로)?/gi," ").replace(/(^|\s)하나(으로|로)?(?=\s|$)/g," ");
  place = place.replace(/(썼어요|썼어|썼다|썼음|냈어|샀어|긁었어|결제했어|계산했어|했어요|했어)/g," ");
  place = place.replace(/(에서|으로|결제|할게요|할게|할거야|할 거야|쓸거야|쓸 거야|사용|살거야|하려고|어떤 카드|무슨 카드|카드)/g," ").replace(/\s+/g," ").trim();
  place = place.replace(/§([A-J])§/g,(_,c)=>keep["ABCDEFGHIJ".indexOf(c)]).replace(/\s+/g," ").trim();
  return {place, amount: amount>0?amount:null};
}

// 어떤 카드로 냈는지는 카드사(은행) 이름으로만 알아요 ("신한으로 썼어", "하나로 냈어").
// 나라사랑카드는 카드사마다 한 장이라 카드 별명이 필요 없어요.
// (예전엔 다른 카드의 별명("○○로 썼어")도 지웠는데, 나라사랑카드만 남자 별명 목록이 비어서
//  "종로 김밥"의 "로"까지 지우는 버그가 생겨서 없앴어요 — 2026-11)
// 카드사 이름을 말했을 때 ("하나로 썼어"): 그 카드사의 내 카드 (나라사랑카드는 카드사마다 한 장), 안 가졌으면 모름
function cardOfIssuer(issuer){
  const l=myCards().filter(c=>c.issuer===issuer);
  return (l.find(c=>c.group==="나라사랑") || (l.length===1 ? l[0] : null) || {}).name || null;
}
function intentOf(text){
  const record=/(썼|냈|샀|긁었|결제했|계산했)/.test(text);
  let card=null;
  // 카드사 이름을 말하면 그 카드사의 내 카드 (모르면 물어봐요)
  if(/신한/.test(text)) card=cardOfIssuer("신한카드");
  else if(/하나카드|(^|\s)하나(으로|로)?(\s|$)/.test(text)) card=cardOfIssuer("하나카드");
  else if(/kb|케이비|국민/i.test(text)) card=cardOfIssuer("KB국민카드");
  else if(/ibk|아이비케이|기업/i.test(text)) card=cardOfIssuer("IBK기업은행");
  else if(/현금/.test(text)) card="현금";
  // 카드사를 말했는데 그 카드가 내 카드에 없으면 (예: 하나 카드가 없는데 "하나로 편의점 5천원 썼어")
  //   어느 카드사였는지 남겨서 "내 카드에 없어요"라고 알려 줘요 (book.js run). 예전엔 그냥 "어떤 카드로 냈는지 골라 주세요"만 떠서
  //   말을 못 알아들은 것처럼 보였어요 (2026-11)
  const said = /신한/.test(text) ? "신한" : /하나카드|(^|\s)하나(으로|로)?(\s|$)/.test(text) ? "하나"
    : /kb|케이비|국민/i.test(text) ? "KB" : /ibk|아이비케이|기업/i.test(text) ? "IBK" : null;
  return {record, card, missing: said && !card ? said : null};
}
// 기록의 분류(가계부 "어디에 썼나"): 사전(data/dictionary.json categories)에 그 낱말이 있으면 사전이 먼저예요.
//   예전엔 가게 이름이 혜택 줄에 걸리면 그 혜택 줄의 분류를 썼어요 → "다이소"가 IBK "쿠팡, 다이소, 올리브영 1천원"
//   혜택(분류 "쿠폰") 때문에 "쿠폰"으로 잡혔어요 (2026-11). 혜택 찾기(findBenefits)는 그대로라 추천은 안 바뀌어요
function inferCat(place){
  const dict=DATA.categories[norm(place)];
  if(dict) return dict;
  const f=findBenefits(place);
  if(f.mode==="cat") return f.label;
  if(f.list && f.list.length) return f.list[0].cat;
  return "기타";
}
// 기록 고치기 창의 분류 목록: 장병이 실제로 쓰는 것만 (2026-11, 예전 500장 시절의 가전·면세점·보험·홈쇼핑·주유·차량·"전체" 같은
//   분류가 48개나 남아 있었어요). 이미 다른 분류로 저장된 기록은 고칠 때 그 분류도 같이 보여줘요 (book.js openEntry)
const CAT_LIST = ["PX","편의점","커피","외식","패스트푸드","배달","대중교통","기차·버스","택시","통신","OTT","콘텐츠","영화","온라인쇼핑","뷰티","도서","교육","여행·레저","대형마트","패션","생활","병원·약국"].concat("기타");
const payName = n => n==="현금" ? "현금·기타" : (CARDS.find(c=>c.name===n)||{short:n}).short;
const BMAP = Object.fromEntries(DATA.benefits.map(b=>[b.id,b]));
const D = s => new Date(s+"T12:00:00");
function addBiz(d,n){ const x=new Date(d); while(n>0){ x.setDate(x.getDate()+1); if(x.getDay()!==0 && x.getDay()!==6) n--; } return x; }
const md = s => { const d=D(s); return `${d.getMonth()+1}/${d.getDate()}(${"일월화수목금토"[d.getDay()]})`; };
// 혜택을 언제, 어떤 형태로 받는지
function payoutOf(b, date){
  const d=D(date), t=b.typ;
  if(["즉시할인","현장할인","할인","가격고정"].includes(t)) return {k:"instant"};
  if(t==="포인트적립") return {k:"point"};
  // 카드 이름이 아니라 카드사(issuer)로 나눠요 (이름 앞글자로 카드사를 짐작하면 틀리기 쉬워요)
  const cc=CARDS.find(x=>x.name===b.card)||{}, is=cc.issuer||"";
  if(is==="IBK기업은행") return {k:"cash", how:"결제계좌로 청구할인 환급", eta:null};
  if(cc.kind==="신용") return {k:"cash", how:"다음 카드 대금에서 차감", eta:null};
  if(t==="청구할인"){ const end=new Date(d.getFullYear(), d.getMonth()+1, 0, 12); return {k:"cash", how:"후불교통 출금 때 차감", eta:iso(addBiz(end,3))}; }
  if(is==="하나카드") return {k:"cash", how:"결제계좌로 캐시백", eta:iso(addBiz(d,3))};
  if(is==="KB국민카드") return {k:"cash", how:"출금계좌로 환급", eta:iso(addBiz(d,3))};
  const r=S.shinhanPay;
  const eta = r==="3biz" ? iso(addBiz(d,3)) : r==="next20" ? iso((x=>{ while(x.getDay()===0||x.getDay()===6) x.setDate(x.getDate()+1); return x; })(new Date(d.getFullYear(), d.getMonth()+1, 20, 12))) : null;
  return {k:"cash", how:"연결계좌로 캐시백", eta};
}
// 포인트 이름 (카드사마다 달라요)
const POINT_NAME = {"신한카드":"마이신한포인트", "하나카드":"하나머니", "KB국민카드":"포인트리"};
function pointName(b){
  if(/npay|네이버/i.test(String(b.grp)+String(b.merch))) return "네이버페이 포인트";
  if(/NOL|야놀자/.test(String(b.merch))) return "NOL 포인트";
  return POINT_NAME[(CARDS.find(c=>c.name===b.card)||{}).issuer] || "카드 포인트";
}
// [{b, value}] 목록을 받는 방식별로 나누기
function breakdown(parts, date){
  const o={instant:0, point:0, pointNames:[], cash:[], other:0};
  parts.forEach(({b,value})=>{
    if(!value) return;
    if(!b){ o.other+=value; return; }
    const p=payoutOf(b,date);
    if(p.k==="instant") o.instant+=value;
    else if(p.k==="point"){ o.point+=value; const n=pointName(b); if(!o.pointNames.includes(n)) o.pointNames.push(n); }
    else o.cash.push({value, eta:p.eta, how:p.how});
  });
  return o;
}
function entryParts(u){
  if(u.items && u.items.length) return u.items.map(i=>({b:BMAP[i.id], value:i.value}));
  return u.value ? [{b:null, value:u.value}] : [];
}
const payColor = n => n==="현금" ? "var(--muted)" : (CARDS.find(c=>c.name===n)||{color:"var(--muted)"}).color;

// 사용처 → 혜택 목록
const BRANDS = (()=>{ const set=new Set();
  DATA.benefits.forEach(b=>String(b.merch||"").replace(/\(.*?\)/g,"").split(/[,·]/).forEach(t=>{t=norm(t); if(t.length>=2) set.add(t);}));
  return [...set]; })();
// "택시", "커피"처럼 업종만 말하면 특정 가맹점 전용 혜택(카카오T, 스타벅스 등)은 빼고 계산
// "알뜰폰": 알뜰폰 요금 할인은 통신사 이름 없이 '알뜰폰 요금'으로만 말해서 업종처럼 다뤄요
const GENERIC_CATS = new Set(["PX","대중교통","기차·버스","편의점","통신","알뜰폰","운동","해외","군복지","교육","병원·약국"]);
// 분류 이름만 말했을 때(예: "통신비") 받을 수 있는 혜택인지.
//   통신은 통신사 하나만 되는 혜택(KB "KT 나라사랑 요금제 10%")이 있어서, 통신사를 말하지 않으면 빼요 (2026-11).
//   예전엔 "통신비 3만원"을 KT 혜택 3,000원으로 계산해서, SKT·LG U+를 쓰는 사람에게 틀린 추천이 나갔어요.
//   "KT 3만원"처럼 통신사를 말하면 가게 이름으로 찾아서 그대로 받아요 (findBenefits의 brand). 화면엔 "가맹점 이름을 말하면…"으로 알려줘요
//   설정에서 쓰는 통신사(S.carrier)를 골라 두면, 그 통신사가 적힌 혜택만 받아요 (예: KT 사용자는 "통신비"에도 KT 전용 10%)
const CARRIERS = [["SKT",/SKT|SK텔레콤/i],["KT",/(^|[^A-Z])KT(?![A-Z])/],["LG U+",/LG ?U\+?|LG유플러스/i],["알뜰폰",/알뜰폰/]];
const carriersIn = merch => CARRIERS.filter(([,re])=>re.test(String(merch||""))).map(([n])=>n);
// 통신 혜택을 이 사람이 받을 수 있는지: 통신사가 안 적힌 혜택("이동통신요금 자동납부")은 늘 OK.
//   통신사를 골랐으면 그 통신사가 적혀 있어야 OK, 안 골랐으면 SKT·KT·LG U+ 셋 다 적힌 것만 OK
function carrierOK(b){
  if(b.cat!=="통신") return true;
  const list=carriersIn(b.merch); if(!list.length) return true;
  const mine=typeof S!=="undefined" && S.carrier;
  return mine ? list.includes(mine) : ["SKT","KT","LG U+"].every(c=>list.includes(c));
}
const ONE_CARRIER = b => !carrierOK(b);
const genericOK = b => (GENERIC_CATS.has(b.cat) && !ONE_CARRIER(b)) || /업종/.test(String(b.merch||""));
// 이름이 짧은 브랜드로 시작하지만 다른 가게·서비스인 것들.
// 예: "쿠팡"에서 산 건 "쿠팡이츠"(배달) 혜택이나 "쿠팡와우"(멤버십 요금) 혜택을 받지 않아요.
// 새로 헷갈리는 이름이 생기면 여기에 추가해요 (띄어쓰기 없이, 소문자).
// 지금 나라사랑카드 가맹점 목록에 실제로 있는 것만 둬요 (쿠팡 쇼핑 vs 쿠팡이츠 배달·쿠팡와우 멤버십, 이마트24 편의점).
// 예전 다른 카드용(쿠팡플레이·쿠팡정기배송·이마트에브리데이·신세계몰·이케아푸드·롯데마트맥스·전기차)은 2026-11에 뺐어요.
const OTHER_BRANDS = ["쿠팡이츠","쿠팡와우","이마트24"];
// 가맹점 목록에 이 이름이 있는지. 단, 이름만 겹치는 다른 가게는 빼요.
//  - 뒤에 숫자가 붙은 경우: "이마트" ≠ "이마트24"(편의점)
//  - 영문 이름 앞뒤에 영문이 더 붙은 경우: "KT" ≠ "KTX"·"SKT"
//  - OTHER_BRANDS에 적힌 다른 서비스: "쿠팡" ≠ "쿠팡이츠"
// 한글은 뒤에 붙어도 같은 가게인 경우가 많아서(교보 → 교보문고, CU → CU편의점) 그대로 맞는 걸로 봐요.
function merchHas(merch, w){
  const m=norm(merch); let i=m.indexOf(w);
  const latin=/[a-z]/;
  while(i>=0){
    const nx=m[i+w.length], pv=m[i-1];
    // 숫자 뒤에 영문이 또 붙으면("CGV 2D 관람권"의 "2D") 가게 번호가 아니라 상품 이름이라 같은 가게로 봐요.
    //   예전엔 숫자만 보고 빼서 "CGV 15000원"에서 신한 CGV 2D 관람권 혜택이 안 잡혔어요 (2026-11)
    const tail = m.slice(i+w.length).match(/^\d+(.?)/);
    const digitAfter = !!tail && !latin.test(tail[1]||"");
    const latinGlued = (latin.test(w[0]) && pv && latin.test(pv)) || (latin.test(w[w.length-1]) && nx && latin.test(nx));
    const other = OTHER_BRANDS.some(o=>o!==w && o.includes(w) && m.startsWith(o, i-o.indexOf(w)));
    if(!digitAfter && !latinGlued && !other) return true;
    i=m.indexOf(w,i+1);
  }
  return false;
}
// 가게 이름 → 혜택 찾기. 결과는 가게 이름과 카드 데이터에만 달려 있어서 기억해 둬요.
// (기회비용 계산이 결제 기록마다 다시 불러서, 기록이 수백 건이면 추천 한 번에 수백 ms 걸렸어요)
// 돌려준 결과는 고치지 말고 읽기만 해요 (filter·map처럼 새 배열을 만들어 쓰기).
const _fbMemo = new Map();
function findBenefits(place){
  // 쓰는 통신사(S.carrier)에 따라 "통신비" 결과가 달라져서 열쇠에 같이 넣어요 (2026-11, carrierOK)
  const key=String(place??"")+"|"+((typeof S!=="undefined" && S.carrier)||"");
  if(!_fbMemo.has(key)){ if(_fbMemo.size>2000) _fbMemo.clear(); _fbMemo.set(key, findBenefitsRaw(place)); }
  return _fbMemo.get(key);
}
function findBenefitsRaw(place){
  const p = norm(place);
  if(!p) return {list:null,label:""};
  const catNames = new Set(DATA.benefits.map(b=>b.cat));
  const keys = [...Object.keys(ALIASES).map(norm), ...Object.keys(DATA.categories), ...BRANDS].filter(k=>k && p.includes(k));
  keys.sort((a,b)=>b.length-a.length);
  const k = keys[0] ?? p;
  const aliasHit = Object.entries(ALIASES).find(([a])=>norm(a)===k);
  const word = aliasHit ? aliasHit[1] : k;
  const w = norm(word);
  const cat = DATA.categories[w];
  if(cat && norm(cat)===w) return catResult(cat);
  const pxSaid = /해군마트|px|군마트|피엑스/.test(p);
  const brand = DATA.benefits.filter(b=>merchHas(b.merch,w) && (b.cat!=="PX" || pxSaid));
  if(brand.length){
    // 스타벅스는 "커피전문점 업종"이기도 하니까, 같은 분류의 업종 혜택도 함께 계산해요
    const cats=new Set(brand.map(b=>b.cat));
    const byIndustry=DATA.benefits.filter(b=>cats.has(b.cat) && /업종/.test(String(b.merch)) && !brand.includes(b) && (b.cat!=="PX" || pxSaid));
    return {list:[...brand, ...byIndustry], label:aliasHit?aliasHit[1]:((keys[0] && displayOf(k)) || place), mode:"brand"};
  }
  if(cat) return catResult(cat);
  return {list:null, label:place, known: !!cat};
}
function catResult(cat){
  const all=DATA.benefits.filter(b=>b.cat===cat);
  return {list:all.filter(genericOK), label:cat, mode:"cat", branded:all.filter(b=>!genericOK(b))};
}
function displayOf(k){ // 원래 표기 찾기. 못 찾으면 null → 사용자가 말한 그대로 써요
  //   (예전엔 사전 낱말을 그대로 돌려줘서 "PC방 5천원"이 "pc방"으로 나왔어요, 2026-11 사용자 테스트)
  for(const b of DATA.benefits){ for(const t of String(b.merch||"").replace(/\(.*?\)/g,"").split(/[,·]/)){ if(norm(t)===k) return t.trim(); } }
  return null;
}

// ---------- 날짜 해석: "어제", "지난주 금요일", "10월 5일", "3일 전" ----------
const WD={"일":0,"월":1,"화":2,"수":3,"목":4,"금":5,"토":6};
function parseDate(text, base){
  const day0=new Date(base.getFullYear(),base.getMonth(),base.getDate(),12);
  const plus=n=>{ const x=new Date(day0); x.setDate(x.getDate()+n); return x; };
  const fixYear=x=>{ if(x-day0>31*864e5) x.setFullYear(x.getFullYear()-1); return x; };
  const rules=[
    [/(\d{1,2})\s*월\s*(\d{1,2})\s*일(에|날)?/, m=>fixYear(new Date(day0.getFullYear(),+m[1]-1,+m[2],12))],
    [/(지난\s*달|저번\s*달)\s*(\d{1,2})\s*일(에|날)?/, m=>new Date(day0.getFullYear(),day0.getMonth()-1,+m[2],12)],
    [/(이번\s*달)\s*(\d{1,2})\s*일(에|날)?/, m=>new Date(day0.getFullYear(),day0.getMonth(),+m[2],12)],
    [/(\d{1,2})\s*일\s*전(에)?/, m=>plus(-m[1])],
    [/(?<![\d.])(\d{1,2})\s*\/\s*(\d{1,2})(?!\d)/, m=>fixYear(new Date(day0.getFullYear(),+m[1]-1,+m[2],12))],
    [/(지난\s*주|저번\s*주|이번\s*주)\s*([월화수목금토일])요일(에|날)?/, m=>{ const x=plus(-((day0.getDay()+6)%7)); x.setDate(x.getDate()+(WD[m[2]]+6)%7-(m[1].includes("이번")?0:7)); return x; }],
    [/(지난\s*)?([월화수목금토일])요일(에|날)?/, m=>{ let diff=(day0.getDay()-WD[m[2]]+7)%7; if(diff===0 && m[1]) diff=7; return plus(-diff); }],
    [/그저께|엊그제|그제/, ()=>plus(-2)],
    [/어제/, ()=>plus(-1)],
    [/모레/, ()=>plus(2)],
    [/내일/, ()=>plus(1)],
    [/오늘/, ()=>plus(0)],
    [/(^|\s)(\d{1,2})\s*일(에|날)(?=\s|$)/, m=>{ const x=new Date(day0.getFullYear(),day0.getMonth(),+m[2],12); if(x>day0) x.setMonth(x.getMonth()-1); return x; }],
  ];
  for(const [re,f] of rules){
    const m=text.match(re);
    if(m){ const x=f(m); if(!isNaN(x)) return {date:x, said:true, rest:(text.slice(0,m.index)+" "+text.slice(m.index+m[0].length)).replace(/\s+/g," ").trim()}; }
  }
  return {date:base, said:false, rest:text};
}
