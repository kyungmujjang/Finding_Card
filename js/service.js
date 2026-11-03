/* =====================================================================
 * 어떤 카드 낼까 — 군 복무 D-day (service.js)
 * ---------------------------------------------------------------------
 * 입대일과 군 종류를 넣으면 전역일(사회복무요원은 소집해제일), 복무한 비율,
 * 다음 진급 예정일을 보여줘요. 군 장병 전용 앱이 되면서 처음 넣은 "군 생활" 기능이에요.
 *
 *   - svcInfo(d)       : 오늘(d) 기준 전역일·남은 날·진급 일정 계산 (화면 없이 숫자만)
 *   - renderService()  : 카드 추천 탭 맨 위의 D-day 상자 (#dday)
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
 *   - 진급 예정일: 흔히 쓰는 계산법으로 넣었어요 (입대한 달을 1개월째로 세서
 *     이병 2개월 → 일병 6개월 → 상병 6개월 → 병장, 진급은 그달 1일).
 *     ※ 군마다·진급 심사(누락·조기 진급)에 따라 달라질 수 있어서 화면에 "예정"이라고만 쓰고,
 *       설정에서 실제 진급일로 고칠 수 있어요. 공식 규정과 맞는지 확인이 필요해요.
 * ===================================================================== */

// 군 종류별 복무 개월 수. ranks:false 는 계급 진급이 없는 경우(사회복무요원)
const SVC_BRANCHES = [
  {id:"army",    label:"육군",        months:18, ranks:true,  end:"전역"},
  {id:"marine",  label:"해병대",      months:18, ranks:true,  end:"전역"},
  {id:"navy",    label:"해군",        months:20, ranks:true,  end:"전역"},
  {id:"air",     label:"공군",        months:21, ranks:true,  end:"전역"},
  {id:"social",  label:"사회복무요원", months:21, ranks:false, end:"소집해제"},
];
// 진급: [계급, 앞 계급에서 보내는 개월 수]. 이병은 입대한 달부터 2개월 → 3번째 달 1일에 일병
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
function svcBranch(){ return SVC_BRANCHES.find(b=>b.id===svcState().branch) || SVC_BRANCHES[0]; }

// ---------- 계산 ----------
// 돌려주는 값: null(입대일 없음) 또는
//   {start, end, br, total, served, left, pct, rank, next:{rank,date,left}|null, promos:[{rank,date,fixed}], done, before}
// opt.calcEnd: 직접 고친 전역일을 무시하고 규칙대로만 계산 (설정 화면 안내용)
function svcInfo(d, opt){
  const sv=svcState();
  if(!sv.start || !/^\d{4}-\d{2}-\d{2}$/.test(sv.start)) return null;
  const br=svcBranch(), start=svcDate(sv.start);
  const calcEnd=svcEndOf(start, br.months);
  const end = sv.end && !(opt&&opt.calcEnd) ? svcDate(sv.end) : calcEnd;
  // 진급 예정일: 입대한 달 1일에서 개월 수를 더해 가요. 직접 고친 날이 있으면 그 날부터 다시 세요.
  const promos=[];
  if(br.ranks){
    let at=new Date(start.getFullYear(), start.getMonth(), 1, 12);
    for(const [rank,months] of SVC_RANKS){
      at=addMonths(at, months);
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

// 그날의 계급 (월급 계산용, pay.js). 입대 전이면 null
function svcRankAt(info, d){
  if(d<info.start) return null;
  if(!info.br.ranks) return info.br.label;
  const passed=info.promos.filter(p=>p.date<=d);
  return passed.length ? passed[passed.length-1].rank : "이병";
}

// 군 생활 기능(월급·적금·휴가·전역 준비·퀘스트)에서 값을 바꾼 뒤 부르는 공통 함수.
// 카드 혜택 계산과 상관없어서 changed()(모든 기록 다시 계산) 대신 저장 + 관련 화면만 다시 그려요.
function svcChanged(){
  save(); renderService(); renderSvcTab();
  // 가계부 탭이 보이면 통째로(예산까지) 다시, 아니면 돈 관련 칸만
  if(typeof renderBook==="function" && !$("tab-book").hidden) renderBook(); else renderMoneyParts();
}

// 입대일 넣는 칸 (카드 추천 탭 상자와 군 생활 탭에서 같이 써요. p: id 앞에 붙일 글자)
function svcFormHtml(p){
  return `<div class="ddform">
    <label>입대일<input type="date" id="${p}Start"></label>
    <label>군 종류<select id="${p}Branch">${SVC_BRANCHES.map(b=>`<option value="${b.id}" ${svcBranch().id===b.id?"selected":""}>${b.label}</option>`).join("")}</select></label>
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
  const nextLine = info.next
    ? `다음 진급: <b>${info.next.rank}</b> ${info.next.date.getMonth()+1}월 ${info.next.date.getDate()}일 예정 (${svcD(info.next.left)})`
    : info.br.ranks ? "남은 진급이 없어요. 이제 전역만 남았어요." : "";
  return `<div class="ddh"><b>🎖️ ${endWord}까지</b><span class="ddd">${svcD(info.left)}</span></div>
    <div class="bar ddbar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${info.pct.toFixed(1)}" aria-label="복무한 비율"><i style="width:${info.pct.toFixed(1)}%"></i></div>
    <p class="ddsub">${info.before?`입대까지 ${svcD(svcDays(today(),info.start))}`:`${esc(info.rank)} · 복무 ${info.pct.toFixed(1)}% (${won(info.served)}/${won(info.total)}일)`} · ${endWord} ${svcMd(info.end)}</p>
    ${nextLine?`<p class="ddsub">${nextLine}</p>`:""}`;
}

// ---------- 카드 추천 탭 맨 위 상자 (짧게) ----------
// 자세한 내용(진급 일정·휴가·퀘스트·전역 준비)은 "군 생활" 탭에 있어요. 여기선 D-day와 바로 가기만.
// 2026-11: 카드 추천 탭이 스크롤 없이 한 화면에 들어오게, 상자를 3줄(제목·막대·한 줄 요약)로 줄이고
//   상자 전체를 누르면 군 생활 탭으로 가게 했어요 (따로 있던 "보기 →" 링크 줄을 없앴어요)
function renderService(){
  const box=$("dday"); if(!box) return;
  const sv=svcState();
  if(sv.hide){ box.hidden=true; return; }
  const info=svcInfo(today());
  box.hidden=false;
  box.classList.toggle("hero", !!info);   // 입대일이 있으면 진한 남색 카드로 (css .hero). 입력 칸일 땐 보통 상자
  if(!info){
    box.innerHTML=`<div class="ddh"><b>🎖️ 전역일 계산</b><button type="button" class="ddx" id="ddHide" aria-label="전역일 상자 숨기기">숨기기</button></div>
      <p class="ddsub">입대일을 넣으면 전역일·진급일·월급날·적금까지 알려드려요. 이 기기에만 저장돼요.</p>${svcFormHtml("dd")}`;
    bindSvcForm("dd"); $("ddHide").onclick=hideService;
    return;
  }
  if(info.done){
    box.innerHTML=`<div class="ddh"><b>🎉 ${info.br.end}을 축하해요!</b><span class="ddd">${svcD(info.left)}</span></div>
      <p class="ddsub">${svcMd(info.end)} ${info.br.end} · ${won(info.total)}일 동안 고생 많으셨어요.</p>
      <p class="ddsub"><button type="button" class="ddlink" id="ddGo">전역 준비 확인하기 →</button></p>`;
    $("ddGo").onclick=()=>{ showTab("svc"); window.scrollTo(0,0); };
  } else {
    const md=d=>`${d.getMonth()+1}/${d.getDate()}`;
    const line = info.before ? `입대까지 ${svcD(svcDays(today(),info.start))}`
      : `${esc(info.rank)} · ${info.pct.toFixed(1)}%${info.next?` · ${info.next.rank} 진급 ${md(info.next.date)}`:""}`;
    box.innerHTML=`<button type="button" class="ddmini" id="ddGo" aria-label="군 생활 탭 열기: ${info.br.end}까지 ${svcD(info.left)}">
      <span class="ddh"><b>🎖️ ${info.br.end}까지</b><span class="ddd">${svcD(info.left)}</span></span>
      <span class="bar ddbar"><i style="width:${info.pct.toFixed(1)}%"></i></span>
      <span class="ddsub">${line}<span class="ddgo" aria-hidden="true">군 생활 ›</span></span></button>`;
    $("ddGo").onclick=()=>{ showTab("svc"); window.scrollTo(0,0); };
  }
}
function hideService(){ S.service={...svcState(), hide:true}; save(); renderService(); renderSettings(); }

// ---------- 칸 나누기: 군 생활 탭 · 가계부 탭 · 할인업소 탭 (2026-11) ----------
// 예전엔 군 생활 탭 한 곳에 8칸이 다 있어서 너무 길었어요. 성격대로 나눴어요.
//   군 생활 탭 : D-day·진급 일정(항상 펼침) → 🗺️ 퀘스트 → 🏖️ 휴가 → ✅ 전역 준비   (복무 일정·할 일)
//   가계부 탭  : 💵 월급 → 💰 적금                                                 (돈 관련, 예산 바로 아래)
//   (📚 자기개발비 칸은 2026-11에 뺐어요. 퀘스트 "자기개발비 지원 받기"로 단계만 챙겨요)
//   할인업소 탭: 🏷️ 장병 할인업소 (discounts.js)                                   (외출·외박·휴가 때 갈 곳)
// 각 파일은 ○○Html()로 칸을 그리고 bind○○()로 버튼을 연결해요. 파일이 없으면(정답 테스트 등) 건너뛰어요.
const SVC_PARTS = [
  ["questHtml","bindQuest","quest"],       // 퀘스트 (quests.js): 챙기면 받을 수 있는 것
  ["leaveHtml","bindLeave","leave"],       // 휴가 (leave.js)
  ["checklistHtml","bindChecklist","ck"],  // 전역 준비 (checklist.js)
];
const MONEY_PARTS = [
  ["payHtml","bindPay","pay"],             // 월급 (pay.js) — 입대일이 있어야 계산돼요
  ["savingsHtml","bindSavings","save"],    // 적금 (savings.js) — 입대일이 있어야 계산돼요
];
const NEED_SVC = new Set(["pay","save"]);    // 입대일(svcInfo) 없이는 못 그리는 칸

// 칸 하나를 "접히는 상자"로: 맨 위 머리줄(<div class="ddh">…</div>, 제목 + 핵심 숫자)을 누르는 줄(summary)로 써요.
// 그래서 접혀 있어도 "🏖️ 휴가 D-18", "💰 장병내일준비적금 2,019만원"처럼 한 줄 요약이 보여요.
// 모든 칸의 Html()은 이 머리줄로 시작해요 (새 칸을 만들 때도 지켜 주세요).
function foldPart(html, key){
  const m=html.match(/^\s*<div class="ddh">([\s\S]*?)<\/div>/);
  if(!m) return `<section class="svsec">${html}</section>`;
  return `<details class="svsec svfold" data-key="sec-${key}"><summary class="ddh">${m[1]}</summary>${html.slice(m[0].length)}</details>`;
}
// 여러 칸을 box에 그리기. 다시 그려도 사용자가 펼쳐 둔 칸(data-key가 있는 details)은 펼친 채로, 접어 둔 칸은 접은 채로 둬요
//   (svFoldMemo: 탭을 오가도 기억하도록 앱이 켜져 있는 동안 펼침 상태를 모아 둬요. 저장은 안 해요)
const svFoldMemo={};
function renderParts(box, parts, head){
  box.querySelectorAll("details[data-key]").forEach(d=>{ svFoldMemo[d.dataset.key]=d.open; });
  const ok=parts.filter(([h])=>typeof window[h]==="function");
  box.innerHTML = (head||"") + ok.map(([h,,key])=>foldPart(window[h](), key)).join("");
  box.querySelectorAll("details[data-key]").forEach(d=>{ if(d.dataset.key in svFoldMemo) d.open=svFoldMemo[d.dataset.key]; });
  ok.forEach(([,b])=>{ if(typeof window[b]==="function") window[b](); });
}

// 군 생활 탭
function renderSvcTab(){
  const box=$("svc"); if(!box) return;
  const info=svcInfo(today());
  if(!info){
    box.innerHTML=`<section class="svsec"><div class="ddh"><b>🎖️ 입대일부터 넣어 주세요</b></div>
      <p class="ddsub">입대일과 군 종류를 넣으면 전역일·진급일, 휴가, 퀘스트, 전역 준비를 한곳에서 볼 수 있어요. 월급·적금은 가계부 탭에서 계산해요. 이 기기에만 저장돼요.</p>${svcFormHtml("sx")}</section>`;
    bindSvcForm("sx"); return;
  }
  const endWord=info.br.end;
  const head=`<section class="svsec hero">${svcHeadHtml(info)}
    ${info.promos.length?`<details class="fold ddmore" data-key="promo"><summary>진급 일정 보기</summary>
      <div class="ddlist">${[{rank:"이병 (입대)",date:info.start}, ...info.promos.map(p=>({...p, rank:p.rank+(p.fixed?" (직접 고침)":" 예정")})), {rank:endWord, date:info.end}]
        .map(p=>`<div class="${p.date<=today()?"past":""}"><span>${esc(p.rank)}</span><span>${svcMd(p.date)}</span></div>`).join("")}</div>
      <p class="ddnote">진급일은 흔히 쓰는 계산법으로 낸 예정일이에요. 진급 심사나 군마다 다를 수 있어서, 실제 날짜는 ⚙️ 설정 탭의 "군 복무"에서 고칠 수 있어요.</p></details>`:""}
    <p class="ddsub">💵 월급·💰 적금은 <button type="button" class="ddlink" id="svGoBook">가계부 탭</button>에 있어요.</p></section>`;
  renderParts(box, SVC_PARTS, head);
  $("svGoBook").onclick=()=>{ showTab("book"); const m=$("bk-money"); if(m) m.scrollIntoView({block:"start"}); };
}

// 가계부 탭의 돈 관련 칸 (book.js renderBook이 그릴 때마다 같이 불러요)
function renderMoneyParts(){
  const box=$("bk-money"); if(!box) return;
  const has=!!svcInfo(today());
  const parts=MONEY_PARTS.filter(([,,key])=>has || !NEED_SVC.has(key));
  const head = has ? "" : `<p class="ddsub">군 생활 탭에서 입대일을 넣으면 💵 월급·💰 적금도 여기서 계산해요.</p>`;
  renderParts(box, parts, head);
}

// 할인업소 탭 (discounts.js). 입대일이 없어도 볼 수 있어요
function renderDcTab(){
  const box=$("dc"); if(!box || typeof discountsHtml!=="function") return;
  box.innerHTML=discountsHtml();
  bindDiscounts();
}

// ---------- 가계부 달력에 넣을 날 ----------
// 돌려주는 값: [{day:"YYYY-MM-DD", icon, text}]
function serviceEvents(ym){
  const info=svcInfo(today()); if(!info) return [];
  const out=[];
  info.promos.forEach(p=>{ if(iso(p.date).startsWith(ym)) out.push({day:iso(p.date), icon:"🎖️", text:`${p.rank} 진급${p.fixed?"":" 예정"}`}); });
  if(iso(info.end).startsWith(ym)) out.push({day:iso(info.end), icon:"🎉", text:`${info.br.end}일`});
  // 다른 군 생활 파일의 날: 적금(💰 직접 넣는 달·매칭 입금), 월급날(💵), 휴가(🏖️)
  for(const f of ["savingsEvents","payEvents","leaveEvents"]) if(typeof window[f]==="function") out.push(...window[f](ym));
  return out;
}

// ---------- 설정 화면의 "군 복무" 칸 ----------
function svcSettingsHtml(){
  const sv=svcState(), br=svcBranch(), info=svcInfo(today());
  // 제목("🎖️ 군 복무")은 설정 탭의 칸 머리줄(book.js renderSettings)이 달아요
  return `<label>입대일<input type="date" id="svStart" value="${esc(sv.start||"")}"></label>
  <label>군 종류<select id="svBranch">${SVC_BRANCHES.map(b=>`<option value="${b.id}" ${br.id===b.id?"selected":""}>${b.label} (${b.months}개월)</option>`).join("")}</select></label>
  ${info?`<label class="full">${br.end}일 직접 고치기 <small class="muted">비우면 계산한 날: ${svcCalcEnd()}</small><input type="date" id="svEnd" value="${esc(sv.end||"")}"></label>
  ${br.ranks?SVC_RANKS.map(([r])=>`<label>${r} 진급일<input type="date" data-svpromo="${r}" value="${esc((sv.promo||{})[r]||"")}"></label>`).join(""):""}`:""}
  <label class="full chk"><span><input type="checkbox" id="svShow" ${sv.hide?"":"checked"}> 카드 추천 탭에 ${br.end}일 D-day 보이기</span></label>`;
}
// 직접 고친 전역일을 빼고 규칙대로 계산한 전역일 (설정 칸 안내용: "비우면 계산한 날: ○○")
function svcCalcEnd(){
  const info=svcInfo(today(), {calcEnd:true});
  return info ? svcMd(info.end) : "";
}
function bindSvcSettings(f){
  const upd=patch=>{ S.service={...svcState(), ...patch}; svcChanged(); renderSettings(); };
  if($("svStart")) $("svStart").onchange=e=>upd({start:e.target.value});
  if($("svBranch")) $("svBranch").onchange=e=>upd({branch:e.target.value, end:"", promo:{}});   // 군 종류를 바꾸면 직접 고친 날짜는 지워요
  if($("svEnd")) $("svEnd").onchange=e=>upd({end:e.target.value});
  f.querySelectorAll("[data-svpromo]").forEach(i=>i.onchange=()=>upd({promo:{...(svcState().promo||{}), [i.dataset.svpromo]:i.value}}));
  if($("svShow")) $("svShow").onchange=e=>upd({hide:!e.target.checked});
}
