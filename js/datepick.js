/* =====================================================================
 * 어떤 카드 낼까 — 앱 안 날짜 고르기 (datepick.js)
 * ---------------------------------------------------------------------
 * 왜 만들었나요?
 *   폰 기본 날짜 창(<input type="date">)은 아이폰·아이패드에서 "년·월"을 누르면 돌림판으로 바뀌고,
 *   다시 날짜 칸으로 돌아가는 방법이 잘 안 보여서 불편했어요 (2026-11 사용자 의견).
 *   그래서 앱이 직접 그리는 날짜 창을 써요. 년·월 고르는 줄과 날짜 칸이 한 화면에 항상 같이 있어요.
 *
 * 어떻게 동작하나요?
 *   - 화면에 있는 모든 <input type="date">·<input type="month">를 자동으로 바꿔요 (dpUpgrade).
 *     나중에 innerHTML로 새로 그린 칸도 MutationObserver가 찾아서 바꿔요. 그래서 다른 파일은 그냥
 *     type="date"로 적으면 돼요 (따로 할 일 없음).
 *   - 바뀐 칸은 글자 칸(type="text", readonly)이고 값은 그대로 "YYYY-MM-DD"(달은 "YYYY-MM")예요.
 *     → 원래 코드의 .value 읽기·onchange가 그대로 동작해요. 날짜를 고르면 change 이벤트를 보내줘요.
 *   - min·max가 있으면 그 밖의 날은 못 골라요.
 *   - 칸을 누르면 아래 창(#dpdlg)이 떠요: ‹ [년 ▾][월 ▾] › / 날짜 칸 / 오늘·지우기·닫기
 *     달 칸(type="month")은 날짜 대신 1~12월 칸이 나와요.
 * ===================================================================== */

const DP = { input:null, mode:"date", y:2026, m:0 };   // 지금 고르는 칸, 보이는 년·월(m: 0~11)

// 날짜 칸을 앱 날짜 칸으로 바꾸기
function dpUpgrade(root){
  if(!root || !root.querySelectorAll) return;
  const list=[...root.querySelectorAll('input[type="date"],input[type="month"]')];
  if(root.matches && root.matches('input[type="date"],input[type="month"]')) list.push(root);
  list.forEach(i=>{
    const mode=i.type;
    i.dataset.dp=mode;
    i.type="text"; i.readOnly=true; i.inputMode="none"; i.autocomplete="off";
    i.classList.add("dpin");
    if(!i.placeholder) i.placeholder = mode==="month" ? "달 고르기" : "날짜 고르기";
  });
}

// ---------- 창 ----------
function dpDialog(){
  let d=$("dpdlg"); if(d) return d;
  d=document.createElement("dialog"); d.id="dpdlg"; d.className="dpdlg";
  d.addEventListener("click", e=>{ if(e.target===d) d.close(); });   // 창 바깥(어두운 곳)을 누르면 닫기
  document.body.appendChild(d);
  return d;
}
const dpPad=n=>String(n).padStart(2,"0");
// 고를 수 있는 년도 범위: min·max가 있으면 그걸로, 없으면 오늘 기준 앞 10년 ~ 뒤 5년
function dpYears(i){
  const ty=today().getFullYear();
  const lo=i.min ? +i.min.slice(0,4) : ty-10, hi=i.max ? +i.max.slice(0,4) : ty+5;
  return [Math.min(lo, DP.y), Math.max(hi, DP.y)];
}
function dpOk(v){ const i=DP.input; return (!i.min || v>=i.min.slice(0,v.length)) && (!i.max || v<=i.max.slice(0,v.length)); }

function dpRender(){
  const d=dpDialog(), i=DP.input, cur=i.value||"", t=iso(today());
  const [ylo,yhi]=dpYears(i), ys=[]; for(let y=ylo;y<=yhi;y++) ys.push(y);
  const head=`<div class="dph">
    <button type="button" class="dpnav" data-dpmv="-1" aria-label="${DP.mode==="month"?"앞 해":"앞 달"}">‹</button>
    <select id="dpY" aria-label="년">${ys.map(y=>`<option value="${y}" ${y===DP.y?"selected":""}>${y}년</option>`).join("")}</select>
    ${DP.mode==="date"?`<select id="dpM" aria-label="월">${Array.from({length:12},(_,k)=>`<option value="${k}" ${k===DP.m?"selected":""}>${k+1}월</option>`).join("")}</select>`:""}
    <button type="button" class="dpnav" data-dpmv="1" aria-label="${DP.mode==="month"?"다음 해":"다음 달"}">›</button></div>`;
  let grid;
  if(DP.mode==="month"){
    grid=`<div class="dpg dpg-m">${Array.from({length:12},(_,k)=>{ const v=`${DP.y}-${dpPad(k+1)}`;
      return `<button type="button" class="dpc ${v===cur?"on":""} ${v===t.slice(0,7)?"t":""}" data-dpv="${v}" ${dpOk(v)?"":"disabled"}>${k+1}월</button>`; }).join("")}</div>`;
  } else {
    const first=new Date(DP.y, DP.m, 1, 12).getDay(), n=new Date(DP.y, DP.m+1, 0).getDate();
    const cells=[..."일월화수목금토"].map((w,k)=>`<span class="dpw ${k===0?"sun":k===6?"sat":""}">${w}</span>`);
    for(let k=0;k<first;k++) cells.push(`<span></span>`);
    for(let day=1; day<=n; day++){
      const v=`${DP.y}-${dpPad(DP.m+1)}-${dpPad(day)}`, wd=(first+day-1)%7;
      cells.push(`<button type="button" class="dpc ${v===cur?"on":""} ${v===t?"t":""} ${wd===0?"sun":wd===6?"sat":""}" data-dpv="${v}" ${dpOk(v)?"":"disabled"}>${day}</button>`);
    }
    grid=`<div class="dpg">${cells.join("")}</div>`;
  }
  const label=(i.closest("label")||{}).firstChild;
  const title=label && label.nodeType===3 ? label.textContent.trim() : "";
  d.innerHTML=`${title?`<p class="dpt">${esc(title)}</p>`:""}${head}${grid}
    <div class="dpf"><button type="button" id="dpToday">${DP.mode==="month"?"이번 달":"오늘"}</button>
    <button type="button" id="dpClear">지우기</button><button type="button" class="ok" id="dpClose">닫기</button></div>`;
  $("dpY").onchange=e=>{ DP.y=+e.target.value; dpRender(); };
  if($("dpM")) $("dpM").onchange=e=>{ DP.m=+e.target.value; dpRender(); };
  d.querySelectorAll("[data-dpmv]").forEach(b=>b.onclick=()=>{
    if(DP.mode==="month") DP.y+= +b.dataset.dpmv;
    else { const x=new Date(DP.y, DP.m + +b.dataset.dpmv, 1, 12); DP.y=x.getFullYear(); DP.m=x.getMonth(); }
    dpRender();
  });
  d.querySelectorAll("[data-dpv]").forEach(b=>b.onclick=()=>dpPick(b.dataset.dpv));
  $("dpToday").onclick=()=>{ const v=DP.mode==="month"?t.slice(0,7):t; if(dpOk(v)) dpPick(v); else { DP.y=+v.slice(0,4); DP.m=+v.slice(5,7)-1; dpRender(); } };
  $("dpClear").onclick=()=>dpPick("");
  $("dpClose").onclick=()=>d.close();
}
// 고른 값 넣기 → change 이벤트 (원래 칸의 onchange가 그대로 불려요)
function dpPick(v){
  const i=DP.input; dpDialog().close();
  if(i.value===v) return;
  i.value=v;
  i.dispatchEvent(new Event("input", {bubbles:true}));
  i.dispatchEvent(new Event("change", {bubbles:true}));
}
function dpOpen(i){
  DP.input=i; DP.mode=i.dataset.dp==="month"?"month":"date";
  const v=i.value || (i.max && i.max<iso(today()) ? i.max : i.min && i.min>iso(today()) ? i.min : iso(today()));
  DP.y=+v.slice(0,4); DP.m=(+v.slice(5,7)||1)-1;
  dpRender();
  const d=dpDialog(); if(!d.open) d.showModal();
}

// 칸을 누르거나(마우스·손가락) 키보드로 Enter·스페이스를 누르면 열려요
document.addEventListener("click", e=>{ const i=e.target.closest && e.target.closest("input.dpin"); if(i && !i.disabled){ e.preventDefault(); dpOpen(i); } });
document.addEventListener("keydown", e=>{ const i=e.target; if(i.classList && i.classList.contains("dpin") && (e.key==="Enter"||e.key===" ")){ e.preventDefault(); dpOpen(i); } });
// 처음 있는 칸 + 나중에 그려지는 칸
dpUpgrade(document);
new MutationObserver(ms=>ms.forEach(m=>m.addedNodes.forEach(n=>{ if(n.nodeType===1) dpUpgrade(n); }))).observe(document.body, {childList:true, subtree:true});
