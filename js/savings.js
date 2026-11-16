/* =====================================================================
 * 맞후임 — 장병내일준비적금 계산 (savings.js)
 * ---------------------------------------------------------------------
 * 한 달 납입액·금리·가입한 달을 넣으면, 전역할 때 받을 돈(원금 + 은행 이자 + 매칭지원금)을
 * 미리 계산해 보여줘요. "전역할 때 손에 쥐는 돈"을 세는 기능이에요 (service.js의 D-day 상자 안에 나와요).
 *
 *   - savingsCalc(p)      : 계산만 (화면·저장과 상관없는 순수 함수, tests/check_service.js가 검사해요)
 *   - savingsInfo(d)      : 내 설정(S.savings) + 전역일(service.js)로 savingsCalc를 불러요
 *   - savingsNow(s, d)    : 그중 오늘까지 넣은 달만 센 "지금까지 모인 돈" (2026-11, 아래 설명)
 *   - savingsHtml() / bindSavings() : 가계부 탭의 적금 칸 (입력 + 계산 결과, service.js renderMoneyParts가 불러요)
 *   - savingsEvents(ym)   : 달력에 넣을 날 (직접 넣어야 하는 달, 매칭지원금 입금 예정일)
 *
 * 저장: S.savings = { from:"2026-02", a1:300000, a2:250000, rate:5 }  (기기에만 저장)
 *
 * ⚠ 숫자 출처: 국방부「장병내일준비적금」안내 자료 (2025-01-17 기준, 파일 이름 …250117.pdf)
 *   해마다 바뀌는 규칙이라 "언제부터인지"를 꼭 같이 적었어요. 새 자료가 나오면 아래 표만 고쳐요.
 *   - 한 달 한도: ~2024-12 계좌당 20만원·한 사람 40만원 / 2025-01~ 계좌당 30만원·한 사람 55만원
 *                 1인 2계좌(서로 다른 은행), 5만원 단위, 납입 한도는 중간에 못 바꿔요
 *   - 매칭지원금: 2022년 납입분 원리금의 33%, 2023년 원리금의 71%, 2024~2025년 납입분 원금의 100%
 *                 2026년 납입분도 원금의 100% (위 자료에는 없고, 2026-11에 사용자(앱 만든 사람)가 확인해 준 값)
 *                 ※ 2027년 이후 납입분 비율은 아직 확인 전이에요 → 100%로 가정하고 화면에 "확인 필요"를 띄워요
 *                 ※ 2022~2023년 방식(원리금 기준·국가지원이자 1%)은 지금 복무 중인 사람에게 해당이 없어서 계산하지 않아요
 *   - 은행 이자: "5% 수준"(자료의 평균 금리 표는 2023년 1월 기준이라 오래됐어요) → 기본 5%, 사용자가 고칠 수 있어요
 *                이자소득은 비과세라 세금을 빼지 않아요
 *   - 가입 기간 최대: 육군·해병 18개월, 해군 20개월, 공군·사회복무요원 21개월 (service.js 복무 기간과 같아요)
 *   - 매칭지원금 입금: 만기 해지한 다음 달 25일
 *   - 가입 첫 달과 전역하는 달은 급여에서 자동으로 빠지지 않아서(중앙공제 안 됨) 직접 넣어야 해요
 * ===================================================================== */

// 한 달 납입 한도: from(이 달부터) 이후 가장 마지막 줄을 써요
const SAVINGS_LIMITS = [
  {from:"2000-01", perAcct:200000, total:400000},
  {from:"2025-01", perAcct:300000, total:550000},
];
// 매칭지원금: 납입한 해(year)별 비율. base:"principal"(원금 기준) / "both"(원리금 기준, 지금은 계산 안 함)
//   confirmed:false 는 자료에 없는 해라 가정한 값이에요 (화면에 "확인 필요")
const SAVINGS_MATCH = {
  2022:{rate:0.33, base:"both"}, 2023:{rate:0.71, base:"both"},
  2024:{rate:1, base:"principal", confirmed:true}, 2025:{rate:1, base:"principal", confirmed:true},
  2026:{rate:1, base:"principal", confirmed:true},   // 2026-11 확인 (위 자료 다음에 나온 값)
};
const SAVINGS_MATCH_LAST = 2026;                     // 확인된 마지막 해. 새 해 비율을 확인하면 위 표에 넣고 이 숫자도 올려요
const SAVINGS_MATCH_ASSUMED = {rate:1, base:"principal", confirmed:false};   // 그 뒤 해 (아직 확인 전)
const SAVINGS_UNIT = 50000;                 // 5만원 단위
const SAVINGS_SRC = "국방부 장병내일준비적금 안내 (2025년 1월 기준), 2026년 매칭 비율은 2026년 11월 확인";

// "2026-02" + 3 → "2026-05"
function ymAdd(ym, n){ const [y,m]=ym.split("-").map(Number); const d=new Date(y, m-1+n, 1, 12); return iso(d).slice(0,7); }
// a부터 b까지 몇 달인지 (둘 다 포함): "2026-01" ~ "2026-03" → 3
function ymCount(a, b){ const [y1,m1]=a.split("-").map(Number), [y2,m2]=b.split("-").map(Number); return (y2-y1)*12+(m2-m1)+1; }
function savingsLimitAt(ym){ return SAVINGS_LIMITS.filter(l=>l.from<=ym).pop(); }
function savingsMatchAt(year){ return SAVINGS_MATCH[year] || (year>SAVINGS_MATCH_LAST ? SAVINGS_MATCH_ASSUMED : null); }

// ---------- 계산 (순수 함수) ----------
// p: { from:"YYYY-MM"(첫 납입 달), n:납입 횟수, a1, a2:계좌별 한 달 납입액, rate:연 금리(0.05) }
// 돌려주는 값: { n, monthly, principal, interest, match, total, warn:[문장], check:[문장] }
//   warn : 입력이 규칙에 안 맞아요 (한도 초과, 5만원 단위 아님)
//   check: 계산은 했지만 자료로 확인 못 한 부분 (2026년 이후 매칭 비율 등)
function savingsCalc(p){
  const a1=Math.max(0,+p.a1||0), a2=Math.max(0,+p.a2||0), monthly=a1+a2, n=Math.max(0,Math.floor(+p.n||0)), rate=Math.max(0,+p.rate||0);
  const warn=[], check=[];
  const lim=savingsLimitAt(p.from);
  if(lim){
    if(a1>lim.perAcct || a2>lim.perAcct) warn.push(`계좌 하나에 한 달 ${man(lim.perAcct)}까지 넣을 수 있어요 (${p.from.slice(0,4)}년 ${+p.from.slice(5)}월 기준)`);
    if(monthly>lim.total) warn.push(`한 사람이 한 달에 ${man(lim.total)}까지 넣을 수 있어요 (${p.from.slice(0,4)}년 ${+p.from.slice(5)}월 기준)`);
  }
  if(a1%SAVINGS_UNIT || a2%SAVINGS_UNIT) warn.push("납입액은 5만원 단위로 정해요");
  const principal=monthly*n;
  // 적금 이자(단리): 첫 달에 넣은 돈은 n달, 마지막 달에 넣은 돈은 1달 동안 이자가 붙어요
  //   = 한 달 납입액 × 금리/12 × (1+2+…+n) = 한 달 납입액 × 금리/12 × n(n+1)/2
  //   예) 40만원 × 18달 × 5% → 285,000원 (국방부 자료 예시와 같아요)
  const interest=Math.round(monthly*rate/12*n*(n+1)/2);
  // 매칭지원금: 납입한 달마다 그해 비율을 곱해요
  let match=0, assumed=0, old=0;
  for(let i=0;i<n;i++){
    const y=+ymAdd(p.from,i).slice(0,4), r=savingsMatchAt(y);
    if(!r || r.base!=="principal"){ old++; continue; }
    match+=monthly*r.rate;
    if(!r.confirmed) assumed++;
  }
  if(assumed) check.push(`${SAVINGS_MATCH_LAST+1}년 이후 납입분 ${assumed}달의 매칭 비율은 아직 확인 전이라 원금의 100%로 가정했어요. 나라사랑포털 앱 "적금 예상수령액 조회"에서 확인해 주세요.`);
  if(old) check.push(`2023년 이전에 넣은 ${old}달의 매칭지원금은 계산 방식이 달라서 빼고 계산했어요.`);
  return {n, monthly, principal, interest, match:Math.round(match), total:principal+interest+Math.round(match), warn, check};
}

// ---------- 내 설정으로 계산 ----------
function savingsState(){ return S.savings || {}; }
// 돌려주는 값: null(입대일·납입액이 없음) 또는 savingsCalc 결과 + {from, to, payDay(원금 받는 날), matchDay(매칭 입금일)}
function savingsInfo(d){
  const sv=savingsState(), info=typeof svcInfo==="function" ? svcInfo(d) : null;
  if(!info || !((+sv.a1||0)+(+sv.a2||0))) return null;
  const from = /^\d{4}-\d{2}$/.test(sv.from||"") ? sv.from : iso(info.start).slice(0,7);   // 비우면 입대한 달부터
  const to = iso(info.end).slice(0,7);                                                       // 전역하는 달까지
  const n = Math.max(0, Math.min(ymCount(from,to), info.br.months));                         // 군별 최대 가입 기간까지만
  const r = savingsCalc({from, n, a1:sv.a1, a2:sv.a2, rate:(sv.rate??5)/100});
  // 전역일에 만기 해지한다고 보고, 매칭지원금은 그다음 달 25일
  const matchDay = new Date(info.end.getFullYear(), info.end.getMonth()+1, 25, 12);
  // 마지막으로 넣는 달: 보통은 전역하는 달이지만, 최대 가입 기간에 걸리면 그보다 앞 달에서 끝나요
  //   (예: 육군 1월 15일 입대·1월 가입 → 1월~다음 해 7월은 19달인데 최대 18달이라 6월이 마지막)
  const last = n ? ymAdd(from, n-1) : from;
  return {...r, from, to, last, payDay:info.end, matchDay};
}

// ---------- 지금까지 모인 돈 (2026-11 사용자 의견 "적금이 무조건 2,300만원으로 나와요") ----------
// 예전엔 칸 머리줄에 만기 금액(다 넣었을 때)만 보여서, 입대한 날이나 전역 직전이나 늘 같은 숫자였어요.
// 이제는 오늘까지 넣은 달 수로 센 금액을 크게 보여주고, 만기 금액은 아래 한 줄로 보여줘요. 한 달 넣을 때마다 숫자가 올라가요.
//   - 넣은 달: 처음 넣은 달부터 오늘까지. 이번 달은 월급날(pay.js PAY_DAY, 10일 — 적금이 월급에서 빠지는 날)이 지나야 세요
//   - 은행 이자: 다 채운 달만큼만 (첫 달 돈은 넣은 달 수 − 1달, 마지막에 넣은 돈은 0달) = 한 달 납입액 × 금리/12 × n(n−1)/2
//   - 매칭지원금: 넣은 달마다 그해 비율만큼 쌓여요 (실제로는 만기 해지한 다음 달에 한꺼번에 들어와요)
// s: savingsInfo 결과, d: 오늘. 돌려주는 값: {n(넣은 달), principal, interest, match, total}
function savingsNow(s, d){
  if(!s) return null;
  const day = typeof PAY_DAY==="number" ? PAY_DAY : 10, cur=iso(d).slice(0,7);
  let n = cur<s.from ? 0 : ymCount(s.from, cur) - (d.getDate()>=day ? 0 : 1);
  n = Math.max(0, Math.min(n, s.n));
  const sv=savingsState(), rate=(sv.rate??5)/100;
  const r = savingsCalc({from:s.from, n, a1:sv.a1, a2:sv.a2, rate});
  const interest = Math.round(r.monthly*rate/12*n*Math.max(0,n-1)/2);
  return {n, principal:r.principal, interest, match:r.match, total:r.principal+interest+r.match};
}

// ---------- 가계부 탭의 적금 칸 ----------
function savingsHtml(){
  const sv=savingsState(), info=svcInfo(today()), s=savingsInfo(today());
  const lim=savingsLimitAt(sv.from || (info ? iso(info.start).slice(0,7) : iso(today()).slice(0,7)));
  const md=d=>`${d.getFullYear()}년 ${d.getMonth()+1}월 ${d.getDate()}일`;
  const form=`<div class="svform">
    <label>첫 번째 계좌 (한 달)<input type="number" inputmode="numeric" step="50000" min="0" id="sgA1" value="${+sv.a1||""}" placeholder="예: 300000"></label>
    <label>두 번째 계좌 (한 달)<input type="number" inputmode="numeric" step="50000" min="0" id="sgA2" value="${+sv.a2||""}" placeholder="없으면 비우기"></label>
    <label>금리 (연 %)<input type="number" inputmode="decimal" step="0.1" min="0" id="sgRate" value="${sv.rate??5}"></label>
    <label>처음 넣은 달 <small>비우면 입대한 달</small><input type="month" id="sgFrom" value="${esc(sv.from||"")}"></label>
    <button type="button" class="ddok" id="sgSave">계산하기</button></div>
    <p class="ddnote">한 달 한도: 계좌당 ${man(lim.perAcct)}, 합계 ${man(lim.total)} (서로 다른 은행 2계좌, 5만원 단위)</p>`;
  // 입대일이 없으면 만기 금액은 못 구해요(전역하는 달을 몰라서). 넣은 납입액·한도 확인까지만 (2026-11)
  const monthly=(+sv.a1||0)+(+sv.a2||0);
  if(!s && !info) return `<div class="ddh"><b>장병내일준비적금</b>${monthly?`<span class="ddd sm">한 달 ${man(monthly)}</span>`:""}</div>
    <p class="ddsub">${monthly?"전역 때 받을 돈은 입대일을 넣으면 계산돼요.":"한 달 납입액을 넣어 주세요."}</p>${form}`;
  if(!s) return `<div class="ddh"><b>장병내일준비적금</b></div>
    <p class="ddsub">한 달 납입액을 넣으면 전역 때 받을 돈을 계산해요.</p>${form}`;
  // 머리줄은 "지금까지 모인 돈"(savingsNow). 넣은 달 수만큼 올라가요. 만기 금액은 아래 칸에 (2026-11)
  //   금액 모양은 "1,210만원"(manRound, service.js). man()은 "1210.3만원"처럼 소수점이 나와요
  // (2026-11 사용자 의견 "적금 넣었을 때 나오는 정보가 너무 없어") 한 화면에 이렇게 나눠 보여줘요:
  //   ① 칸 3개(남은 달·한 달 납입액·전역 때 받을 돈) ② 지금까지 모인 돈 ③ 전역할 때 받는 돈과 받는 날
  //   ④ 계좌·한도 ⑤ 직접 넣어야 하는 달(급여에서 안 빠지는 첫 달·전역하는 달) ⑥ 해마다 매칭 비율
  const now=savingsNow(s, today()), cur=iso(today()).slice(0,7);
  const ym=x=>`${x.slice(2,4)}년 ${+x.slice(5)}월`, sd=d=>`${String(d.getFullYear()).slice(2)}.${d.getMonth()+1}.${d.getDate()}`;
  const tile=(k,v)=>`<div><span>${k}</span><b>${v}</b></div>`;
  const left=Math.max(0, s.n-now.n);
  // ④ 계좌·한도 — 2계좌는 서로 다른 은행이어야 해요. 한도를 다 채웠는지만 알려줘요 (더 넣으라고 권하진 않아요)
  const lim2=savingsLimitAt(s.from);
  const accts=[+sv.a1||0, +sv.a2||0].map((v,i)=>v?`<div><span>${i?"두 번째":"첫 번째"} 계좌</span><span>한 달 ${won(v)}원</span></div>`:"").join("");
  // ⑤ 직접 넣는 달: 첫 달·전역하는 달은 급여에서 자동으로 안 빠져요(중앙공제 안 됨, 위 머리 주석)
  const manual=[{ym:s.from, t:"첫 달"}, ...(s.last===s.to && s.to!==s.from ? [{ym:s.to, t:"전역하는 달"}] : [])];
  // ⑥ 넣는 기간에 걸친 해마다 매칭 비율
  const years=[...new Set([...Array(s.n)].map((_,i)=>+ymAdd(s.from,i).slice(0,4)))];
  const mrate=y=>{ const r=savingsMatchAt(y); return !r ? "계산 안 함" : r.base!=="principal" ? `원리금의 ${Math.round(r.rate*100)}%` : `원금의 ${Math.round(r.rate*100)}%${r.confirmed?"":" (확인 전)"}`; };
  return `<div class="ddh"><b>장병내일준비적금</b><span class="ddd sm">${now.n?manRound(now.total):"0원"}</span></div>
    <p class="ddsub">${now.n}/${s.n}달 넣음</p>
    <div class="bar ddbar"><i style="width:${s.n?now.n/s.n*100:0}%"></i></div>
    <div class="ddtiles sgtiles">${tile("남은 달", `${left}달`)}${tile("한 달에", man(s.monthly))}${tile("전역 때 받을 돈", manRound(s.total))}</div>
    <h3 class="rsh">지금까지 모인 돈</h3>
    <div class="ddlist">
      <div><span>넣은 돈 (${man(s.monthly)} × ${now.n}달)</span><span>${won(now.principal)}원</span></div>
      <div><span>은행 이자 (연 ${+(sv.rate??5)}%, 비과세)</span><span>${won(now.interest)}원</span></div>
      <div><span>매칭지원금</span><span>${won(now.match)}원</span></div>
      <div><b>합계</b><b>${won(now.total)}원</b></div>
    </div>
    <h3 class="rsh">전역할 때 받는 돈 (${ym(s.from)}~${ym(s.last)}, ${s.n}달)</h3>
    <div class="ddlist">
      <div><span>넣은 돈</span><span>${won(s.principal)}원</span></div>
      <div><span>은행 이자</span><span>${won(s.interest)}원</span></div>
      <div><span>매칭지원금</span><span>${won(s.match)}원</span></div>
      <div><b>합계</b><b>${won(s.total)}원</b></div>
      <div class="past"><span>원금·이자 받는 날</span><span>${sd(s.payDay)} 해지한 뒤</span></div>
      <div class="past"><span>매칭지원금 들어오는 날</span><span>${sd(s.matchDay)}쯤</span></div>
    </div>
    <h3 class="rsh">계좌</h3>
    <div class="ddlist">${accts}
      <div class="past"><span>한 달 한도</span><span>계좌당 ${man(lim2.perAcct)} · 합계 ${man(lim2.total)}${s.monthly>=lim2.total?" (다 채움)":""}</span></div>
    </div>
    <h3 class="rsh">직접 넣어야 하는 달</h3>
    <div class="ddlist">${manual.map(m=>`<div class="${m.ym<cur?"past":""}"><span>${m.t} (${ym(m.ym)})</span><span>${m.ym<cur?"지남":m.ym===cur?"이번 달":"앞으로"}</span></div>`).join("")}</div>
    <p class="ddnote">급여에서 자동으로 안 빠지는 달이에요</p>
    <h3 class="rsh">해마다 매칭 비율</h3>
    <div class="ddlist">${years.map(y=>`<div><span>${y}년에 넣은 돈</span><span>${mrate(y)}</span></div>`).join("")}</div>
    ${s.warn.length?warnTag("입력 확인", s.warn.map(esc).join("<br>")):""}${s.check.length?warnTag("확인 필요", s.check.map(esc).join("<br>")):""}
    <details class="fold" data-key="sg-form"><summary>납입액·금리 고치기</summary>${form}</details>
    <p class="ddnote">출처: ${SAVINGS_SRC}</p>`;
}
// 칸마다 바로 저장하면 화면이 다시 그려져서 다음 칸을 누르기 어려워요 → "계산하기" 버튼으로 한 번에 저장해요
function bindSavings(){
  const b=$("sgSave"); if(!b) return;
  const num=v=>Math.max(0, +v||0);
  b.onclick=()=>{
    S.savings={...savingsState(), a1:num($("sgA1").value), a2:num($("sgA2").value),
      rate:$("sgRate").value===""?5:num($("sgRate").value), from:$("sgFrom").value};
    svcChanged();
  };
}

// ---------- 달력 ----------
function savingsEvents(ym){
  const s=savingsInfo(today()); if(!s) return [];
  const out=[];
  // 직접 넣어야 하는 달: 그 달 1일에 표시 (언제까지 넣으면 되는지는 은행마다 달라서 "이번 달 안에"라고만 써요)
  if(s.from===ym) out.push({day:ym+"-01", icon:"💰", text:"적금 첫 달이에요. 이번 달 납입액은 직접 넣어 주세요"});
  // 전역하는 달에도 넣어야 할 때만 (마지막 납입 달 = 전역하는 달)
  if(s.last===ym && s.to===ym && s.from!==ym) out.push({day:ym+"-01", icon:"💰", text:"전역하는 달이에요. 적금은 전역일 전까지 직접 넣어 주세요"});
  if(iso(s.matchDay).startsWith(ym)) out.push({day:iso(s.matchDay), icon:"💰", text:`적금 매칭지원금 입금 예정 약 ${man(s.match)}`});
  return out;
}
