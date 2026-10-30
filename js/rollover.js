/* =====================================================================
 * 어떤 카드 낼까 — 지난달 실적 관리 (rollover.js)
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
function lastConfirmed(card){ const s=lastSrc(card); return s==="user" || s==="accepted"; }
// 화면에 보여줄 출처 이름
function lastBadge(card){
  const s=lastSrc(card);
  return (s==="user" || s==="accepted") ? "확인됨" : s==="record" ? "앱 기록 추정" : s==="kept" ? "지난 값 유지" : "입력 전";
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
    else { detail[c.name]={n:0, rec:0, base:0, kept:true}; S.lastSrc[c.name]="kept"; }   // 기록이 없으면 0으로 만들지 않고 지난 값 유지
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
  box.innerHTML=`<b>📅 ${mo}월이 됐어요. ${pmo}월 실적을 확인해 주세요</b>
    <p>이번 달 혜택과 통합한도는 <b>${pmo}월 실적</b>으로 정해져요. 카드사 앱에서 ${pmo}월 이용금액(실적)을 보고 넣어 주세요. 앱에 기록한 결제로 미리 채워 뒀지만, 기록하지 않은 결제가 있으면 실제보다 작아요.</p>
    <div class="rgrid">${rows}</div>
    <div class="ib"><button type="button" id="roll-ok">확인했어요</button><button type="button" class="ghost" id="roll-later">나중에</button></div>`;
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
