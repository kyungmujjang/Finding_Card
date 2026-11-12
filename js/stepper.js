/* =====================================================================
 * 맞후임 — 스테퍼 (stepper.js, 2026-11)
 * ---------------------------------------------------------------------
 * 왜 만들었나요?
 *   받은 연가 일수(이병 2일, 일병 8일…)처럼 작은 숫자를 칸에 치면 폰 숫자 자판이 올라와서
 *   화면 절반을 가렸어요. 그래서 [−] 숫자 [+] 버튼으로 바꿔요 (사용자 결정, docs/UI_용어.md "스테퍼").
 *
 * 어떻게 동작하나요? (datepick.js와 같은 방식)
 *   - <input type="number" data-stepper>를 자동으로 [−][칸][+]로 감싸요. 나중에 그린 칸도 MutationObserver가 찾아요.
 *   - 칸은 그대로라서 원래 코드의 .value 읽기가 그대로 돼요. 버튼을 누르면 input·change 이벤트를 보내요.
 *   - 칸은 readonly + inputmode="none"이라 눌러도 자판이 안 떠요. min·max 밖으로는 안 가요(꺼진 버튼).
 *   - 비어 있는 칸(아직 안 넣음)은 화면에 0으로 보이고, [+]를 누르면 min(없으면 0)+1부터 시작해요.
 *   - 꾹 누르기로 빨리 올리기는 안 넣었어요 (앱에서 꾹 누르기를 없앤 결정, 숫자도 대부분 한 자리라서)
 * ===================================================================== */

function stepUpgrade(root){
  if(!root || !root.querySelectorAll) return;
  const list=[...root.querySelectorAll('input[data-stepper]:not(.stepin)')];
  if(root.matches && root.matches('input[data-stepper]:not(.stepin)')) list.push(root);
  list.forEach(i=>{
    i.classList.add("stepin"); i.readOnly=true; i.inputMode="none"; i.tabIndex=-1;
    // <label>이병<input></label>처럼 감싸져 있으면, 글자를 누를 때 label 안 첫 버튼(−)이 눌려요 (CLAUDE.md 군 종류 버튼 줄과 같은 함정).
    //   label을 칸에 직접 이어 두면 글자를 눌러도 칸만 골라지고 숫자는 안 바뀌어요
    const lb=i.closest("label");
    if(lb){ if(!i.id) i.id="step"+Math.random().toString(36).slice(2,8); lb.htmlFor=i.id; }
    if(i.placeholder) i.placeholder="0";
    const w=document.createElement("span"); w.className="stepper";
    i.parentNode.insertBefore(w, i);
    const mk=(d,txt,label)=>{ const b=document.createElement("button"); b.type="button"; b.dataset.step=d; b.textContent=txt; b.setAttribute("aria-label", label); return b; };
    w.append(mk(-1,"−","하나 줄이기"), i, mk(1,"+","하나 늘리기"));
    stepSync(w);
  });
}
// 버튼 켜기·끄기 (min·max에 닿으면 끔)
function stepSync(w){
  const i=w.querySelector("input"), v=i.value===""?null:+i.value;
  const lo=i.min!==""?+i.min:-Infinity, hi=i.max!==""?+i.max:Infinity;
  w.querySelector('[data-step="-1"]').disabled = v===null || v<=lo || v<=0;
  w.querySelector('[data-step="1"]').disabled = v!==null && v>=hi;
}
document.addEventListener("click", e=>{
  const b=e.target.closest && e.target.closest(".stepper [data-step]"); if(!b || b.disabled) return;
  const w=b.parentNode, i=w.querySelector("input");
  const lo=i.min!==""?+i.min:0, hi=i.max!==""?+i.max:Infinity;
  const cur=i.value===""?null:+i.value;
  let v = cur===null ? (+b.dataset.step>0 ? Math.max(lo,0)+ (lo>0?0:1) : lo) : cur + (+b.dataset.step);
  v=Math.min(hi, Math.max(lo, v));
  i.value=String(v);
  i.dispatchEvent(new Event("input", {bubbles:true}));
  i.dispatchEvent(new Event("change", {bubbles:true}));
  stepSync(w);
});
stepUpgrade(document);
new MutationObserver(ms=>ms.forEach(m=>m.addedNodes.forEach(n=>{ if(n.nodeType===1) stepUpgrade(n); }))).observe(document.body, {childList:true, subtree:true});
