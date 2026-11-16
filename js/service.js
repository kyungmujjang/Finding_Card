/* =====================================================================
 * 맞후임 — 군 복무 D-day (service.js)
 * ---------------------------------------------------------------------
 * 입대일과 군 종류를 넣으면 전역일(사회복무요원은 소집해제일), 복무한 비율,
 * 다음 진급 예정일을 보여줘요. 군 장병 전용 앱이 되면서 처음 넣은 "군 생활" 기능이에요.
 *
 *   - svcInfo(d)       : 오늘(d) 기준 전역일·남은 날·진급 일정 계산 (화면 없이 숫자만)
 *   - serviceEvents(ym): 가계부 달력에 넣을 진급일 🎖️·전역일 🎉 (plan.js planEvents가 불러요)
 *   - renderSvcTab()   : "군 생활" 탭 (D-day·진급 일정 + 퀘스트·휴가·전역 준비 칸)
 *   - renderMoneyParts(): 가계부 탭의 돈 관련 칸 (월급·적금)
 *   - renderDcTab()    : 할인업소 탭 (discounts.js)
 *   - svcChanged()     : 군 생활 값이 바뀐 뒤 저장 + 화면 다시 그리기 (다른 군 생활 파일들이 같이 써요)
 *   - svcSettingsHtml() / bindSvcSettings() : 설정 화면의 "군 복무" 칸 (book.js renderSettings가 불러요)
 *
 * 저장: S.service = { start:"2026-01-15", branch:"army", end:"", promo:{일병:"",상병:"",병장:""}, hide:false }
 *   - 입대일 같은 개인 정보라 서버로 보내지 않고 기기(localStorage)에만 저장해요 (다른 설정과 같아요).
 *   - end / promo 는 사용자가 "직접 고친" 날짜예요. 비어 있으면 아래 규칙으로 계산해요.
 *     (진급 심사에서 늦어지거나 군마다 다를 수 있어서, 실제 날짜로 고칠 수 있게 했어요)
 *
 * ⚠ 숫자 출처와 확인할 것
 *   - 복무 기간: 병역법 제18조(현역) — 육군·해병대 18개월, 해군 20개월, 공군 21개월.
 *               사회복무요원 21개월. 법이 바뀌면 SVC_BRANCHES의 months만 고치면 돼요.
 *   - 전역일 = 입대일 + 복무 개월 수 − 1일 (예: 2026-01-15 입대, 18개월 → 2027-07-14 전역)
 *     끝나는 달에 같은 날이 없으면 그 달 마지막 날 (민법 제160조, 예: 1월 31일 입대 20개월 → 9월 30일)
 *   - 진급일 (2026-11 사용자 확인): 이병은 **만 2개월을 다 채운 뒤 오는 1일**에 일병이에요.
 *       1일 입대면 딱 2개월 뒤 1일 (4/1 입대 → 6/1 일병)
 *       2일 이후 입대면 2개월이 그달 1일엔 안 차서 그다음 달 1일 (4/14 입대 → 6/14에 2개월 → 7/1 일병)
 *     그다음은 일병 6개월 → 상병, 상병 6개월 → 병장 (진급은 그달 1일)
 *     ※ 진급 심사(누락·조기 진급)로 달라지면 ✏️ 칸의 [조기 −1달]·[누락 +1달]로 고쳐요.
 * ===================================================================== */

// 군 종류별 복무 개월 수. ranks:false 는 계급 진급이 없는 경우(사회복무요원)
const SVC_BRANCHES = [
  {id:"army",    label:"육군",        months:18, ranks:true,  end:"전역"},
  {id:"marine",  label:"해병대",      months:18, ranks:true,  end:"전역"},
  {id:"navy",    label:"해군",        months:20, ranks:true,  end:"전역"},
  {id:"air",     label:"공군",        months:21, ranks:true,  end:"전역"},
  {id:"social",  label:"사회복무요원", months:21, ranks:false, end:"소집해제"},
];
// 진급: [계급, 앞 계급에서 보내는 개월 수]. 이병은 입대일부터 만 2개월을 채운 뒤 오는 1일에 일병 (위 설명)
const SVC_RANKS = [["일병",2],["상병",6],["병장",6]];

const DAY_MS = 86400000;
// 날짜 문자열 "YYYY-MM-DD" → 그날 낮 12시 (서머타임·시간대 때문에 날짜가 하루 밀리지 않게 낮으로 잡아요)
const svcDate = s => new Date(s+"T12:00:00");
// 두 날짜 사이 날 수 (b − a)
const svcDays = (a,b) => Math.round((svcDate(iso(b)) - svcDate(iso(a))) / DAY_MS);
// n개월 뒤 같은 날 (1월 31일 + 1개월처럼 그 달에 없는 날이면 그 달 마지막 날로)
function addMonths(d, n){
  const y=d.getFullYear(), m=d.getMonth()+n, day=d.getDate();
  const last=new Date(y, m+1, 0).getDate();
  return new Date(y, m, Math.min(day,last), 12);
}
// 전역일 = 입대일 + n개월 − 1일. 기간 계산은 민법 제160조를 따라요:
//   끝나는 달에 입대일과 같은 날이 없으면(1월 31일 입대 → 9월 31일 없음) 그 달 마지막 날이 전역일이에요.
//   (그냥 "그 달 마지막 날 − 1일"로 하면 하루 일찍 나와요)
function svcEndOf(start, n){
  const y=start.getFullYear(), m=start.getMonth()+n, day=start.getDate();
  const last=new Date(y, m+1, 0).getDate();
  return day>last ? new Date(y, m, last, 12) : new Date(y, m, day-1, 12);   // day-1이 0이면 앞 달 마지막 날 (1일 입대)
}
function svcState(){ return S.service || {}; }

// 군 종류 고르기: 작은 고르기 상자(<select>) 대신 큰 버튼 줄 (2026-11 사용자 의견 "군 종류 고르는 칸이 너무 작아요")
//   값은 숨은 칸(<input type="hidden" id=...>)에 있어서, 다른 코드는 예전처럼 $(id).value로 읽고 onchange로 받아요.
//   버튼을 누르면 숨은 칸 값을 바꾸고 change 이벤트를 보내요 (아래 document 클릭 하나로 모든 버튼 줄을 처리해요).
//   주의: 이 줄을 <label>로 감싸면 글자를 누를 때 첫 버튼(육군)이 눌려요 → <div class="brfield">로 감싸요
//   months: 버튼 아래 "18개월"을 같이 (설정 탭)
function svcBranchPickHtml(id, val, {months=false}={}){
  const cur=SVC_BRANCHES.some(b=>b.id===val) ? val : SVC_BRANCHES[0].id;
  return `<input type="hidden" id="${id}" value="${cur}"><div class="brpick" role="radiogroup" aria-label="군 종류" data-brfor="${id}">${SVC_BRANCHES.map(b=>
    `<button type="button" role="radio" aria-checked="${b.id===cur}" class="${b.id===cur?"on":""}" data-br="${b.id}">${b.label}${months?`<small>${b.months}개월</small>`:""}</button>`).join("")}</div>`;
}
if(typeof document!=="undefined") document.addEventListener("click", e=>{
  const b=e.target.closest && e.target.closest("[data-brfor] [data-br]"); if(!b) return;
  const row=b.closest("[data-brfor]"), inp=document.getElementById(row.dataset.brfor); if(!inp) return;
  row.querySelectorAll("[data-br]").forEach(x=>{ const on=x===b; x.classList.toggle("on", on); x.setAttribute("aria-checked", on); });
  if(inp.value===b.dataset.br) return;
  inp.value=b.dataset.br; inp.dispatchEvent(new Event("change", {bubbles:true}));
});
function svcBranch(){ return SVC_BRANCHES.find(b=>b.id===svcState().branch) || SVC_BRANCHES[0]; }

// ---------- 계산 ----------
// 돌려주는 값: null(입대일 없음) 또는
//   {start, end, br, total, served, left, pct, rank, next:{rank,date,left}|null, promos:[{rank,date,fixed}], done, before}
// opt.calcEnd: 직접 고친 전역일을 무시하고 규칙대로만 계산 (설정 화면 안내용)
// 날짜를 그날 낮 12시로 맞춰요. 입대일·진급일·전역일은 낮 12시로 만들어 두는데(svcDate), 오늘(today())은 지금 시각이라
//   아침 9시에 앱을 열면 "진급일 12시 > 지금 9시"가 돼서 진급 당일 오전엔 아직 이병, 입대 당일 오전엔 "입대 전"으로 나왔어요
//   (2026-11 1년 써 보기 테스트에서 발견). 날짜끼리만 비교하게 그날 12시로 바꿔서 써요
const svcNoon = d => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12);
function svcInfo(d, opt){ return svcInfoOf(svcState(), d, opt); }
// 아무 사람(sv: {start, branch, end?, promo?})의 복무 계산. 내 것은 svcInfo, 👥 다른 사람 D-day(others.js)도 이걸 써요
// 같은 날짜·같은 입력이면 계산해 둔 걸 다시 써요 (2026-11 성능 점검: 기록을 다시 계산할 때 "현역병 조건" 혜택마다
//   불려서 기록 1천 건이면 수천 번 같은 계산을 했어요). 돌려받은 값은 고치지 말고 읽기만 해요 (지금 코드는 읽기만 해요)
const _svcMemo = new Map();
function svcInfoOf(sv, d, opt){
  const key = iso(d)+"|"+JSON.stringify(sv||{})+"|"+(opt&&opt.calcEnd?1:0);
  if(_svcMemo.has(key)) return _svcMemo.get(key);
  if(_svcMemo.size>500) _svcMemo.clear();   // 너무 쌓이지 않게
  const r=svcInfoCalc(sv, d, opt);
  _svcMemo.set(key, r);
  return r;
}
function svcInfoCalc(sv, d, opt){
  d=svcNoon(d);
  sv=sv||{};
  if(!sv.start || !/^\d{4}-\d{2}-\d{2}$/.test(sv.start)) return null;
  const br=SVC_BRANCHES.find(b=>b.id===sv.branch) || SVC_BRANCHES[0], start=svcDate(sv.start);
  const calcEnd=svcEndOf(start, br.months);
  const end = sv.end && !(opt&&opt.calcEnd) ? svcDate(sv.end) : calcEnd;
  // 진급일: 일병은 만 2개월 채운 뒤 1일, 그다음은 개월 수를 더해 가요. 직접 고친 날이 있으면 그 날부터 다시 세요.
  const promos=[];
  if(br.ranks){
    let at=null;
    for(const [k,[rank,months]] of SVC_RANKS.entries()){
      if(k===0){
        // 일병: 입대일 + 2개월이 되는 날(만 2개월 다 채움). 그날이 1일이면 그날, 아니면 다음 달 1일
        const full=addMonths(start, months);
        at=new Date(full.getFullYear(), full.getMonth() + (full.getDate()===1?0:1), 1, 12);
      } else at=addMonths(at, months);
      const fix=(sv.promo||{})[rank];
      if(fix) at=svcDate(fix);
      if(at>end) break;                                   // 전역보다 늦은 진급은 없어요
      promos.push({rank, date:new Date(at), fixed:!!fix});
    }
  }
  const total=svcDays(start,end)+1;                       // 입대일과 전역일을 모두 포함한 복무 일수
  const served=Math.min(total, Math.max(0, svcDays(start,d)+1));
  const left=svcDays(d,end);                              // 전역일까지 남은 날 (D-left)
  const passed=promos.filter(p=>p.date<=d);
  const rank = d<start ? "입대 전" : !br.ranks ? br.label : (passed.length ? passed[passed.length-1].rank : "이병");
  const nx=promos.find(p=>p.date>d);
  return {start, end, br, total, served, left, pct: d<start ? 0 : Math.min(100, served/total*100), rank,
    next: nx ? {rank:nx.rank, date:nx.date, left:svcDays(d,nx.date)} : null, promos, done:left<0, before:d<start};
}
const svcMd = d => `${d.getFullYear()}년 ${d.getMonth()+1}월 ${d.getDate()}일`;
const svcD = n => n===0 ? "D-DAY" : n>0 ? `D-${won(n)}` : `D+${won(-n)}`;

// ---------- 자세한 숫자 (2026-11, "군돌이처럼 자세하게") ----------
// 오늘(d) 기준. 화면 없이 숫자만 돌려줘요 (tests/check_service.js가 확인해요)
//   leftMonths·leftDaysPart : 남은 기간을 "○개월 ○일"로 (오늘 다음 날부터 전역일까지, 전역일 포함)
//   weekends : 남은 토·일 수 (내일 ~ 전역일)    paydays : 남은 월급날(매달 PAY_DAY일) 수 (내일 ~ 전역일)
//   meals    : 남은 밥 끼니 (남은 날 × 3, 재미로 보여주는 숫자예요)
//   weeks    : 남은 주 (남은 날 ÷ 7, 버림)
function svcStats(info, d){
  if(!info || info.done) return null;
  const from = info.before ? info.start : new Date(d.getFullYear(), d.getMonth(), d.getDate()+1, 12);   // 내일부터 (입대 전이면 입대일부터)
  const days = Math.max(0, svcDays(from, info.end)+1);
  let weekends=0, paydays=0;
  const payDay = typeof PAY_DAY==="number" ? PAY_DAY : 10;
  for(let x=new Date(from); x<=info.end; x.setDate(x.getDate()+1)){
    const w=x.getDay(); if(w===0||w===6) weekends++;
    if(x.getDate()===payDay) paydays++;
  }
  // 남은 기간 ○개월 ○일: from에서 개월 수를 더해 가며 전역일을 넘지 않는 만큼
  let months=0;
  while(addMonths(from, months+1) <= new Date(info.end.getTime()+DAY_MS)) months++;
  const rest = svcDays(addMonths(from, months), info.end)+1;
  return {days, weeks:Math.floor(days/7), weekends, paydays, meals:days*3, leftMonths:months, leftDaysPart:Math.max(0,rest)};
}
// 실시간 복무율 (자리 수는 아래 SVC_LIVE_DIGITS): 입대일 0시 ~ 전역일 다음 날 0시 사이에서 지금 시각이 어디쯤인지
//   d는 날짜(테스트 날짜일 수 있어요), 시각은 지금 시계에서 가져와요
// 실시간 복무율을 소수점 몇 자리까지 보여줄지 (2026-11 사용자 요청: 4 → 7 → 6 → 5자리)
//   18개월 복무는 약 470억 밀리초라 5번째 자리는 5초쯤마다 바뀌어요. 밀리초까지 세고 0.25초마다 확인해서,
//   바뀐 자리만 달력 넘어가듯 넘겨요 (svcLiveSet, CSS .fd)
const SVC_LIVE_DIGITS = 5;
const SVC_LIVE_MS = 250;
// "53.98995%" → 글자마다 칸(span.fd)으로. 숫자 칸은 넘겨지는 모양(.fdn)
const svcLiveHtml = t => [...t].map(c=>`<span class="fd${/\d/.test(c)?" fdn":""}" aria-hidden="true">${c}</span>`).join("");
// 바뀐 자리만 넘기기: 위로 반 바퀴(fdOut) → 글자 바꾸기 → 아래에서 반 바퀴(fdIn). 자리 수가 달라지면(9.99→10.00) 통째로 다시 그려요
//   "움직임 줄이기"를 켠 폰은 넘기지 않고 글자만 바꿔요
function svcLiveSet(el, t){
  el.setAttribute("aria-label", "복무율 "+t);   // 화면 읽기 프로그램용 (칸은 aria-hidden)
  const cells=el.querySelectorAll(".fd");
  if(cells.length!==t.length){ el.innerHTML=svcLiveHtml(t); return; }
  const calm = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  [...t].forEach((c,i)=>{
    const s=cells[i], now=s.dataset.next ?? s.textContent;
    if(now===c) return;
    s.dataset.next=c;
    if(calm){ s.textContent=c; delete s.dataset.next; return; }
    s.classList.remove("fdIn"); s.classList.add("fdOut");
    s.onanimationend=()=>{
      if(s.classList.contains("fdOut")){ s.textContent=s.dataset.next; s.classList.remove("fdOut"); void s.offsetWidth; s.classList.add("fdIn"); }
      else { s.classList.remove("fdIn"); delete s.dataset.next; }
    };
  });
}
function svcLivePct(info, d){
  const now=new Date(), t=new Date(d.getFullYear(), d.getMonth(), d.getDate(), now.getHours(), now.getMinutes(), now.getSeconds(), now.getMilliseconds());
  const a=new Date(info.start.getFullYear(), info.start.getMonth(), info.start.getDate()), b=new Date(info.end.getFullYear(), info.end.getMonth(), info.end.getDate()+1);
  return Math.min(100, Math.max(0, (t-a)/(b-a)*100));
}

// 그날의 계급 (월급 계산용, pay.js). 입대 전이면 null
function svcRankAt(info, d){
  d=svcNoon(d);   // 시각 말고 날짜로 비교해요 (svcNoon 설명 참고)
  if(d<info.start) return null;
  if(!info.br.ranks) return info.br.label;
  const passed=info.promos.filter(p=>p.date<=d);
  return passed.length ? passed[passed.length-1].rank : "이병";
}

// 군 생활 기능(월급·적금·휴가·전역 준비·퀘스트)에서 값을 바꾼 뒤 부르는 공통 함수.
// 카드 혜택 계산과 상관없어서 changed()(모든 기록 다시 계산) 대신 저장 + 관련 화면만 다시 그려요.
function svcChanged(){
  save(); renderSvcTab(); if(typeof toneRefresh==="function") toneRefresh();   // 진급일을 고치면 말투가 바뀔 수 있어요
  // 가계부 탭이 보이면 통째로(예산까지) 다시, 아니면 돈 관련 칸만
  if(typeof renderBook==="function" && !$("tab-book").hidden) renderBook(); else renderMoneyParts();
}

// 입대일 넣는 칸 (카드 추천 탭 상자와 군 생활 탭에서 같이 써요. p: id 앞에 붙일 글자)
function svcFormHtml(p){
  return `<div class="ddform">
    <label class="full">입대일<input type="date" data-wheel id="${p}Start"></label>
    <div class="brfield"><span>군 종류</span>${svcBranchPickHtml(p+"Branch", svcBranch().id)}</div>
    <button type="button" class="ddok" id="${p}Save">계산하기</button></div>`;
}
function bindSvcForm(p){
  const b=$(p+"Save"); if(!b) return;
  b.onclick=()=>{
    const v=$(p+"Start").value;
    if(!v){ $(p+"Start").focus(); return; }
    S.service={...svcState(), start:v, branch:$(p+"Branch").value, hide:false}; svcChanged(); renderSettings();
  };
}
// D-day 머리 (전역까지 D-○, 막대, 계급·복무 비율)
function svcHeadHtml(info){
  const endWord=info.br.end;
  // (2026-11 "글씨가 너무 많아요") 두 줄이던 계급·다음 진급을 "상병 → 병장 D-119" 한 줄로, 복무율은 막대 옆 숫자로
  // 입대 전엔 "입대까지 D-7"을 크게, 전역까지는 아래 작은 줄로 (2026-11 사용자 결정, 입대 1주 전에 설치하는 사람이 많아서)
  if(info.before) return svcHeadPreHtml(info);
  const rankLine = info.next ? `${esc(info.rank)} → ${info.next.rank} ${svcD(info.next.left)}` : esc(info.rank);
  const addr = typeof toneAddr==="function" ? toneAddr() : "";   // "민수 상병님" / "민수 일병" / "" (tone.js)
  // 전역한 뒤엔 "전역까지 D+28"이 어색해서 "전역한 지 D+28"로 (2026-11 사용 후기)
  const headWord = info.done ? `${endWord}한 지` : `${endWord}까지`;
  return `<div class="ddh"><b>${addr?esc(addr)+" ":""}${headWord}</b><span class="ddd">${svcD(info.left)}</span></div>
    <div class="bar ddbar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${info.pct.toFixed(1)}" aria-label="복무한 비율"><i style="width:${info.pct.toFixed(1)}%"></i></div>
    <p class="ddsub ddline"><span>${rankLine}</span><b id="ddLive" class="flipnum" data-notone aria-label="복무율 ${(info.before?0:svcLivePct(info,today())).toFixed(SVC_LIVE_DIGITS)}%">${svcLiveHtml((info.before?0:svcLivePct(info,today())).toFixed(SVC_LIVE_DIGITS)+"%")}</b></p>`;
}

function svcHeadPreHtml(info){
  const addr = typeof toneAddr==="function" ? toneAddr() : "";
  return `<div class="ddh"><b>${addr?esc(addr)+" ":""}입대까지</b><span class="ddd">${svcD(svcDays(today(),info.start))}</span></div>
    <div class="bar ddbar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" aria-label="복무한 비율"><i style="width:0%"></i></div>
    <p class="ddsub ddline"><span>${info.br.end}까지 ${svcD(info.left)}</span><b id="ddLive" class="flipnum" data-notone>${svcLiveHtml((0).toFixed(SVC_LIVE_DIGITS)+"%")}</b></p>`;
}

// ---------- 진급 축하 상자 (2026-11) ----------
// 일병·상병·병장으로 진급한 뒤 처음 열면 화면 가득 축하 창이 한 번 떠요. "확인"을 누를 때까지 남아요.
//   S.promoSeen: 마지막으로 축하(또는 확인)한 계급. 처음 쓰는 사람(값 없음)은 지금 계급을 조용히 기억만 해요
//   (상병 때 설치했는데 "상병 진급 축하"가 뜨면 이상해서요). 예전 말투 알림(S.toneSeen="down")을 본 이병이었으면 이병부터 세요
//   입대일·진급일을 고쳐서 계급이 내려가면 알림 없이 그 계급으로 맞춰요
const SVC_PROMO_ORDER = ["이병","일병","상병","병장"];
// 축하 창을 띄우는 계급 (계급 아래 한마디는 2026-11 사용자 결정으로 뺐어요: 계급 글자와 남은 날만)
const SVC_PROMO_RANKS = ["일병","상병","병장"];
// 돌려주는 값: null(띄울 것 없음) | {rank, kind:"show"} | {rank, kind:"remember"}(조용히 기억)
function svcPromoNote(info){
  if(!info || info.before || info.done || !info.br.ranks) return null;
  const now=SVC_PROMO_ORDER.indexOf(info.rank); if(now<0) return null;
  const seen = S.promoSeen || (S.toneSeen==="down" ? "이병" : null);
  if(!seen) return {rank:info.rank, kind:"remember"};
  const was=SVC_PROMO_ORDER.indexOf(seen);
  if(was===now) return null;
  return now>was && SVC_PROMO_RANKS.includes(info.rank) ? {rank:info.rank, kind:"show"} : {rank:info.rank, kind:"remember"};
}
// 화면 가득 채우는 축하 창 (2026-11 사용자 요청 "확인 누르면 닫히는 창처럼").
//   군 생활 탭 안이 아니라 body에 붙여서, 어느 탭에서 앱을 열어도 맨 위에 떠요. 처음 화면(동의·입대일)이 떠 있으면 그 뒤에 띄워요.
//   "확인"을 눌러야 닫히고(S.promoSeen 저장), 닫기 전엔 뒤 화면 스크롤·탭 스와이프가 막혀요(body.ob-open)
function svcPromoShow(info){
  const old=$("promoFull");
  const n=svcPromoNote(info);
  if(n && n.kind==="remember"){ S.promoSeen=n.rank; save(); }
  if(!n || n.kind!=="show" || document.body.classList.contains("ob-open") && !old){ if(old){ old.remove(); document.body.classList.remove("ob-open"); } return; }
  if(old && old.dataset.rank===n.rank) return;   // 이미 떠 있으면 그대로
  if(old) old.remove();
  const sub = n.rank==="병장" ? `${info.br.end}까지 ${svcD(info.left)}` : info.next ? `${info.next.rank}까지 ${svcD(info.next.left)}` : "";
  const addr = typeof toneAddr==="function" ? toneAddr() : "";
  const el=document.createElement("div");
  el.id="promoFull"; el.className="promofull"; el.dataset.rank=n.rank;
  el.setAttribute("role","dialog"); el.setAttribute("aria-modal","true"); el.setAttribute("aria-labelledby","promoT");
  el.innerHTML=`<div class="pf-in">
      <div class="pf-emoji" aria-hidden="true">🎉</div>
      <p class="pf-small">${addr?esc(addr)+", ":""}진급을 축하드려요!</p>
      <h2 id="promoT" class="pf-rank">${esc(n.rank)}</h2>
      ${sub?`<p class="pf-dday">${sub}</p>`:""}
    </div>
    <button type="button" class="pf-ok" id="promoOk">확인</button>`;
  document.body.appendChild(el); document.body.classList.add("ob-open");
  svcConfetti(el);
  $("promoOk").onclick=()=>{ S.promoSeen=n.rank; save(); el.remove(); document.body.classList.remove("ob-open"); };
}

// 진급 축하 창의 색종이 (2026-11 사용자 결정, 컨페티 · 피크엔드 법칙): 창이 뜰 때 한 번만 2초 동안 떨어지고 끝.
//   국방색·모래색·흰색만 써서 군 느낌은 그대로. 조각은 누를 수 없고(pointer-events:none) 다 떨어지면 지워요.
//   움직임 줄이기를 켠 폰에선 안 뿌려요
const PROMO_CONFETTI = { n:46, colors:["#E9DFC0","#C9B98A","#ffffff","#8FA05A"], ms:2200 };
function svcConfetti(box){
  if(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const layer=document.createElement("div"); layer.className="pfconf"; layer.setAttribute("aria-hidden","true");
  for(let i=0;i<PROMO_CONFETTI.n;i++){
    const c=document.createElement("i");
    c.style.left=(Math.random()*100)+"%";
    c.style.background=PROMO_CONFETTI.colors[i%PROMO_CONFETTI.colors.length];
    c.style.setProperty("--r", (Math.random()*720-360)+"deg");      // 떨어지며 도는 각도
    c.style.setProperty("--x", (Math.random()*80-40)+"px");         // 옆으로 흔들리는 정도
    c.style.animationDelay=(Math.random()*0.5)+"s";
    c.style.animationDuration=(1.3+Math.random()*0.7)+"s";
    if(i%3===0) c.className="dot";
    layer.appendChild(c);
  }
  box.appendChild(layer);
  setTimeout(()=>layer.remove(), PROMO_CONFETTI.ms+600);
}

// (예전 renderService: 카드 추천 탭 맨 위의 D-day 상자. 2026-11에 군 생활 탭을 맨 앞에 두면서 뺐어요.
//  전역일 계산·D-day는 군 생활 탭 맨 위(renderSvcTab)에서만 보여요)

// ---------- 칸 나누기: 군 생활 탭 · 가계부 탭 · 할인업소 탭 (2026-11) ----------
// 예전엔 군 생활 탭 한 곳에 8칸이 다 있어서 너무 길었어요. 성격대로 나눴어요.
//   군 생활 탭 : D-day·진급 일정(항상 펼침) → 🗺️ 퀘스트 → 🏖️ 휴가 → ✅ 전역 준비   (복무 일정·할 일)
//   가계부 탭  : 💵 월급 → 💰 적금                                                 (돈 관련, 예산 바로 아래)
//   (📚 자기개발비 칸은 2026-11에 뺐어요. 퀘스트 "자기개발비 지원 받기"로 단계만 챙겨요)
//   할인업소 탭: 🏷️ 장병 할인업소 (discounts.js)                                   (외출·외박·휴가 때 갈 곳)
// 각 파일은 ○○Html()로 칸을 그리고 bind○○()로 버튼을 연결해요. 파일이 없으면(정답 테스트 등) 건너뛰어요.
const SVC_PARTS = [
  ["missHtml","bindMiss","miss"],          // 💸 놓치면 손해 (miss.js): 자기개발비·휴가비·적금 직접 넣는 달·카드 TIP
  ["questHtml","bindQuest","quest"],       // 퀘스트 (quests.js): 챙기면 받을 수 있는 것
  ["leaveHtml","bindLeave","leave"],       // 휴가 (leave.js)
  ["checklistHtml","bindChecklist","ck"],  // 전역 준비 (checklist.js)
  ["othersHtml","bindOthers","others"],    // 👥 다른 사람 D-day (others.js): 동기·친구·가족 전역일, 최대 12명
];
const MONEY_PARTS = [
  ["payHtml","bindPay","pay"],             // 월급 (pay.js) — 입대일이 있어야 계산돼요
  ["savingsHtml","bindSavings","save"],    // 적금 (savings.js) — 입대일이 있어야 계산돼요
];
// 🎯 전역 때 목돈(goal.js)은 2026-11에 없앴어요 (사용자 의견 "왜 있는지 잘 모르겠어요"). git 기록에 남아 있어요
// 입대일(svcInfo) 없이는 못 그리는 칸: 전역일이 있어야 계산되는 것만 (2026-11 사용자 의견 "입대일 안 넣어도 쓸 수 있게").
//   월급은 계급을 직접 고르면(pay.js), 적금은 납입액·한도까지는(savings.js), 퀘스트·휴가는 입대일 없이도 돼요
const NEED_SVC = new Set(["ck","miss"]);
const CK_SHOW_DAYS = 183;   // 전역 준비 칸을 보여주기 시작하는 때: 전역 6개월(약 183일) 전부터

// 칸 하나를 "접히는 상자"로: 맨 위 머리줄(<div class="ddh">…</div>, 제목 + 핵심 숫자)을 누르는 줄(summary)로 써요.
// 그래서 접혀 있어도 "🏖️ 휴가 D-18", "💰 장병내일준비적금 2,019만원"처럼 한 줄 요약이 보여요.
// 모든 칸의 Html()은 이 머리줄로 시작해요 (새 칸을 만들 때도 지켜 주세요).
// 칸마다 제목 앞 아이콘 (util.js ICONS, 국방색 배지). 2026-11 사용자 결정 "B 모래색 네모 배지"
const PART_ICON = {miss:"alert", quest:"flag", leave:"calendar", ck:"check", others:"users", pay:"wallet", save:"coins"};
// 접지 않고 늘 펼쳐 두는 칸: 💸 놓치면 손해 (진짜 중요한 것만 모아서, 눌러서 열 필요가 없게)
//   2026-11부터 다른 칸은 누르면 화면 전체로 열리는 창(main.js "새 창 + 뒤로가기")이라, 놓치면 손해까지 창이면 안 보여서요
const INLINE_PARTS = new Set(["miss"]);
function foldPart(html, key){
  const m=html.match(/^\s*<div class="ddh">([\s\S]*?)<\/div>/);
  if(!m) return `<section class="svsec">${html}</section>`;
  if(INLINE_PARTS.has(key)) return `<section class="svsec" data-sec="${key}"><div class="ddh">${ico(PART_ICON[key])}${m[1]}</div>${html.slice(m[0].length)}</section>`;
  return `<details class="svsec svfold" data-key="sec-${key}"><summary class="ddh">${ico(PART_ICON[key])}${m[1]}</summary>${html.slice(m[0].length)}</details>`;
}
// 여러 칸을 box에 그리기. 다시 그려도 사용자가 펼쳐 둔 칸(data-key가 있는 details)은 펼친 채로, 접어 둔 칸은 접은 채로 둬요
//   (svFoldMemo: 탭을 오가도 기억하도록 앱이 켜져 있는 동안 펼침 상태를 모아 둬요. 저장은 안 해요)
const svFoldMemo={};
const FOLD_OPEN_DEFAULT = new Set();   // 처음부터 열어 둘 칸 (지금은 없어요: 놓치면 손해는 접지 않는 칸 INLINE_PARTS, 나머지는 누르면 창으로 열려요)
function renderParts(box, parts, head, tail){
  box.querySelectorAll("details[data-key]").forEach(d=>{ svFoldMemo[d.dataset.key]=d.open; });
  const ok=parts.filter(([h])=>typeof window[h]==="function");
  // 칸 함수가 빈 글("")을 돌려주면 그 칸은 통째로 안 그려요 (예: 💸 놓치면 손해가 없을 때, 2026-11 "글씨가 너무 많아요")
  box.innerHTML = (head||"") + ok.map(([h,,key])=>{ const html=window[h](); return html ? foldPart(html, key) : ""; }).join("") + (tail||"");
  // 처음엔 FOLD_OPEN_DEFAULT 칸만 펼쳐서 보여줘요 (사용자가 접으면 그다음부턴 접힌 채로)
  box.querySelectorAll("details[data-key]").forEach(d=>{ const k=d.dataset.key; if(k in svFoldMemo) d.open=svFoldMemo[k]; else if(FOLD_OPEN_DEFAULT.has(k)) d.open=true; });   // 그 밖엔 그린 그대로 (예: 받은 휴가를 아직 안 넣었으면 입력 칸이 펼쳐져 있어요)
  ok.forEach(([,b])=>{ if(typeof window[b]==="function") window[b](); });
}

// 군 생활 탭
function renderSvcTab(){
  const box=$("svc"); if(!box) return;
  const info=svcInfo(today());
  if(!info){
    // 입대일이 없어도 퀘스트·휴가·다른 사람 D-day는 그대로 써요 (2026-11 사용자 의견 "입대일 안 넣어도 쓸 수 있게").
    //   전역일이 있어야 하는 칸(전역 준비·놓치면 손해)만 빼고(NEED_SVC), 맨 위엔 입대일 넣는 칸 하나만 둬요
    //   (예전엔 이 칸과 다른 사람 D-day만 있어서 입대일을 넣기 전엔 군 생활 탭을 거의 못 썼어요)
    renderParts(box, SVC_PARTS.filter(([,,key])=>!NEED_SVC.has(key)), (typeof guideHtml==="function"?guideHtml():"")+`<section class="svsec"><div class="ddh">${ico("calendar")}<b>입대일 넣기</b><span class="ddd sm">전역일 D-day</span></div>
      ${svcFormHtml("sx")}</section>`);
    bindSvcForm("sx"); if(typeof bindGuide==="function") bindGuide(); return;
  }
  const endWord=info.br.end, st=svcStats(info, today()), sv=svcState();
  const wd=d=>"일월화수목금토"[d.getDay()];   // 전역일 칸은 연도도 같이 "28.5.10 (수)" (2026-11, 1년 넘게 남으면 몇 년인지 헷갈려서)
  const L=typeof leaveSummary==="function" ? leaveSummary(today()) : null;
  const tile=(k,v)=>`<div><span>${k}</span><b class="${String(v).replace(/<[^>]+>/g,"").length>7?"lg":""}">${v}</b></div>`;   // 긴 값("14개월 2일")은 글자를 줄여요   // 작은 설명 줄은 뺐어요 (2026-11)
  // 진급 축하 상자 (일병·상병·병장, 진급 뒤 처음 열면 한 번 — svcPromoNote)
  const head=(typeof guideHtml==="function"?guideHtml():"")+`<section class="svsec hero">${svcHeadHtml(info)}
    ${st?`<div class="ddtiles">
      ${tile("복무한 날", `${won(info.served)}일`, `전체 ${won(info.total)}일`)}
      ${tile("남은 기간", `${st.leftMonths?`${st.leftMonths}개월 `:""}${st.leftDaysPart}일`, `${won(st.weeks)}주`)}
      ${tile(`${endWord}일<i class="twd2"> (${wd(info.end)})</i>`, `${String(info.end.getFullYear()).slice(2)}.${info.end.getMonth()+1}.${info.end.getDate()}<span class="twd"> (${wd(info.end)})</span>`, sv.end?"직접 고친 날":`${info.end.getFullYear()}년`)}
      ${tile("남은 주말", `${won(st.weekends)}일`, "토·일")}
      ${tile("남은 월급날", `${st.paydays}번`, `매달 ${typeof PAY_DAY==="number"?PAY_DAY:10}일`)}
      ${tile("남은 밥", `${won(st.meals)}끼`, "하루 3끼")}
    </div>`:""}
    ${L && (L.now||L.next) ? `<p class="ddsub">🏖️ ${L.now?"지금 휴가 중이에요":`다음 휴가까지 <b>${svcD(L.next.inDays)}</b> (${esc(L.next.plan.type)} ${L.next.plan.days}일)`}</p>`:""}
    ${info.promos.length?`<details class="fold ddmore" data-key="promo"><summary>진급 일정 보기</summary>
      <div class="ddlist">${[{rank:"이병 (입대)",date:info.start}, ...info.promos.map(p=>({...p, rank:p.rank+(p.fixed?" (직접 고침)":"")})), {rank:endWord+(sv.end?" (직접 고침)":""), date:info.end}]
        .map(p=>`<div class="${p.date<=today()?"past":""}"><span>${esc(p.rank)}</span><span>${svcMd(p.date)}</span></div>`).join("")}</div>
      <div class="svbtns"><button type="button" class="ddx linkbtn" id="svEditGo">진급일 고치기</button></div></details>`:""}
</section>`;
  // 전역일·입대일·진급일 고치기 칸은 2026-11에 군 생활 탭에서 뺐어요 (사용자 의견 "탭이 자꾸 스크롤 돼요").
  //   설정 탭 "군 복무"(svcSettingsHtml("sv"))와 똑같은 칸이 두 군데 있었어요. 자주 안 쓰는 칸이라 설정 탭에만 두고,
  //   진급 일정 아래 "설정 탭 군 복무" 버튼으로 바로 가게 했어요. 다시 군 생활 탭에 넣지 마세요
  // 전역 준비는 전역 6개월(CK_SHOW_DAYS) 전부터 보여줘요 (2026-11 사용 후기 4, 사용자 결정).
  //   입대 1주 전에 "남은 휴가 확인하기 (D-493)"처럼 1년 반 뒤 일이 떠서 군 생활 탭만 길어 보였어요. 체크해 둔 기록(S.checklist)은 그대로예요
  renderParts(box, SVC_PARTS.filter(([,,key])=>key!=="ck" || info.left<=CK_SHOW_DAYS), head, "");
  // [진급일 고치기] → 설정 탭 군 복무 칸 (거기에 [조기 −1달]·[누락 +1달]). 예전엔 "실제와 다르면 [설정 탭 군 복무]에서 …눌러 주세요"
  //   문장 속 작은 버튼이었는데, 사용법 설명 문장 + 다른 크기 버튼이라 2026-11 통일성 점검에서 보조 버튼 하나로 바꿨어요
  const eg=$("svEditGo"); if(eg) eg.onclick=()=>guideOpen("set", '[data-key="st-svc"]');
  if(typeof bindGuide==="function") bindGuide();
  svcPromoShow(info);   // 진급 축하 창 (화면 가득, 위 svcPromoShow)
  if(typeof widgetSync==="function") widgetSync();   // 바탕화면 위젯에 날짜 넘기기 (앱일 때만, widget.js)
  svcLiveTick();
}

// 큰 금액을 "약 1,510만원"처럼 만원 단위로 반올림 (man()은 1510.3만원처럼 소수점이 나와요)
const manRound = v => `${won(Math.round(v/10000))}만원`;

// 실시간 복무율: 군 생활 탭이 보일 때만 1초마다 숫자를 바꿔요 (안 보이면 아무것도 안 해요)
let svcLiveTimer=null;
let svcScrollAt=0;   // 마지막으로 스크롤한 시각 (아래 svcLiveTick)
if(typeof window!=="undefined" && window.addEventListener) window.addEventListener("scroll", ()=>{ svcScrollAt=performance.now(); }, {passive:true});
function svcLiveTick(){
  clearInterval(svcLiveTimer);
  // 0.1초마다 다시 쓰니까 svcInfo(진급일 계산 등)는 날이 바뀔 때만 다시 해요
  let infoDay="", info=null;
  svcLiveTimer=setInterval(()=>{
    const el=$("ddLive"); if(!el || $("tab-svc").hidden || document.hidden) return;
    // 스크롤하는 동안은 숫자를 안 넘겨요 (2026-11 "스크롤할 때 너무 버벅거려요": 0.25초마다 글자를 바꾸면 폰이 스크롤 중에도 화면을 다시 그렸어요)
    if(performance.now()-svcScrollAt < 400) return;
    const d=today(), k=iso(d);
    if(k!==infoDay){ info=svcInfo(d); infoDay=k; }
    if(info && !info.before) svcLiveSet(el, svcLivePct(info, d).toFixed(SVC_LIVE_DIGITS)+"%");
  }, SVC_LIVE_MS);
}

// 가계부 탭의 돈 관련 칸 (book.js renderBook이 그릴 때마다 같이 불러요)
function renderMoneyParts(){
  const box=$("bk-money"); if(!box) return;
  const has=!!svcInfo(today());
  const parts=MONEY_PARTS.filter(([,,key])=>has || !NEED_SVC.has(key));
  const head = "";   // 입대일이 없어도 월급(계급 직접 고르기)·적금은 그려요. 목돈만 빠져요 (NEED_SVC)
  renderParts(box, parts, head);
}

// 할인업소 탭 (discounts.js). 입대일이 없어도 볼 수 있어요
function renderDcTab(){
  if(!S.dcSeen){ S.dcSeen=true; save(); }   // 할인업소 탭을 한 번 열면 💡 TIP 안내가 빠져요 (alerts.js refTips)
  const box=$("dc"); if(!box || typeof discountsHtml!=="function") return;
  box.innerHTML=discountsHtml();
  bindDiscounts();
}

// ---------- 가계부 달력에 넣을 날 ----------
// 돌려주는 값: [{day:"YYYY-MM-DD", icon, text}]
function serviceEvents(ym){
  const info=svcInfo(today()); if(!info) return [];
  const out=[];
  info.promos.forEach(p=>{ if(iso(p.date).startsWith(ym)) out.push({day:iso(p.date), icon:"🎖️", text:`${p.rank} 진급`}); });
  if(iso(info.end).startsWith(ym)) out.push({day:iso(info.end), icon:"🎉", text:`${info.br.end}일`});
  // 다른 군 생활 파일의 날: 적금(💰 직접 넣는 달·매칭 입금), 월급날(💵), 휴가(🏖️)
  for(const f of ["savingsEvents","payEvents","leaveEvents"]) if(typeof window[f]==="function") out.push(...window[f](ym));
  return out;
}

// ---------- "군 복무" 입력 칸 (설정 탭) ----------
// p: id 앞 글자. 예전엔 군 생활 탭에도 같은 칸("se")이 있어서 id가 겹치지 않게 나눴어요. 지금은 설정 탭 "sv"만 써요
// 전역일을 맨 위에 둬요: 휴가 반납·조기 전역·연장처럼 실제 전역일이 계산과 다를 때 본인이 바로 고치게
function svcSettingsHtml(p="sv"){
  const sv=svcState(), br=svcBranch(), info=svcInfo(today());
  // 제목("🎖️ 군 복무")은 설정 탭의 칸 머리줄(book.js renderSettings)이 달아요
  return `<label class="full">부를 이름 <small class="muted">예: 민수 → "민수 상병님"</small><input id="${p}Nick" maxlength="10" value="${esc(S.nick||"")}" placeholder="비우면 계급만"></label>
  ${info?`<label class="full">${br.end}일 <small class="muted">${sv.end?`직접 고친 날 · 계산한 날은 ${svcCalcEnd()}`:"계산한 날"}</small><input type="date" id="${p}End" value="${esc(sv.end||iso(info.end))}"></label>
  ${sv.end?`<div class="full"><button type="button" class="ddx sereset" id="${p}EndReset">↩ 계산한 날(${svcCalcEnd()})로 되돌리기</button></div>`:""}`:""}
  <label class="full">입대일<input type="date" data-wheel id="${p}Start" value="${esc(sv.start||"")}"></label>
  <div class="full brfield"><span>군 종류</span>${svcBranchPickHtml(p+"Branch", br.id, {months:true})}</div>
  ${info && br.ranks?svcPromoRowsHtml(info, sv):""}`;
}
// 진급 줄 (2026-11): 계급마다 진급일 + [조기 −1달] [누락 +1달] 버튼.
//   왜? 날짜 칸을 계급마다 고르는 건 처음 쓰는 사람에게 어려웠어요. "나 1월 1일에 상병 달았는데 앱은 12월이래"면
//   상병 줄의 "누락 +1달"만 누르면 돼요. 누르면 S.service.promo[계급]에 그 날짜가 저장되고(직접 고친 날),
//   그 뒤 계급은 그 날부터 다시 세서 같이 밀려요 (svcInfo가 고친 날부터 개월 수를 더해요).
function svcPromoRowsHtml(info, sv){
  const md=d=>`${String(d.getFullYear()).slice(2)}.${d.getMonth()+1}.${d.getDate()}`;
  return `<div class="full prlist"><b class="prh">진급일</b>${info.promos.map(p=>`<div class="prrow">
      <span class="prr"><b>${p.rank}</b> ${md(p.date)} <small class="muted">${p.date<=today()?"✓":""}${p.fixed?" 고침":""}</small></span>
      <span class="prb"><button type="button" class="ddx" data-prshift="${p.rank}:-1">조기 −1달</button><button type="button" class="ddx" data-prshift="${p.rank}:1">누락 +1달</button>${p.fixed?`<button type="button" class="ddx" data-prreset="${p.rank}">↩</button>`:""}</span>
    </div>`).join("")}</div>`;
}
// 직접 고친 전역일을 빼고 규칙대로 계산한 전역일 (안내용: "계산한 날은 ○○")
function svcCalcEnd(){
  const info=svcInfo(today(), {calcEnd:true});
  return info ? svcMd(info.end) : "";
}
function bindSvcSettings(f, p="sv"){
  const q=id=>f.querySelector("#"+p+id);
  const upd=patch=>{ S.service={...svcState(), ...patch}; svcChanged(); renderSettings(); };
  if(q("Nick")) q("Nick").onchange=e=>{ S.nick=e.target.value.trim(); svcChanged(); renderSettings(); };
  if(q("Start")) q("Start").onchange=e=>upd({start:e.target.value});
  if(q("Branch")) q("Branch").onchange=e=>upd({branch:e.target.value, end:"", promo:{}});   // 군 종류를 바꾸면 직접 고친 날짜는 지워요
  // 전역일: 계산한 날과 같으면 "직접 고침"으로 남기지 않아요 (그래야 입대일을 고칠 때 같이 바뀌어요)
  if(q("End")) q("End").onchange=e=>{ const v=e.target.value, c=svcInfo(today(),{calcEnd:true}); upd({end: v && c && v===iso(c.end) ? "" : v}); };
  if(q("EndReset")) q("EndReset").onclick=()=>upd({end:""});
  // 조기 진급(−1달)·진급 누락(+1달): 지금 보이는 그 계급 진급일에서 한 달 앞·뒤로 (뒤 계급은 svcInfo가 같이 밀어요)
  f.querySelectorAll("[data-prshift]").forEach(b=>b.onclick=()=>{
    const [rank,n]=b.dataset.prshift.split(":"), p=(svcInfo(today())||{promos:[]}).promos.find(x=>x.rank===rank); if(!p) return;
    upd({promo:{...(svcState().promo||{}), [rank]:iso(addMonths(p.date, +n))}});
  });
  f.querySelectorAll("[data-prreset]").forEach(b=>b.onclick=()=>{ const promo={...(svcState().promo||{})}; delete promo[b.dataset.prreset]; upd({promo}); });
}
