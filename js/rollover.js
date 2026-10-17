// 어떤 카드 낼까 — 매달 실적 자동 넘기기
// 새 달이 되면 지난달 기록 합계로 "지난달 실적"을 자동으로 채우고, 사용자는 확인만 해요.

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
    if(recs.length || base){ next[c.name]=rec+base; detail[c.name]={n:recs.length, rec, base}; }
    else detail[c.name]={n:0, rec:0, base:0, kept:true};      // 기록이 없으면 0으로 만들지 않고 지난 값 유지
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
  box.innerHTML=`<b>📅 ${mo}월이 됐어요</b>
    <p>${pmo}월 기록으로 이번 달 실적을 넣었어요. 이 숫자로 이번 달 혜택과 통합한도가 정해져요. 카드사 앱의 ${pmo}월 이용금액과 다르면 고쳐 주세요.</p>
    <div class="rgrid">${rows}</div>
    <div class="ib"><button type="button" id="roll-ok">확인했어요</button><button type="button" class="ghost" id="roll-later">나중에</button></div>`;
  box.hidden=false;
  box.querySelectorAll("[data-roll]").forEach(i=>i.onchange=()=>{
    S.last[i.dataset.roll]=Math.max(0, Math.round(+i.value||0));
    S.lastByMonth[r.month]={...S.last}; changed();
  });
  $("roll-ok").onclick=()=>{ r.confirmed=true; save(); renderRollover(); hint(`${mo}월 실적을 확정했어요.`); };
  $("roll-later").onclick=()=>{ rolloverLater=true; renderRollover(); };
}
