/* =====================================================================
 * 맞후임 — 👥 다른 사람 D-day (others.js, 2026-11)
 * ---------------------------------------------------------------------
 * 군 생활 탭 아래쪽 칸. 동기·친구·가족처럼 **다른 사람**의 전역일을 같이 넣어 두고 D-day만 봐요.
 *   - 넣는 것: 이름, 입대일, 군 종류, (선택) 직접 아는 전역일. 최대 OTHERS_MAX명 (군돌이와 같은 12명)
 *   - 보여주는 것: 지금 계급, 전역까지 D-○, 복무율, 전역일. 계산은 내 것과 똑같은 svcInfoOf(service.js)
 *   - 카드 추천·가계부·월급·휴가는 **나만** 해요. 여기는 D-day만 (2026-11 사용자 결정 "여러 명 등록")
 *   - 저장: S.others = [{id, name, start, branch, end}] — 이 기기에만 (약관 "기기에 저장되는 정보"에 적었어요)
 *   - 입대일을 아직 안 넣은 사람(기다리는 가족 등)도 쓸 수 있게, 입대일 넣기 화면 아래에도 이 칸이 나와요
 * ===================================================================== */

const OTHERS_MAX = 12;
let othersEdit = null;   // 고치는 중인 사람 id (null이면 새로 넣기)

function othersState(){ return Array.isArray(S.others) ? S.others : []; }

// ---------- 순수 함수 (tests/check_service.js가 확인해요) ----------
// 보여줄 순서: 복무 중(전역 가까운 순) → 입대 전(입대 가까운 순) → 전역한 사람(최근 순)
function othersSorted(list, d){
  const rows=list.map(p=>({p, info:svcInfoOf(p, d)})).filter(x=>x.info);
  const g=x=>x.info.done ? 2 : x.info.before ? 1 : 0;
  return rows.sort((a,b)=> g(a)-g(b) || (g(a)===1 ? a.info.start-b.info.start : g(a)===2 ? b.info.end-a.info.end : a.info.left-b.info.left));
}
// 한 사람의 한 줄 요약: {big:"D-120", sub:"상병 · 62.3%"}
function othersLine(info){
  if(info.before) return {big:`D-${won(svcDays(today(), info.start))}`, sub:"입대 전"};
  if(info.done) return {big:svcD(info.left), sub:`${info.br.end}했어요`};
  return {big:svcD(info.left), sub:`${info.rank} · ${info.pct.toFixed(1)}%`};
}

// ---------- 칸 ----------
function othersHtml(){
  const list=othersState(), rows=othersSorted(list, today());
  const ymd=d=>`${String(d.getFullYear()).slice(2)}.${d.getMonth()+1}.${d.getDate()}`;
  const head = !rows.length ? "" : rows.length===1 ? `${esc(rows[0].p.name)} ${othersLine(rows[0].info).big}` : `${rows.length}명`;
  const items=rows.map(({p,info})=>{ const L=othersLine(info);
    return `<div class="otrow">
      <div class="otmain"><b>${esc(p.name)}</b><small>${esc(info.br.label)} · ${L.sub}</small>
        <div class="bar"><i style="width:${info.pct.toFixed(1)}%"></i></div>
        <small class="muted">${info.before?`입대 ${ymd(info.start)}`:`${info.br.end} ${ymd(info.end)}`}</small></div>
      <div class="otside"><span class="otd">${L.big}</span>
        <span class="otbtn"><button type="button" class="ddlink" data-otedit="${esc(p.id)}">고치기</button><button type="button" class="ddx" data-otdel="${esc(p.id)}">지우기</button></span></div>
    </div>`; }).join("");
  const e=othersEdit ? list.find(p=>p.id===othersEdit) : null;
  const full=!e && list.length>=OTHERS_MAX;
  const form = full ? `<p class="ddnote">${OTHERS_MAX}명까지 넣을 수 있어요.</p>` : `<div class="svform otform">
      <label>이름<input id="otName" maxlength="10" value="${esc(e?e.name:"")}" placeholder="예: 철수"></label>
      <label>입대일<input type="date" data-wheel id="otStart" value="${esc(e?e.start:"")}"></label>
      <div class="brfield"><span>군 종류</span>${svcBranchPickHtml("otBranch", e?e.branch:"army")}</div>
      <label>전역일<input type="date" id="otEnd" value="${esc(e&&e.end?e.end:"")}" placeholder="비우면 계산"></label>
      <button type="button" class="ddok" id="otSave">${e?"저장":"넣기"}</button>${e?`<button type="button" class="ddx" id="otCancel">취소</button>`:""}
      <p class="ddnote" id="otMsg" hidden></p></div>`;
  return `<div class="ddh"><b>다른 사람 D-day</b><span class="ddd sm">${head}</span></div>
    ${items?`<div class="otlist">${items}</div>`:""}
    ${e?`<p class="ddsub"><b>${esc(e.name)}</b> 고치는 중</p>`:""}${form}`;
}
function bindOthers(){
  const redraw=()=>{ if(typeof svcChanged==="function") svcChanged(); else { save(); renderSvcTab(); } };
  document.querySelectorAll("[data-otedit]").forEach(b=>b.onclick=()=>{ othersEdit=b.dataset.otedit; redraw();
    setTimeout(()=>{ const i=$("otName"); if(i) i.scrollIntoView({block:"center"}); }, 60); });
  document.querySelectorAll("[data-otdel]").forEach(b=>b.onclick=()=>{
    const p=othersState().find(x=>x.id===b.dataset.otdel); if(!p) return;
    // 폰 기본 확인 창 대신 바로 지우고 "되돌리기" (util.js undoSnack, 2026-11)
    const before=othersState();
    S.others=before.filter(x=>x.id!==p.id); if(othersEdit===p.id) othersEdit=null; redraw();
    undoSnack(`${p.name} 님을 지웠어요`, ()=>{ S.others=before; redraw(); });
  });
  if($("otCancel")) $("otCancel").onclick=()=>{ othersEdit=null; redraw(); };
  if($("otSave")) $("otSave").onclick=()=>{
    const name=$("otName").value.trim(), start=$("otStart").value, end=$("otEnd").value, branch=$("otBranch").value;
    const msg=t=>{ const m=$("otMsg"); m.textContent=t; m.hidden=false; };
    if(!name) return msg("이름을 넣어 주세요.");
    if(!start) return msg("입대일을 넣어 주세요.");
    if(end && end<start) return msg("전역일이 입대일보다 앞이에요.");
    // 같은 이름·입대일을 두 번 넣지 않게 (2026-11 사용 후기 2: 저장을 두 번 눌러 같은 동기가 두 줄이 됐어요)
    if(othersState().some(x=>x.id!==othersEdit && x.name===name && x.start===start)) return msg("이미 넣은 사람이에요.");
    // 고른 전역일이 규칙대로 계산한 날과 같으면 "직접 고침"으로 남기지 않아요 (내 전역일과 같은 방식)
    const calc=svcInfoOf({start, branch}, today()), keepEnd = end && !(calc && iso(calc.end)===end) ? end : "";
    const p={id: othersEdit || newId(), name, start, branch, ...(keepEnd?{end:keepEnd}:{})};
    const list=othersState();
    S.others = othersEdit ? list.map(x=>x.id===othersEdit ? p : x) : [...list, p];
    othersEdit=null; redraw();
  };
}
