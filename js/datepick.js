/* =====================================================================
 * 맞후임 — 앱 안 날짜 고르기 (datepick.js)
 * ---------------------------------------------------------------------
 * 왜 만들었나요?
 *   폰 기본 날짜 창(<input type="date">)은 아이폰·아이패드에서 "년·월"을 누르면 돌림판으로 바뀌고,
 *   다시 날짜 칸으로 돌아가는 방법이 잘 안 보여서 불편했어요 (2026-11 사용자 의견).
 *   그래서 앱이 직접 그리는 날짜 창을 써요. 년·월 고르는 줄과 날짜 칸이 한 화면에 항상 같이 있어요.
 *
 *   - 창은 바텀시트예요 (2026-11): 화면 아래에서 올라오고 손잡이를 끌어내리면 닫혀요. 엄지가 닿는 곳에 [확인].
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
 *   - 창 맨 위에 "숫자로 입력" 칸이 있어요 (2026-11 사용자 의견 "입대일 고를 때 클릭을 너무 많이 해야 해요").
 *     입대일처럼 몇 년 전 날짜는 년·월을 여러 번 넘겨야 했어요. 20250414·250414·2025.4.14처럼 치면
 *     다 친 순간 바로 골라져요(dpParse). 년·월까지만 쳐도 아래 달력이 그 달로 넘어가요.
 *   - **휠 피커**(돌려서 고르기, 2026-11 사용자 결정 "입대일자 선택은 휠 피커로"):
 *     <input type="date" data-wheel>이면 달력 대신 [년][월][일] 세 줄을 위아래로 돌려서 골라요.
 *     입대일은 몇 년 전 날짜라 달력을 한 달씩 넘기는 것보다 년도 줄을 한 번 돌리는 게 빨라요.
 *     (맨 위 이야기의 "아이폰 돌림판"과 달리, 이 창은 년·월·일이 늘 한 화면에 같이 있어서 돌아갈 곳을 잃지 않아요.)
 *     돌리는 동안엔 값이 안 들어가고 [확인]을 눌러야 들어가요 — 돌리다 멈춘 날이 몰래 저장되지 않게.
 *     지금 쓰는 곳: 입대일 칸 4곳(처음 화면·입대일 넣기·설정 군 복무·다른 사람 D-day).
 * ===================================================================== */

const DP = { input:null, mode:"date", y:2026, m:0, d:1, wheel:false };   // 지금 고르는 칸, 보이는 년·월(m: 0~11)·일(휠에서만), 휠 피커인지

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
  // 바텀시트 (2026-11 사용자 결정): 화면 아래에서 올라오고, 맨 위 손잡이·제목 줄(.dpdrag)을 아래로 끌면 닫혀요.
  //   돌림판·달력 칸에서 시작한 끌기는 안 잡아요 (그건 고르는 손짓이라서)
  let y0=null, dy=0;
  d.addEventListener("pointerdown", e=>{ if(!e.target.closest(".dpdrag")) return; y0=e.clientY; dy=0; d.style.transition="none"; });
  d.addEventListener("pointermove", e=>{ if(y0===null) return; dy=Math.max(0, e.clientY-y0); d.style.transform=`translateY(${dy}px)`; });
  const end=()=>{ if(y0===null) return; y0=null; d.style.transition=""; d.style.transform="";
    if(dy>DP_SHEET_CLOSE) d.close(); };
  d.addEventListener("pointerup", end); d.addEventListener("pointercancel", end);
  document.body.appendChild(d);
  return d;
}
const dpPad=n=>String(n).padStart(2,"0");
const DP_SHEET_CLOSE = 70;   // 바텀시트를 이만큼(px) 넘게 끌어내리면 닫혀요
// 고를 수 있는 년도 범위: min·max가 있으면 그걸로, 없으면 오늘 기준 앞 10년 ~ 뒤 5년
function dpYears(i){
  const ty=today().getFullYear();
  const lo=i.min ? +i.min.slice(0,4) : ty-10, hi=i.max ? +i.max.slice(0,4) : ty+5;
  return [Math.min(lo, DP.y), Math.max(hi, DP.y)];
}
// 숫자로 친 날짜 읽기 (순수 함수): "20250414"·"250414"·"2025.4.14"·"2025-04-14"·"25 4 14" → "2025-04-14"
//   달 칸(mode "month")은 "202504"·"2504"·"2025.4" → "2025-04". 다 못 쳤거나 없는 날이면 null
//   두 자리 년도는 2000년대로 봐요 (장병 입대일·휴가 날짜라 1900년대는 없어요)
function dpParse(t, mode){
  const s=String(t||"").trim(); if(!s) return null;
  let y, m, d;
  const parts=s.split(/[^0-9]+/).filter(Boolean);
  if(parts.length>=2){ [y,m,d]=parts; }
  else {
    const n=parts[0]||"";
    if(mode==="month"){ if(n.length===6){ y=n.slice(0,4); m=n.slice(4); } else if(n.length===4){ y=n.slice(0,2); m=n.slice(2); } else return null; }
    else if(n.length===8){ y=n.slice(0,4); m=n.slice(4,6); d=n.slice(6); }
    else if(n.length===6){ y=n.slice(0,2); m=n.slice(2,4); d=n.slice(4); }
    else return null;
  }
  if(!y || !m || (mode!=="month" && !d)) return null;
  y=+y; m=+m; if(y<100) y+=2000;
  if(y<1900 || y>2100 || m<1 || m>12) return null;
  if(mode==="month") return `${y}-${dpPad(m)}`;
  d=+d; if(d<1 || d>new Date(y, m, 0).getDate()) return null;
  return `${y}-${dpPad(m)}-${dpPad(d)}`;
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
  const typed=$("dpType") ? $("dpType").value : "";
  // 휠 피커면 ‹ 년 월 › + 달력 대신 [년][월][일] 돌림판, 맨 아래 [닫기] 대신 [확인] (돌린 날은 확인을 눌러야 들어가요)
  d.innerHTML=`<div class="dpdrag"><div class="dpgrab" aria-hidden="true"></div>${title?`<p class="dpt">${esc(title)}</p>`:""}</div>
    <label class="dptype"><span>숫자로 입력</span><input id="dpType" inputmode="numeric" autocomplete="off" enterkeyhint="done" maxlength="10"
      placeholder="${DP.mode==="month"?"예: 202504":"예: 20250414"}" value="${esc(typed)}"></label>
    <p class="dperr" id="dpErr" aria-live="polite"></p>${DP.wheel ? dpWheelHtml() : head+grid}
    <div class="dpf"><button type="button" id="dpToday">${DP.mode==="month"?"이번 달":"오늘"}</button>
    <button type="button" id="dpClear">지우기</button>${DP.wheel
      ? `<button type="button" class="ok" id="dpWOk">확인</button>`
      : `<button type="button" class="ok" id="dpClose">닫기</button>`}</div>`;
  // 숫자로 치기: 다 치면 바로 골라요. 년·월까지만 쳤으면 아래 달력을 그 달로 넘겨요(칸에 친 글자는 그대로 둬요)
  const ti=$("dpType");
  const tryType=final=>{
    const v=dpParse(ti.value, DP.mode), err=$("dpErr");
    if(v){ if(dpOk(v)){ dpPick(v); return; } err.textContent="고를 수 없는 날이에요"; return; }
    const digits=ti.value.replace(/[^0-9]/g,"");
    if(DP.mode==="date" && digits.length===6 && /^(19|20)\d{4}$/.test(digits) && +digits.slice(4)>=1 && +digits.slice(4)<=12){
      // "202504"까지 쳤으면 2025년 4월 달력으로 (8자리를 마저 치면 그날로)
      const y=+digits.slice(0,4), m=+digits.slice(4)-1;
      if(y!==DP.y || m!==DP.m){ DP.y=y; DP.m=m; const pos=ti.selectionStart; dpRender(); const n=$("dpType"); n.focus(); n.setSelectionRange(pos,pos); }
      return;
    }
    err.textContent = final && ti.value.trim() ? (DP.mode==="month"?"202504처럼 6자리로 쳐 주세요":"20250414처럼 8자리로 쳐 주세요") : "";
  };
  ti.oninput=()=>tryType(false);
  ti.onkeydown=e=>{ if(e.key==="Enter"){ e.preventDefault(); tryType(true); } };
  ti.onblur=()=>{ if(ti.isConnected) tryType(true); };
  $("dpToday").onclick=()=>{ const v=DP.mode==="month"?t.slice(0,7):t;
    if(DP.wheel){ DP.y=+v.slice(0,4); DP.m=+v.slice(5,7)-1; DP.d=+v.slice(8,10); dpRender(); return; }   // 휠: 오늘로 돌려만 두고 확인은 따로
    if(dpOk(v)) dpPick(v); else { DP.y=+v.slice(0,4); DP.m=+v.slice(5,7)-1; dpRender(); } };
  $("dpClear").onclick=()=>dpPick("");
  if(DP.wheel){ dpWheelBind(); return; }
  $("dpClose").onclick=()=>d.close();
  $("dpY").onchange=e=>{ DP.y=+e.target.value; dpRender(); };
  if($("dpM")) $("dpM").onchange=e=>{ DP.m=+e.target.value; dpRender(); };
  d.querySelectorAll("[data-dpmv]").forEach(b=>b.onclick=()=>{
    if(DP.mode==="month") DP.y+= +b.dataset.dpmv;
    else { const x=new Date(DP.y, DP.m + +b.dataset.dpmv, 1, 12); DP.y=x.getFullYear(); DP.m=x.getMonth(); }
    dpRender();
  });
  d.querySelectorAll("[data-dpv]").forEach(b=>b.onclick=()=>dpPick(b.dataset.dpv));
}

// ---------- 휠 피커 (돌려서 고르기) ----------
// 줄 하나 = 스크롤되는 세로 목록. scroll-snap으로 한 칸씩 딱 멈추고, 가운데(모래색 띠)에 온 칸이 고른 값이에요.
// 위아래 여백(css padding)이 두 칸씩 있어서 첫 칸·끝 칸도 가운데에 올 수 있어요 → 칸 k의 scrollTop = k × 칸 높이.
const dpWVal=(y,m,d)=>`${y}-${dpPad(m+1)}-${dpPad(d)}`;
function dpWheelCol(key, items, sel){
  const name={y:"년",m:"월",d:"일"}[key];
  return `<div class="dpcol" data-dpcol="${key}" tabindex="0" role="listbox" aria-label="${name}">${items.map(([v,txt])=>
    `<div class="dpit ${v===sel?"on":""} ${key==="d" && !dpOk(dpWVal(DP.y,DP.m,v))?"off":""}" data-v="${v}" role="option" aria-selected="${v===sel}">${txt}</div>`).join("")}</div>`;
}
function dpWheelDayCol(){
  const n=new Date(DP.y, DP.m+1, 0).getDate(); if(DP.d>n) DP.d=n;   // 3/31에서 4월로 돌리면 4/30
  return dpWheelCol("d", Array.from({length:n},(_,k)=>[k+1,`${k+1}일`]), DP.d);
}
function dpWheelHtml(){
  const [ylo,yhi]=dpYears(DP.input), ys=[]; for(let y=ylo;y<=yhi;y++) ys.push(y);
  return `<div class="dpwh">${dpWheelCol("y", ys.map(y=>[y,`${y}년`]), DP.y)}${dpWheelCol("m", Array.from({length:12},(_,k)=>[k,`${k+1}월`]), DP.m)}${dpWheelDayCol()}</div>`;
}
const dpItemH=col=>(col.firstElementChild && col.firstElementChild.offsetHeight) || 40;
// 줄을 고른 칸 자리로 (처음 열 때·일 줄을 새로 그릴 때)
function dpWheelPlace(col){ const on=col.querySelector(".dpit.on"); if(on) col.scrollTop=[...col.children].indexOf(on)*dpItemH(col); }
// 지금 가운데에 온 칸을 읽어서 DP에 넣어요. 년·월이 바뀌면 일 줄을 다시 그려요(달마다 날 수가 달라서)
function dpWheelRead(col, redraw){
  const its=[...col.children]; if(!its.length) return;
  const k=Math.max(0, Math.min(its.length-1, Math.round(col.scrollTop/dpItemH(col))));
  const v=+its[k].dataset.v, key=col.dataset.dpcol;
  its.forEach((it,j)=>{ it.classList.toggle("on", j===k); it.setAttribute("aria-selected", j===k); });
  const old=key==="y"?DP.y:key==="m"?DP.m:DP.d;
  if(key==="y") DP.y=v; else if(key==="m") DP.m=v; else DP.d=v;
  if(redraw && key!=="d" && v!==old){
    const dc=dpDialog().querySelector('[data-dpcol="d"]');
    dc.outerHTML=dpWheelDayCol();
    const n=dpDialog().querySelector('[data-dpcol="d"]'); dpWheelPlace(n); dpWheelColBind(n);
  }
  $("dpErr").textContent="";
}
function dpWheelColBind(col){
  let tm=null;
  // 손을 떼고 미끄러지다 멈출 때까지 기다렸다가 읽어요 (scrollend가 없는 브라우저도 있어서 짧은 타이머로)
  col.addEventListener("scroll", ()=>{ clearTimeout(tm); tm=setTimeout(()=>dpWheelRead(col, true), 90); }, {passive:true});
  // 칸을 누르면 그 칸이 가운데로 돌아와요
  col.onclick=e=>{ const it=e.target.closest(".dpit"); if(it) col.scrollTo({top:[...col.children].indexOf(it)*dpItemH(col), behavior:"smooth"}); };
  // 키보드: ↑↓로 한 칸, Enter로 확인
  col.onkeydown=e=>{
    if(e.key==="ArrowUp"||e.key==="ArrowDown"){ e.preventDefault(); col.scrollTop+=(e.key==="ArrowUp"?-1:1)*dpItemH(col); }
    else if(e.key==="Enter"){ e.preventDefault(); $("dpWOk").click(); }
  };
}
function dpWheelBind(){
  const cols=[...dpDialog().querySelectorAll(".dpcol")];
  cols.forEach(c=>{ dpWheelPlace(c); dpWheelColBind(c); });
  $("dpWOk").onclick=()=>{
    // 아직 미끄러지는 중에 눌러도 지금 가운데 칸으로 (년·월 먼저 읽고 일 줄을 맞춘 뒤 일)
    dpDialog().querySelectorAll(".dpcol").forEach(c=>dpWheelRead(c, true));
    const v=dpWVal(DP.y, DP.m, DP.d);
    if(dpOk(v)) dpPick(v); else $("dpErr").textContent="고를 수 없는 날이에요";
  };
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
  if($("dpType")) $("dpType").value="";   // 지난번에 친 글자는 지우고 열어요
  DP.input=i; DP.mode=i.dataset.dp==="month"?"month":"date";
  DP.wheel = DP.mode==="date" && i.hasAttribute("data-wheel");   // 달 칸은 휠 없이 1~12월 칸 그대로
  const v=i.value || (i.max && i.max<iso(today()) ? i.max : i.min && i.min>iso(today()) ? i.min : iso(today()));
  DP.y=+v.slice(0,4); DP.m=(+v.slice(5,7)||1)-1; DP.d=+v.slice(8,10)||1;
  dpRender();
  const d=dpDialog(); if(!d.open) d.showModal();
  // 휠은 창이 화면에 뜬 뒤에 줄을 제자리로 돌려요 (닫힌 창 안에선 scrollTop을 넣어도 무시돼서 맨 위 칸으로 열렸어요)
  if(DP.wheel) d.querySelectorAll(".dpcol").forEach(dpWheelPlace);
}

// 칸을 누르거나(마우스·손가락) 키보드로 Enter·스페이스를 누르면 열려요
document.addEventListener("click", e=>{ const i=e.target.closest && e.target.closest("input.dpin"); if(i && !i.disabled){ e.preventDefault(); dpOpen(i); } });
document.addEventListener("keydown", e=>{ const i=e.target; if(i.classList && i.classList.contains("dpin") && (e.key==="Enter"||e.key===" ")){ e.preventDefault(); dpOpen(i); } });
// 처음 있는 칸 + 나중에 그려지는 칸
dpUpgrade(document);
new MutationObserver(ms=>ms.forEach(m=>m.addedNodes.forEach(n=>{ if(n.nodeType===1) dpUpgrade(n); }))).observe(document.body, {childList:true, subtree:true});
