/* =====================================================================
 * 맞후임 — 월급 (pay.js)
 * ---------------------------------------------------------------------
 * 그달 계급으로 봉급을 정하고, 적금(savings.js)을 빼면 한 달에 쓸 수 있는 돈이 얼마인지 보여줘요.
 * 버튼 하나로 그 금액을 가계부 "한 달 예산"으로 정할 수 있어요 (예산·하루 가용액은 book.js가 원래 계산해요).
 * 달력에는 매달 10일에 💵 월급날을 표시해요.
 *
 *   - payInfo(d)       : d가 있는 달의 계급·봉급·적금·남는 돈 (화면 없이 숫자만)
 *   - payHtml() / bindPay() : 가계부 탭의 월급 칸 (service.js renderMoneyParts)
 *   - payEvents(ym)    : 달력의 💵 월급날
 *
 * 저장: S.pay = { amounts:{이병:750000, …} }  사용자가 고친 계급별 봉급 (비어 있으면 아래 표)
 *
 * ⚠ 숫자 출처와 확인할 것
 *   - 봉급표(PAY_TABLE): 2025년 병 봉급 (이병 75만·일병 90만·상병 120만·병장 150만원)
 *     2026년도 같은 금액이에요 (2026-11 사용자 확인). 2027년 이후는 2026년 표를 쓰고 "확인 필요"를 띄워요.
 *     같은 계급 안에서도 호봉(복무 개월)에 따라 다를 수 있어서, 사용자가 실제 받은 금액으로 고칠 수 있어요.
 *   - 월급날: 매달 10일 (나라사랑카드의 "매월 10일 PX 할인"도 이 날에 맞춘 혜택이에요)
 *     주말·공휴일이면 날짜가 달라질 수 있어요. 입대·전역한 달은 금액도 달라질 수 있어요.
 *   - 사회복무요원은 계급이 없어서 표를 안 쓰고, 사용자가 금액을 직접 넣어요.
 *   새 금액을 확인하면 PAY_TABLE에 그해를 넣고 confirmed를 true로 바꿔요.
 * ===================================================================== */

// 2026년 봉급은 2025년과 같아요 (2026-11 사용자 확인) → 두 해 모두 confirmed:true
const PAY_TABLE = {
  2025: {confirmed:true, amounts:{이병:750000, 일병:900000, 상병:1200000, 병장:1500000}},
  2026: {confirmed:true, amounts:{이병:750000, 일병:900000, 상병:1200000, 병장:1500000}},
};
const PAY_DAY = 10;            // 매달 월급날
const PAY_RANKS = ["이병","일병","상병","병장"];

function payState(){ return S.pay || {}; }
// 그해 봉급표 (그해가 없으면 표에 있는 가장 가까운 앞 해). 돌려주는 값: {year, confirmed, amounts}
function payTableFor(year){
  const ys=Object.keys(PAY_TABLE).map(Number).sort((a,b)=>a-b);
  const y=ys.filter(v=>v<=year).pop() ?? ys[0];
  return {year:y, confirmed:PAY_TABLE[y].confirmed && y===year, amounts:PAY_TABLE[y].amounts};
}

// ---------- 계산 ----------
// 돌려주는 값: null(입대일 없음·복무 기간 밖) 또는
//   {ym, day, rank, amount, fromTable, tableYear, confirmed, saving, left, byAccts, accts:[{bank, amount}]}
//   accts: 군 급여 받는 계좌별로 들어오는 돈 (state.js salaryAcctsOf, 최대 2개)
//     금액을 비운 계좌는 "나머지 전부"(봉급 − 적금 − 다른 계좌)
//   byAccts: 모든 계좌에 금액을 적었으면 true → 그 합계를 "쓸 수 있는 돈"으로 써요 (봉급표보다 정확해서)
function payInfo(d){
  const info=typeof svcInfo==="function" ? svcInfo(d) : null;
  const ym=iso(d).slice(0,7), day=new Date(d.getFullYear(), d.getMonth(), PAY_DAY, 12);
  // 입대일이 없으면 사용자가 고른 "지금 계급"(S.pay.rank)으로 계산해요 (2026-11, 입대일 없이도 쓰게)
  if(!info && !PAY_RANKS.includes(payState().rank)) return null;
  if(info && (ym<iso(info.start).slice(0,7) || ym>iso(info.end).slice(0,7))) return null;
  // 월급날 기준 계급 (입대한 달에 월급날이 입대 전이면 이병으로)
  const rank=info ? svcRankAt(info, day<info.start ? info.start : day) : payState().rank;
  const own=(payState().amounts||{})[rank];
  const t=payTableFor(d.getFullYear());
  const fromTable = !(own>0) && rank in t.amounts;
  const amount = own>0 ? +own : (t.amounts[rank]||0);
  const sv=typeof savingsState==="function" ? savingsState() : {};
  const saving=(+sv.a1||0)+(+sv.a2||0);
  let left=Math.max(0, amount-saving);
  const list=typeof salaryAcctsOf==="function" ? salaryAcctsOf() : [];
  const fixed=list.reduce((t,a)=>t+(+a.amount||0),0), byAccts=list.length>0 && list.every(a=>+a.amount>0);
  if(byAccts) left=fixed;
  const accts=list.map(a=>({bank:a.bank, amount: +a.amount>0 ? +a.amount : Math.max(0, left-fixed)}));
  return {ym, day, rank, amount, fromTable, tableYear:t.year, confirmed:byAccts || !fromTable || t.confirmed,
    saving, left, byAccts, accts, edge: !!info && (ym===iso(info.start).slice(0,7) || ym===iso(info.end).slice(0,7))};
}

// ---------- 가계부 탭의 월급 칸 ----------
function payHtml(){
  const p=payInfo(today()), info=svcInfo(today());
  const own=payState().amounts||{};
  const ranks = !info || info.br.ranks ? PAY_RANKS : [info.br.label];
  // 입대일이 없으면 "지금 계급"을 직접 골라요 (S.pay.rank). 입대일을 넣으면 계급은 진급일로 저절로 계산돼요
  const rankPick = info ? "" : `<label class="payrank">지금 계급<select id="payRank"><option value="">고르기</option>${PAY_RANKS.map(r=>`<option ${payState().rank===r?"selected":""}>${r}</option>`).join("")}</select></label>`;
  const t=payTableFor(today().getFullYear());
  const form=`<div class="svform">${ranks.map(r=>`<label>${r} 봉급<input type="number" inputmode="numeric" step="10000" min="0" data-payrank="${r}" value="${own[r]||""}" placeholder="${t.amounts[r]?won(t.amounts[r]):"직접 넣기"}"></label>`).join("")}
    <button type="button" class="ddok" id="paySave">저장</button></div>`;
  if(!p && !info) return `<div class="ddh"><b>월급</b></div>${rankPick}`;
  if(!p) return `<div class="ddh"><b>월급</b></div><p class="ddsub">복무 기간이 아니라 월급 계산이 없어요.</p>`;
  if(!p.amount) return `<div class="ddh"><b>월급</b></div>
    <p class="ddsub">한 달 받는 금액을 넣으면 적금을 빼고 쓸 수 있는 돈을 알려드려요.</p>${form}`;
  const md=d=>`${d.getMonth()+1}월 ${d.getDate()}일`;
  // 머리줄 숫자는 봉급이 아니라 "실제로 통장에 들어오는 돈"(봉급 − 적금)이에요.
  //   예전엔 봉급(150만원)을 보여줘서, 적금 55만원을 넣는 사람이 150만원이 들어오는 줄 알았어요 (2026-11)
  return `<div class="ddh"><b>이번 달 월급</b><span class="ddd sm">${man(p.left)}</span></div>
    <p class="ddsub">${esc(p.rank)} · 월급날 ${md(p.day)}${p.day<today()?" (받음)":` (${svcD(svcDays(today(),p.day))})`}</p>${rankPick}
    <div class="ddlist">
      <div><span>봉급${p.fromTable?` (${p.tableYear}년 표)`:" (직접 넣은 금액)"}</span><span>${won(p.amount)}원</span></div>
      ${p.saving?`<div><span>적금으로 빠지는 돈</span><span>−${won(p.saving)}원</span></div>`:""}
      <div><b>한 달에 쓸 수 있는 돈${p.byAccts?" (급여 계좌에 들어오는 돈)":""}</b><b>${won(p.left)}원</b></div>
      ${p.accts.map(a=>`<div><span>└ ${esc(salaryBankLabel(a.bank))}</span><span>${won(a.amount)}원</span></div>`).join("")}
    </div>
    <div class="svbtns"><button type="button" class="ddok" id="payBudget">${S.budget===p.left?"✓ 가계부 예산이 이 금액이에요":"이 금액을 가계부 예산으로"}</button></div>
    ${p.edge?warnTag("금액 다를 수 있음", "입대·전역하는 달은 날짜만큼만 받아서 금액이 다를 수 있어요.", "info"):""}
    ${p.confirmed?"":warnTag("확인 필요", `${p.tableYear}년 봉급표로 계산했어요. 실제 받은 금액으로 고칠 수 있어요.`)}
    <details class="fold" data-key="pay-form"><summary>계급별 봉급 고치기</summary>${form}<p class="ddnote">비우면 표 금액을 써요.</p></details>`;
}
function bindPay(){
  if($("payRank")) $("payRank").onchange=e=>{ S.pay={...payState(), rank:e.target.value}; svcChanged(); };
  // 계급별 봉급: "저장"을 누르면 한 번에 (비운 칸은 표 금액으로 돌아가요)
  if($("paySave")) $("paySave").onclick=()=>{
    const a={};
    document.querySelectorAll("[data-payrank]").forEach(i=>{ const v=Math.max(0,+i.value||0); if(v) a[i.dataset.payrank]=v; });
    S.pay={...payState(), amounts:a}; svcChanged();
  };
  if($("payBudget")) $("payBudget").onclick=()=>{ const p=payInfo(today()); if(!p) return; S.budget=p.left; svcChanged(); };   // svcChanged가 가계부(예산)까지 다시 그려요
}

// ---------- 달력 ----------
function payEvents(ym){
  const [y,m]=ym.split("-").map(Number);
  const p=payInfo(new Date(y, m-1, PAY_DAY, 12)); if(!p || !p.amount) return [];
  return [{day:iso(p.day), icon:"💵", text:`월급날 (${p.rank} 약 ${man(p.amount)}${p.saving?`, 적금 빼면 ${man(p.left)}`:""})`}];
}
