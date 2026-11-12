/* =====================================================================
 * 맞후임 — 지난달 실적 관리 (rollover.js)
 * ---------------------------------------------------------------------
 * 카드 혜택은 대부분 "지난달 실적"으로 정해져서, 이 숫자가 정확해야 추천이 맞아요.
 * 그런데 사용자가 모든 결제를 앱에 기록하지는 않으니, 앱 기록 합계는 "추정값"일 뿐이에요.
 *
 * 그래서 이렇게 해요.
 *   1. 새 달이 되면 지난달 앱 기록으로 값을 미리 채워요 (추정, lastSrc="record").
 *   2. 첫 화면 맨 위에 "카드사 앱에서 확인해 넣어 주세요" 카드를 띄워요.
 *   3. 사용자가 고치거나 "확인했어요"를 누르면 확정.
 *      - 숫자를 직접 고쳐 넣은 카드: lastSrc="user" (카드사 앱에서 본 값)
 *      - 미리 채운 기록 합계를 그대로 두고 "확인했어요"만 누른 카드: lastSrc="accepted"
 *        화면에서는 "확인됨"으로 똑같이 다루지만, 실제 실적과 비교한 게 아닐 수 있어요.
 *        그래서 "기록을 믿을 수 있나"(score.js recordCoverage)를 따질 때는 "user"만 인정해요.
 *        (그대로 확인한 값은 기록 합계와 똑같아서, 기록이 빠져 있어도 "기록 100%"로 보이거든요)
 *   4. 확정 전에는 이번 달 현황과 추천 결과에 "추정값"이라고 계속 알려줘요.
 *
 * 지난달 실적을 고치는 곳은 세 군데이고, 모두 setLast()를 거쳐요.
 *   - 새 달 확인 카드 (이 파일)   - 이번 달 현황의 "고치기" (ui.js)   - 설정 (book.js)
 * ===================================================================== */

// ---------- 지난달 실적 값과 출처 ----------
function lastSrc(card){ return (S.lastSrc||{})[card]; }
// "rough": 처음 화면에서 "지난달 대략 20~30만원"처럼 구간으로 고른 값 (onboard.js OB_SPEND).
//   "입력 전" 안내를 다시 띄우지 않게 확인한 값처럼 다루지만, 기록 믿음 판단(score.js)엔 "user"만 써요.
function lastConfirmed(card){ const s=lastSrc(card); return s==="user" || s==="accepted" || s==="rough"; }
// 화면에 보여줄 출처 이름
function lastBadge(card){
  const s=lastSrc(card);
  return (s==="user" || s==="accepted") ? "확인됨" : s==="rough" ? "대략" : s==="record" ? "앱 기록 추정" : s==="kept" ? "지난 값 유지" : "입력 전";
}
// 지난달 실적 바꾸기. 바꾼 값은 이번 달 기록(lastByMonth)에도 같이 남겨요.
function setLast(card, value, src="user"){
  S.last[card]=Math.max(0, Math.round(+value||0));
  S.lastSrc=S.lastSrc||{}; S.lastSrc[card]=src;
  S.lastByMonth=S.lastByMonth||{};
  if(S.perfMonth) S.lastByMonth[S.perfMonth]={...S.last};
}

function ymOf(d){ return iso(d).slice(0,7); }
function prevYm(m){ const [y,mo]=m.split("-").map(Number); return ymOf(new Date(y, mo-2, 15)); }
function monthRecords(card, m){ return S.usage.filter(u=>u.card===card && u.date.startsWith(m) && u.counts!==false); }

// 앱을 열 때마다 확인. 새 달이면 넘기고 true
function checkRollover(){
  const cur=ymOf(today());
  if(!S.perfMonth){ S.perfMonth=cur; return false; }      // 처음 쓰거나 이 기능이 생기기 전 사용자: 지금 값 그대로
  if(S.perfMonth>=cur) return false;
  const prev=prevYm(cur);
  S.lastByMonth = S.lastByMonth || {};
  S.lastByMonth[S.perfMonth] = {...S.last};                 // 지난 기간에 쓰던 값은 보관 (지난 기록 다시 계산할 때 사용)
  const next={...S.last}, detail={};
  for(const c of CARDS){
    const recs=monthRecords(c.name, prev);
    const rec=recs.reduce((t,u)=>t+u.amount,0);
    const base = S.baseMonth===prev ? (S.base[c.name]||0) : 0;
    S.lastSrc=S.lastSrc||{};
    if(recs.length || base){ next[c.name]=rec+base; detail[c.name]={n:recs.length, rec, base}; S.lastSrc[c.name]="record"; }
    // 기록이 없으면 0으로 만들지 않고 지난 값 유지.
    //   단, 한 번도 넣은 적 없는 카드(입력 전)는 "지난 값 유지"로 바꾸지 않아요. 바꾸면 처음 화면에서 "모르겠어요"를 누른 사람도
    //   👋 시작하기의 "지난달 카드 사용액 넣기"가 저절로 ✓가 되고 카드에 "입력 전" 대신 "실적 부족"이 떴어요 (2026-11 1년 써 보기 테스트)
    else { detail[c.name]={n:0, rec:0, base:0, kept:true}; if(S.lastSrc[c.name]) S.lastSrc[c.name]="kept"; }
  }
  S.last=next; S.lastByMonth[cur]={...next};
  S.base=Object.fromEntries(CARDS.map(c=>[c.name,0])); S.baseMonth=cur;
  S.rollover={month:cur, from:prev, detail, confirmed:false};
  S.perfMonth=cur;
  return true;
}

let rolloverLater=false;   // "나중에"를 누르면 이번에 연 동안만 숨기기
function renderRollover(){
  const box=$("rollover"), r=S.rollover;
  if(!r || r.confirmed || r.month!==ymOf(today()) || rolloverLater){ box.hidden=true; return; }
  const mo=+r.month.slice(5), pmo=+r.from.slice(5);
  const rows=myCards().map(c=>{
    const d=r.detail[c.name]||{n:0,kept:true};
    const note = d.kept ? `<small class="warn">${pmo}월 기록 없음 · 지난 값 유지</small>`
      : `<small>${pmo}월 기록 ${d.n}건${d.base?` + 기록 전 사용액 ${won(d.base)}원`:""}</small>`;
    return `<label>${esc(c.short)}<input type="number" inputmode="numeric" min="0" step="1000" data-roll="${esc(c.name)}" value="${S.last[c.name]||0}">${note}</label>`;
  }).join("");
  box.innerHTML=`<b>${mo}월이 됐어요. ${pmo}월 실적을 확인해 주세요</b>
    ${/* 설명은 한 줄만 (2026-11 사용 후기 4, "설명 문구는 최소로"). 예전엔 "앱에 기록한 결제로 미리 채워 뒀지만, 기록하지 않은 결제가
         있으면 실제보다 작아요"까지 세 문장이었어요. 카드마다 "○월 기록 n건"·"기록 없음 · 지난 값 유지"가 이미 보여서 뺐어요 */""}
    <p>이번 달 혜택은 <b>${pmo}월 실적</b>으로 정해져요. 카드사 앱 숫자로 확인해 주세요.</p>
    <div class="rgrid">${rows}</div>
    <div class="svbtns rbtns"><button type="button" class="ddok" id="roll-ok">확인했어요</button><button type="button" class="ddx" id="roll-later">나중에</button></div>`;
  // 버튼 줄은 예전 class "ib"였는데, 그 이름을 칸 아이콘 배지(util.js ico)가 쓰게 되면서 버튼이 32px 네모에 갇히고
  //   "나중에"가 안 보였어요 (2026-11 통일성 점검). 이제 다른 칸과 같은 svbtns + 주 버튼·보조 버튼
  box.hidden=false;
  box.querySelectorAll("[data-roll]").forEach(i=>i.onchange=()=>{ setLast(i.dataset.roll, i.value, "user"); changed(); });
  // "확인했어요": 보이는 숫자를 모두 확정. 직접 고친 카드는 "user", 미리 채운 값 그대로면 "accepted" (맨 위 설명 3번)
  $("roll-ok").onclick=()=>{
    box.querySelectorAll("[data-roll]").forEach(i=>{ const c=i.dataset.roll;
      const same = lastSrc(c)!=="user" && Math.round(+i.value||0)===(S.last[c]||0);
      setLast(c, i.value, same ? "accepted" : "user"); });
    r.confirmed=true; changed(); hint(`${mo}월 실적을 확정했어요.`);
  };
  $("roll-later").onclick=()=>{ rolloverLater=true; renderRollover(); };
}

// ---------- 지난달 실적 빠르게 넣기 (2026-11) ----------
// 왜? 처음 쓰는 사람은 지난달 실적이 0원이라, 실적 조건이 걸린 혜택(대부분)이 다 0원으로 나와요.
//   그러면 첫날부터 "0원 아껴요"만 보여서 앱을 믿지 못해요. 그래서 처음 화면과 카드 추천 탭에서
//   카드마다 "실적 구간 버튼"(안 썼어요 / 8만원 이상 / 25만원 이상 …)으로 한 번에 넣게 했어요.
//   버튼 금액은 카드 혜택 데이터의 실적 조건(perfThresholds, alerts.js)에서 가져와요 (지어낸 숫자 없음).
//   정확한 금액은 카드사 앱 "지난달 이용금액"을 보고 칸에 직접 넣어도 돼요.

// 지난달 실적이 v원이면 이 카드에서 받을 수 있는 혜택 줄 수 (calc.js checkPerf와 같은 규칙)
//   실적 조건이 없는 혜택 + "N만원 이상"을 넘는 혜택 (+ 급여이체로 실적이 면제되는 혜택)
//   "확인 필요"처럼 읽을 수 없는 조건은 세지 않아요
function perfAvail(card, v){
  return DATA.benefits.filter(b=>{
    if(b.card!==card) return false;
    const perf=String(b.perf||"없음");
    if(perf==="없음") return true;
    if(perf.includes("현역병") || perf.includes("급여이체")) return checkPerf(b, today())[0];
    const m=perf.match(/^(\d+)만원 이상/); if(!m) return false;
    if(b.perf_below && v>=b.perf_below) return false;               // 더 높은 구간 혜택으로 바뀌는 줄
    return v>=+m[1]*10000 || !!(b.perf_sal_free && salaryAt(b));
  });
}
function perfUnlocked(card, v){ return perfAvail(card, v).length; }

// ---------- 실적 구간별로 받는 혜택 (2026-11) ----------
// "실적을 채우면 무슨 혜택을 받을 수 있는지"를 구간마다 보여줘요 (내 카드 상자, 처음 화면 실적 버튼).
//   구간 = 0원 + 카드 혜택 데이터의 실적 조건 금액들(perfThresholds). 지어낸 금액은 없어요.
//   돌려주는 값: [{from, to, pool:그 구간 통합한도(원)|null, added:[혜택], removed:[혜택], all:[혜택]}]
//     added   : 바로 아래 구간보다 새로 생기는 혜택
//     removed : 위 구간 혜택으로 바뀌어서 빠지는 줄 (perf_below, 예: IBK 25만원 이상이면 All in One으로)
//   "소비를 부추기지 않아요": 화면에는 "○원 더 쓰세요"가 아니라 "이 구간이면 이런 혜택"으로만 보여줘요
function perfTiers(card){
  const c=CARDS.find(x=>x.name===card); if(!c) return [];
  const steps=[0, ...perfThresholds(card)];
  let prev=[];
  return steps.map((from,i)=>{
    const all=perfAvail(card, from), ids=new Set(all.map(b=>b.id)), pids=new Set(prev.map(b=>b.id));
    const t={from, to:steps[i+1]??null, pool: c.pool ? poolLimit(c.pool, from) : null,
      added:all.filter(b=>!pids.has(b.id)), removed:prev.filter(b=>!ids.has(b.id)), all};
    prev=all; return t;
  });
}
// 그 금액이 들어가는 구간 번호 (tiers 배열에서)
function perfTierAt(tiers, v){ let k=0; tiers.forEach((t,i)=>{ if(v>=t.from) k=i; }); return k; }
// 혜택 줄 짧게: "편의점 20%", "영화 6,000원" — 같은 분류는 하나로 묶고 큰 값을 보여줘요
function perfBenefitWords(list, max=6){
  // 분류별로 할인율을 모아서 "PX 20~50%"처럼 범위로 (가장 큰 값만 쓰면 평소에도 50%인 줄 알아요)
  const by=new Map();
  list.forEach(b=>{ const k=b.cat||"기타"; if(!by.has(k)) by.set(k,{rates:[],fixed:[]});
    if(b.rate) by.get(k).rates.push(b.rate); else if(b.fixed) by.get(k).fixed.push(b.fixed); });
  const w=[...by.entries()].map(([k,x])=>{
    if(x.rates.length){ const lo=Math.min(...x.rates), hi=Math.max(...x.rates); return `${k} ${lo===hi?pct(hi):pct(lo).replace("%","")+"~"+pct(hi)}`; }
    if(x.fixed.length) return `${k} ${won(Math.max(...x.fixed))}원`;
    return k;
  });
  return w.length>max ? `${w.slice(0,max).join(" · ")} 외 ${w.length-max}개` : w.join(" · ");
}
// 구간 표 (내 카드 상자 안). last: 지난달 실적(이번 달에 받는 구간), spend: 이번 달 실적(다음 달 구간, 기록 기준 추정)
function perfTiersHtml(card, last, spend){
  const T=perfTiers(card); if(T.length<2) return "";
  const now=perfTierAt(T, last), next=spend!=null ? perfTierAt(T, spend) : null;
  return `<details class="fold ptiers" data-key="pt-${esc(card)}"><summary>실적 구간별 혜택 보기</summary>
    <ol class="ptl">${T.map((t,i)=>`<li class="${i===now?"now":""}">
      <div class="pth"><b>${t.from?`${man(t.from)} 이상`:"실적 없이"}</b>
        ${i===now?`<span class="ptag">이번 달</span>`:""}${next!=null && i===next && i!==now?`<span class="ptag nx">다음 달 예상</span>`:""}
        ${t.pool>0 && (i===0 || t.pool!==T[i-1].pool) ? `<small>혜택 한도 월 ${won(t.pool)}원</small>`:""}</div>
      ${t.added.length?`<p>${i?"＋ ":""}${esc(perfBenefitWords(t.added, 30))}</p>`:""}
      ${t.removed.length?`<p class="ptr">→ 아래 구간의 ${esc(perfBenefitWords(t.removed,3))}는 더 큰 혜택으로 바뀌어요</p>`:""}
      ${!t.added.length && !t.removed.length && i?`<p class="ptr">${t.pool>0 && t.pool!==T[i-1].pool?"혜택 한도만 커져요":"같은 혜택"}</p>`:""}
    </li>`).join("")}</ol>
</details>`;
}
// 카드별 입력 칸 + 구간 버튼. names: 카드 이름 목록
function perfPickHtml(names){
  return `<div class="ppks">${names.map(n=>{
    const c=CARDS.find(x=>x.name===n); if(!c) return "";
    const v=S.lastSrc && S.lastSrc[n] ? (S.last[n]||0) : "";
    const steps=[0, ...perfThresholds(n)];
    return `<div class="ppk" data-ppk="${esc(n)}">
      <div class="ppkh"><b>${esc(c.short)}</b><small class="ppkn"></small></div>
      <div class="chips ppkc">${steps.map(t=>`<button type="button" data-ppv="${t}">${t?`${man(t)} 이상`:"거의 안 썼어요"}</button>`).join("")}</div>
      <p class="ppkw"></p>
      <label class="ppki">직접 넣기 (원)<input type="number" inputmode="numeric" min="0" step="1000" data-last="${esc(n)}" value="${v}" placeholder="카드사 앱의 지난달 이용금액"></label>
    </div>`; }).join("")}</div>`;
}
// 버튼·칸 연결: 버튼을 누르면 칸에 그 금액이 들어가고, "혜택 ○개 받아요"가 바로 바뀌어요 (저장은 부르는 쪽에서)
function bindPerfPick(root){
  root.querySelectorAll(".ppk").forEach(box=>{
    const n=box.dataset.ppk, inp=box.querySelector("input"), out=box.querySelector(".ppkn"), words=box.querySelector(".ppkw");
    const upd=()=>{
      const v=inp.value===""?null:+inp.value;
      box.querySelectorAll("[data-ppv]").forEach(b=>{
        // 칸 금액이 들어가는 가장 높은 구간 버튼에 표시
        const t=+b.dataset.ppv, steps=[...box.querySelectorAll("[data-ppv]")].map(x=>+x.dataset.ppv);
        b.classList.toggle("on", v!=null && t===Math.max(...steps.filter(s=>s<=v)));
      });
      out.textContent = v==null ? "" : `이 실적이면 혜택 ${perfUnlocked(n, v)}개 받아요`;
      // 이 구간에서 새로 생기는 혜택 (실적 없이 받는 것 말고)
      const T=perfTiers(n), k=v==null?0:perfTierAt(T, v);
      const gained=v==null||!k ? [] : T.slice(1,k+1).flatMap(t=>t.added).filter(b=>perfAvail(n, v).includes(b));
      if(words) words.textContent = gained.length ? `실적으로 열리는 혜택: ${perfBenefitWords(gained,5)}` : v!=null && T.length>1 ? `실적 없이 받는 혜택만 (${perfBenefitWords(T[0].all,3)})` : "";
    };
    box.querySelectorAll("[data-ppv]").forEach(b=>b.onclick=()=>{ inp.value=b.dataset.ppv; upd(); });
    inp.addEventListener("input", upd); upd();
  });
}
// 카드 추천 탭: 지난달 실적을 아직 안 넣은 카드가 있으면 "실적 넣기" 상자 (#perfask)
//   "나중에"를 누르면 오늘은 안 보여요 (S.perfAskLater = 오늘 날짜)
// 실적 넣기 전에도 바로 받는 혜택 = PX (2026-11 사용 후기 2, 사용자 의견 "군인 대상 앱이니까 PX 할인은 실적이 필요 없잖아, 먼저 보여주자")
//   지난달 사용액을 "모르겠어요"로 넘긴 사람은 편의점·스벅·CGV… 거의 다 "혜택 없음"만 봐서 첫날 앱을 지울 수 있어요.
//   나라사랑카드 4장의 PX 혜택은 모두 지난달 실적을 안 봐요(하나·신한 "없음", KB·IBK "현역병"만). 그래서 실적 넣기 상자
//   맨 위에 "PX 2만원이면 ○○ ○원"을 실제 계산(recommend)으로 한 줄 보여주고, 누르면 그 결과로 가요.
//   - 숫자는 지어내지 않고 지금 내 카드·한도·오늘 날짜로 계산한 값이에요 (오늘 PX 한도를 다 썼으면 0원이라 줄을 안 그려요)
//   - <button>이 아니라 role="button"인 div예요: button 글자는 "사용자가 하는 말"이라 말투가 반대로 바뀌어서요 (tone.js TONE_USER)
const PX_NOW_Q = "PX 2만원";
function pxNowHtml(){
  if(typeof recommend!=="function") return "";
  const r=recommend(PX_NOW_Q), w=r && r.rank && r.rank[0];
  if(!w || !(r.top>0)) return "";
  return `<div class="pxnow" role="button" tabindex="0" data-pxnow><span>PX 할인은 지난달 실적 없이 받아요</span><b>PX 2만원이면 ${esc(w.card.short)} ${won(r.top)}원 ›</b></div>`;
}
function renderPerfAsk(){
  const box=$("perfask"); if(!box) return;
  const need=myCards().filter(c=>lastBadge(c.name)==="입력 전").map(c=>c.name);
  if(!need.length || S.perfAskLater===iso(today())){ box.hidden=true; return; }
  box.hidden=false;
  // 모양은 "결제 알림 n건 [확인 ›]"(sms.js renderNotiInbox)과 같게: 제목 + 굵은 개수, 오른쪽 알약은 할 일("넣기 ›", 2026-11 사용자 의견 "버튼 형식 통일").
  //   열면(화면 전체 창) 알약은 숨겨요 — 창 머리줄에 "넣기"가 남으면 어색해서
  // 접힌 한 줄로 시작해요 (카드 추천 탭이 스크롤 없이 한 화면에 들어오게). 누르면 구간 버튼이 펼쳐져요
  const open=box.querySelector("details")?.open || false;
  box.innerHTML=pxNowHtml()+`<details class="svfold paf"${open?" open":""}><summary class="ddh"><b>지난달 실적 입력 전 <em class="pacnt">${need.length}장</em></b><span class="ddd sm">넣기</span></summary>
    <p class="bs">넣기 전엔 실적 조건이 있는 혜택이 0원으로 나와요.</p>
    ${perfPickHtml(need)}
    <div class="svbtns"><button type="button" class="ddok" id="paSave">저장</button><button type="button" class="ddx" id="paLater">오늘은 그만 보기</button></div></details>`;
  bindPerfPick(box);
  const px=box.querySelector("[data-pxnow]");
  if(px){ const go=()=>{ $("q").value=PX_NOW_Q; syncClr(); hint(""); run(PX_NOW_Q,false); };
    px.onclick=go; px.onkeydown=e=>{ if(e.key==="Enter"||e.key===" "){ e.preventDefault(); go(); } }; }
  $("paSave").onclick=()=>{
    box.querySelectorAll("[data-last]").forEach(i=>{ if(i.value!=="") setLast(i.dataset.last, i.value, "user"); });
    changed();
  };
  $("paLater").onclick=()=>{ S.perfAskLater=iso(today()); save(); renderPerfAsk(); };
}
